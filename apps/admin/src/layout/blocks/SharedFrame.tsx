import { AdminShell } from '@ray-template/admin-shell'
import type { LayoutConfig } from '@ray-template/admin-shell'
import { cloneVNode } from 'vue'
import type { PropType } from 'vue'
import { layoutFrameKey, layoutHostKey } from '../host-context'
import OutletTarget from './OutletTarget'

export default defineComponent({
  name: 'SharedFrame',
  props: {
    onFailure: {
      type: Function as PropType<(error: unknown) => void>,
      required: true,
    },
  },
  setup(props) {
    const host = inject(layoutHostKey)!

    provide(layoutFrameKey, true)
    let lastLayout: LayoutConfig | undefined
    let mountedRenderer: typeof host.sharedFrame.value
    const markReady = () => {
      mountedRenderer = host.sharedFrame.value
    }

    onMounted(markReady)
    onUpdated(markReady)
    onErrorCaptured((error) => {
      if (!host.sharedFrame.value || mountedRenderer === host.sharedFrame.value)
        return

      props.onFailure(error)

      return false
    })

    return () => {
      const render = host.sharedFrame.value

      if (render) {
        const frame = render()

        lastLayout = frame.props!.layout as LayoutConfig

        return cloneVNode(frame, { 'data-shared-layout-frame': '' })
      }

      if (!lastLayout) return null

      // 验证候选布局期间保留同一内容节点，回退时 iframe 的浏览上下文仍在。
      return h(
        AdminShell,
        {
          layout: lastLayout,
          'data-shared-layout-frame': '',
          style: { display: 'none' },
          inert: true,
          sidebarPlacement: 'none',
          restoreOnUnmount: false,
        },
        { default: () => <OutletTarget /> },
      )
    }
  },
})
