import { useSettingGetters } from '@/store'
import MenuTag from '../components/MenuTag'
import { layoutHostKey } from '../host-context'

export default defineComponent({
  name: 'LayoutTabs',
  setup() {
    const { getMenuTagSwitch } = useSettingGetters()
    const host = inject(layoutHostKey)

    return () => getMenuTagSwitch.value && (host?.slots.tabs?.() ?? <MenuTag />)
  },
})
