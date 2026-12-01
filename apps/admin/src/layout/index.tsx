import { apiMockEnabled } from '@/api/admin/client'
import useAppLockScreen from '@/app-components/app/AppLockScreen/appLockVar'
import UnlockScreen from '@/app-components/app/AppLockScreen/components/UnlockScreen'
import { LAYOUT_CONTENT_REF } from '@/app-config'
import { useDevice, useI18n, useMaximize } from '@/hooks'
import { useMenuGetters, useRuntimeGetters, useSettingGetters } from '@/store'
import { AdminShell } from '@ray-template/admin-shell'
import Menu from './components/Menu'
import SettingDrawer from './components/SiderBar/components/SettingDrawer'
import TopNavigation from './components/TopNavigation'
import {
  ContentWrapper,
  FeatureWrapper,
  FooterWrapper,
  HeaderWrapper,
} from './default'
import ContentLoading from './default/ContentWrapper/ContentLoading'
import { findMenuRoot } from './navigation'

export default defineComponent({
  name: 'RLayout',
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const {
      getMenuTagSwitch,
      getCopyrightSwitch,
      getLayoutConfig,
      getDrawerPlacement,
    } = useSettingGetters()
    const { getMenuOptions, getMenuKey } = useMenuGetters()
    const {
      globalMainLayoutLoad,
      layoutContentSpinning,
      layoutContentMaximize,
      layoutContentMaximizeStyle,
    } = useRuntimeGetters()
    const { maximize } = useMaximize()
    const { t } = useI18n('layout')
    const { isTabletOrSmaller } = useDevice()
    const { getLockAppScreen } = useAppLockScreen()
    const locked = computed(() => apiMockEnabled && getLockAppScreen())
    const settingsShown = ref(false)
    const shell = useTemplateRef<InstanceType<typeof AdminShell>>('shell')
    const openSettings = () => {
      settingsShown.value = true
    }
    const restoreSettingsFocus = () => {
      const root = shell.value?.$el

      if (root instanceof HTMLElement)
        root
          .querySelector<HTMLButtonElement>('.layout-header__settings')
          ?.focus({ preventScroll: true })
    }

    watch(locked, (value) => {
      if (value) settingsShown.value = false
    })
    const mode = computed(() =>
      isTabletOrSmaller.value ? 'side' : getLayoutConfig.value.mode,
    )
    const mixedChildren = computed(
      () =>
        findMenuRoot(
          getMenuOptions.value,
          String(getMenuKey.value),
        )?.children?.filter((option) => option.show !== false) ?? [],
    )

    return () => {
      if (locked.value) return <UnlockScreen {...attrs} />

      const grouped = mode.value === 'mixed' || mode.value === 'split'

      return (
        <>
          <AdminShell
            {...attrs}
            ref="shell"
            layout={getLayoutConfig.value}
            mode={mode.value}
            groupedSidebar={mixedChildren.value.length > 0}
            showTabs={getMenuTagSwitch.value}
            showFooter={getCopyrightSwitch.value}
            busy={
              !slots.default &&
              (!globalMainLayoutLoad.value || layoutContentSpinning.value)
            }
            maximized={layoutContentMaximize.value}
            maximizedStyle={layoutContentMaximizeStyle.value}
            contentRef={LAYOUT_CONTENT_REF}
            restore={() => maximize(false)}
            skipContentLabel={t('skipToContent')}
            restoreLabel={t('restore')}
          >
            {{
              header:
                slots.header ??
                (() => (
                  <>
                    <HeaderWrapper onOpenSettings={openSettings} />
                    {mode.value === 'top' || grouped ? <TopNavigation /> : null}
                  </>
                )),
              sidebar:
                slots.sidebar ??
                (() => (
                  <Menu
                    options={grouped ? mixedChildren.value : void 0}
                    showLogo={!grouped}
                    end={mode.value === 'right'}
                    inert={layoutContentMaximize.value}
                  />
                )),
              tabs: slots.tabs ?? (() => <FeatureWrapper />),
              footer: slots.footer ?? (() => <FooterWrapper />),
              default: slots.default ?? (() => <ContentWrapper />),
              loading: slots.default ? void 0 : () => <ContentLoading />,
            }}
          </AdminShell>
          {!slots.header && (
            <SettingDrawer
              v-model:show={settingsShown.value}
              placement={getDrawerPlacement.value}
              onAfterLeave={restoreSettingsFocus}
            />
          )}
        </>
      )
    }
  },
})
