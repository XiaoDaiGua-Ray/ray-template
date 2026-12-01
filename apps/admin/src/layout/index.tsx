import { apiMockEnabled } from '@/api/admin/client'
import useAppLockScreen from '@/app-components/app/AppLockScreen/appLockVar'
import UnlockScreen from '@/app-components/app/AppLockScreen/components/UnlockScreen'
import { useDevice, useI18n, useMaximize } from '@/hooks'
import { useSettingGetters } from '@/store'
import { LAYOUT_MODES } from '@ray-template/admin-shell'
import { Suspense, Teleport } from 'vue'
import type { Component } from 'vue'
import SharedFrame from './blocks/SharedFrame'
import SettingDrawer from './components/SiderBar/components/SettingDrawer'
import ContentWrapper from './default/ContentWrapper'
import { layoutHostKey } from './host-context'
import type { SharedFrameRenderer } from './host-context'
import CompactLayout from './renderers/BuiltinLayout'
import LayoutPresentation, {
  ignoreAbandonedLayoutErrors,
} from './renderers/LayoutPresentation'
import { useDeferredLayout } from './useDeferredLayout'
import { useLayout } from './useLayout'

export default defineComponent({
  name: 'RLayout',
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    ignoreAbandonedLayoutErrors()
    const { activeLayout, layouts, updateLayout } = useLayout()
    const { getDrawerPlacement } = useSettingGetters()
    const { isTabletOrSmaller } = useDevice()
    const { maximize } = useMaximize()
    const { t } = useI18n('layout')
    const { getLockAppScreen } = useAppLockScreen()
    const locked = computed(() => apiMockEnabled && getLockAppScreen())
    const settingsShown = ref(false)
    const root = useTemplateRef<HTMLElement>('root')
    const parking = useTemplateRef<HTMLElement>('parking')
    const sharedFrame = shallowRef<SharedFrameRenderer>()
    let settingsTrigger: HTMLElement | null = null
    const openSettings = () => {
      settingsTrigger =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      settingsShown.value = true
    }
    const restoreSettingsFocus = () => {
      const trigger =
        settingsTrigger?.isConnected && settingsTrigger !== document.body
          ? settingsTrigger
          : root.value?.querySelector<HTMLElement>('.layout-header__settings')

      trigger?.focus({ preventScroll: true })
      settingsTrigger = null
    }

    const emergency = ref(false)
    const draftRenderer = shallowRef<Component>()
    const compact = computed(() => isTabletOrSmaller.value || emergency.value)
    const renderer = computed(() =>
      compact.value
        ? CompactLayout
        : (draftRenderer.value ?? activeLayout.value.component),
    )
    const requestedId = computed(() =>
      compact.value
        ? 'side'
        : draftRenderer.value
          ? '_preview'
          : activeLayout.value.id,
    )
    const requested = computed(() => ({
      id: requestedId.value,
      renderer: renderer.value,
      shared:
        compact.value ||
        !!draftRenderer.value ||
        activeLayout.value.sharedFrame === true,
      key: Symbol('LayoutPresentation'),
    }))
    let mountedPresentation: symbol | undefined
    const outlets = new Set<HTMLElement>()
    const target = shallowRef<HTMLElement>()
    const page = document.createElement('div')
    const { presentation, deferred, reconcile, guardPending, markMounted } =
      useDeferredLayout(requested, page)
    const renderedId = computed(() => presentation.value.id)

    page.className = 'r-layout-outlet'
    const placePage = (parent: HTMLElement) => {
      if (page.parentElement === parent) return

      if (page.isConnected && parent.isConnected && parent.moveBefore)
        parent.moveBefore(page, null)
      else parent.appendChild(page)
    }
    const rejected = new Set<string>()
    let lastGood = 'side'
    let disposed = false
    let pending = false
    let pendingFocus: HTMLElement | null = null
    let pendingScroll:
      { container: HTMLElement; left: number; top: number } | undefined
    const scrollContainer = () =>
      target.value?.closest('.r-layout-content-scroll')?.parentElement

    const capturePagePosition = () => {
      if (
        disposed ||
        locked.value ||
        !page.isConnected ||
        !target.value?.contains(page)
      )
        return

      const focused = document.activeElement
      const container = scrollContainer()

      if (focused instanceof HTMLElement && page.contains(focused))
        pendingFocus = focused

      if (!pendingScroll && container)
        pendingScroll = {
          container,
          left: container.scrollLeft,
          top: container.scrollTop,
        }
    }

    const rejectLayout = (id: string, error: unknown) => {
      if (disposed || locked.value || renderedId.value !== id || compact.value)
        return

      console.error(`[useLayout] Layout "${id}" could not be rendered.`, error)

      if (draftRenderer.value) {
        draftRenderer.value = void 0

        return
      }

      rejected.add(id)
      const fallback = [lastGood, ...LAYOUT_MODES].find(
        (candidate) =>
          !rejected.has(candidate) &&
          layouts.value.some(
            (item) => item.id === candidate && item.selectable !== false,
          ),
      )

      if (fallback) updateLayout(fallback)
      else emergency.value = true
    }
    const checkOutlets = () => {
      if (pending || disposed) return

      pending = true
      void nextTick(() => {
        pending = false

        if (
          disposed ||
          locked.value ||
          mountedPresentation !== presentation.value.key
        )
          return

        const activeOutlets = [...outlets].filter(
          (outlet) =>
            sharedFrame.value || !outlet.closest('[data-shared-layout-frame]'),
        )

        if (activeOutlets.length !== 1) {
          rejectLayout(
            renderedId.value,
            'A layout must mount exactly one LayoutOutlet.',
          )

          return
        }

        const outlet = activeOutlets[0]

        placePage(outlet)
        target.value = outlet
        markMounted()

        if (!compact.value && !draftRenderer.value) {
          lastGood = renderedId.value
          rejected.clear()
        }

        if (pendingScroll) {
          const container = scrollContainer()

          if (container && container !== pendingScroll.container) {
            container.scrollLeft = pendingScroll.left
            container.scrollTop = pendingScroll.top
          }

          pendingScroll = void 0
        }

        if (
          pendingFocus?.isConnected &&
          (document.activeElement === document.body ||
            document.activeElement ===
              outlet
                .closest('.r-layout-content-viewport')
                ?.querySelector(':scope > .r-layout-content-restore__button'))
        )
          pendingFocus.focus({ preventScroll: true })

        pendingFocus = null
      })
    }

    provide(layoutHostKey, {
      frameRoot: root,
      sharedFrame,
      deferredFromId: computed(() =>
        deferred.value ? renderedId.value : void 0,
      ),
      slots,
      draftRenderer,
      openSettings,
      addOutlet: (element) => {
        outlets.add(element)
        checkOutlets()
      },
      removeOutlet: (element) => {
        if (
          !disposed &&
          !locked.value &&
          page.parentElement === element &&
          parking.value
        ) {
          capturePagePosition()
          placePage(parking.value)
        }

        outlets.delete(element)
        checkOutlets()
      },
    })
    watch(
      activeLayout,
      () => {
        emergency.value = false
        draftRenderer.value = void 0
      },
      { flush: 'sync' },
    )
    watch(locked, (value) => {
      if (value) {
        mountedPresentation = void 0
        maximize(false)
        settingsShown.value = false
        pendingScroll = void 0
        pendingFocus = null
        target.value = void 0
        void nextTick(reconcile)
      }
    })
    onBeforeUnmount(() => {
      disposed = true
      maximize(false)
    })

    return () => {
      if (locked.value) return <UnlockScreen {...attrs} />

      const attempt = presentation.value
      const id = attempt.id

      return (
        <div ref="root" class="r-layout-host" data-layout={id}>
          <Suspense onPending={guardPending}>
            <LayoutPresentation
              {...attrs}
              key={attempt.key}
              renderer={attempt.renderer}
              onVnodeBeforeUnmount={() => {
                if (mountedPresentation === attempt.key) capturePagePosition()
              }}
              onReady={() => {
                if (attempt !== presentation.value) return

                mountedPresentation = attempt.key
                checkOutlets()
              }}
              onFailure={(error) => {
                void nextTick(() => {
                  if (attempt === presentation.value) rejectLayout(id, error)
                })
              }}
            />
          </Suspense>
          <SharedFrame
            onFailure={(error: unknown) => {
              void nextTick(() => {
                if (attempt === presentation.value) rejectLayout(id, error)
              })
            }}
          />
          <div hidden ref="parking" />
          {deferred.value && (
            <p class="r-layout-switch-notice" role="status">
              {t('deferredForEmbed')}
            </p>
          )}
          {target.value && (
            <Teleport to={page}>
              {slots.default ? slots.default() : <ContentWrapper />}
            </Teleport>
          )}
          {!slots.header && (
            <SettingDrawer
              v-model:show={settingsShown.value}
              placement={getDrawerPlacement.value}
              onAfterLeave={restoreSettingsFocus}
            />
          )}
        </div>
      )
    }
  },
})
