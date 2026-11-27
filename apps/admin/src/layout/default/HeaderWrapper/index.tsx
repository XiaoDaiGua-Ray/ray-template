import SiderBar from '@/layout/components/SiderBar'
import { NFlex } from 'naive-ui'
import type { PropType } from 'vue'

export default defineComponent({
  name: 'LayoutHeaderWrapper',
  props: {
    onOpenSettings: { type: Function as PropType<() => void>, required: true },
  },
  render() {
    return (
      <NFlex size={[0, 0]}>
        <SiderBar onOpenSettings={this.onOpenSettings} />
      </NFlex>
    )
  },
})
