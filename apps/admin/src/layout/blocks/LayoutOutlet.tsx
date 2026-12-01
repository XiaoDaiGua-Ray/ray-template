import { useElementSize } from '@vueuse/core'
import { layoutFrameKey } from '../host-context'
import LayoutFrame from './LayoutFrame'
import OutletTarget from './OutletTarget'

export default defineComponent({
  name: 'LayoutOutlet',
  setup() {
    if (inject(layoutFrameKey, false)) return () => <OutletTarget />

    const frame = useTemplateRef<InstanceType<typeof LayoutFrame>>('frame')
    const { height } = useElementSize(frame)

    return () => (
      <LayoutFrame
        ref="frame"
        embedded
        style={
          height.value
            ? { '--layout-content-height': `${height.value}px` }
            : void 0
        }
      />
    )
  },
})
