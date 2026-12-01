import { useSettingGetters } from '@/store'
import FooterWrapper from '../default/FooterWrapper'

export default defineComponent({
  name: 'LayoutFooter',
  setup() {
    const { getCopyrightSwitch } = useSettingGetters()

    return () => getCopyrightSwitch.value && <FooterWrapper />
  },
})
