import { useSettingGetters } from '@/store'
import Breadcrumb from '../components/SiderBar/components/Breadcrumb'

export default defineComponent({
  name: 'LayoutBreadcrumb',
  setup() {
    const { getBreadcrumbSwitch } = useSettingGetters()

    return () => getBreadcrumbSwitch.value && <Breadcrumb />
  },
})
