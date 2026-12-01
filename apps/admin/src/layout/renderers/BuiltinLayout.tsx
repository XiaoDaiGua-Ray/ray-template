import { useMenuGetters, useRuntimeGetters } from '@/store'
import {
  LayoutFooter,
  LayoutFrame,
  LayoutHeader,
  LayoutNavigation,
  LayoutTabs,
  LayoutTopNavigation,
} from '../blocks'
import { findMenuRoot } from '../navigation'

interface BuiltinRegions {
  sidebar?: 'left' | 'right' | 'children'
  topNavigation?: 'all' | 'groups'
  wideHeader?: boolean
}

export function createBuiltinLayout({
  sidebar,
  topNavigation,
  wideHeader,
}: BuiltinRegions) {
  return defineComponent({
    name: 'BuiltinLayout',
    setup() {
      const { getMenuOptions, getMenuKey } = useMenuGetters()
      const { layoutContentMaximize } = useRuntimeGetters()
      const children = computed(
        () =>
          findMenuRoot(
            getMenuOptions.value,
            String(getMenuKey.value),
          )?.children?.filter((option) => option.show !== false) ?? [],
      )

      return () => (
        <LayoutFrame
          sidebarPlacement={sidebar === 'right' ? 'right' : 'left'}
          wideHeader={wideHeader}
        >
          {{
            header: () => (
              <>
                <LayoutHeader />
                {topNavigation && (
                  <LayoutTopNavigation grouped={topNavigation === 'groups'} />
                )}
              </>
            ),
            sidebar:
              sidebar && (sidebar !== 'children' || children.value.length)
                ? () => (
                    <LayoutNavigation
                      options={sidebar === 'children' ? children.value : void 0}
                      showLogo={sidebar !== 'children'}
                      end={sidebar === 'right'}
                      inert={layoutContentMaximize.value}
                    />
                  )
                : void 0,
            tabs: () => <LayoutTabs />,
            footer: () => <LayoutFooter />,
          }}
        </LayoutFrame>
      )
    },
  })
}

export default createBuiltinLayout({ sidebar: 'left' })
