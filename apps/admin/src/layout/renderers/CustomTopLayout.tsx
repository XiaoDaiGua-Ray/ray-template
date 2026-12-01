import {
  LayoutFooter,
  LayoutFrame,
  LayoutHeaderActions,
  LayoutRow,
  LayoutTabs,
  LayoutTopNavigation,
} from '../blocks'

export default defineComponent({
  name: 'CustomTopLayout',
  setup() {
    return () => (
      <LayoutFrame>
        {{
          header: () => (
            <>
              <LayoutRow>
                <LayoutTabs />
                <LayoutHeaderActions />
              </LayoutRow>
              <LayoutTopNavigation />
            </>
          ),
          footer: () => <LayoutFooter />,
        }}
      </LayoutFrame>
    )
  },
})
