import { useDevice } from '@/hooks'
import {
  LayoutBreadcrumb,
  LayoutFooter,
  LayoutFrame,
  LayoutHeaderActions,
  LayoutNavigation,
  LayoutRow,
  LayoutTabs,
  LayoutTopNavigation,
} from '@/layout/blocks'
import type { LayoutBlock, LayoutDesign } from '@/layout/designer'
import { layoutHostKey } from '@/layout/host-context'
import type { Component } from 'vue'

const blocks = {
  actions: LayoutHeaderActions,
  breadcrumb: LayoutBreadcrumb,
  navigation: LayoutTopNavigation,
  tabs: LayoutTabs,
} satisfies Record<LayoutBlock, Component>

export function useLayoutDraftPreview(design: LayoutDesign) {
  const host = inject(layoutHostKey, null)
  const { isTabletOrSmaller } = useDevice()
  const canPreview = computed(() => !!host && !isTabletOrSmaller.value)
  const rows = (groups: LayoutBlock[][]) =>
    groups.length
      ? () =>
          groups.map((group) => (
            <LayoutRow>
              {group.map((block) => h(blocks[block], { key: block }))}
            </LayoutRow>
          ))
      : void 0
  const renderer = defineComponent({
    name: 'WorkspaceDraftPreview',
    setup: () => () => (
      <LayoutFrame
        sidebarPlacement={design.sidebar === 'right' ? 'right' : 'left'}
      >
        {{
          header: rows(design.rows),
          bottom: rows(design.bottomRows ?? []),
          sidebar:
            design.sidebar && design.sidebar !== 'none'
              ? () => <LayoutNavigation end={design.sidebar === 'right'} />
              : void 0,
          footer: design.footer ? () => <LayoutFooter /> : void 0,
        }}
      </LayoutFrame>
    ),
  })
  const previewing = computed(() => host?.draftRenderer.value === renderer)
  const stop = () => {
    if (host?.draftRenderer.value === renderer)
      host.draftRenderer.value = void 0
  }

  watch(
    canPreview,
    (available) => {
      if (!available) stop()
    },
    { flush: 'sync' },
  )
  onDeactivated(stop)
  onScopeDispose(stop)

  return {
    canPreview,
    previewing,
    togglePreview: () => {
      if (previewing.value) stop()
      else if (host && canPreview.value) host.draftRenderer.value = renderer
    },
  }
}
