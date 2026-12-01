import { useI18n } from '@/hooks'
import { useMenuActions, useMenuGetters, useSettingGetters } from '@/store'
import { ShellTopNavigation } from '@ray-template/admin-shell'
import SiderBarLogo from '../Menu/components/SiderBarLogo'

export default defineComponent({
  name: 'TopNavigation',
  props: { grouped: Boolean },
  setup(props) {
    const { t } = useI18n()
    const { getMenuOptions, getMenuKey } = useMenuGetters()
    const { getMenuConfig } = useSettingGetters()
    const { changeMenuModelValue } = useMenuActions()

    return () => (
      <ShellTopNavigation
        items={getMenuOptions.value}
        active={getMenuKey.value}
        grouped={props.grouped}
        label={t('layout.navigation')}
        iconSize={getMenuConfig.value.iconSize}
        select={(option) => changeMenuModelValue(option.fullPath, option)}
      >
        {{
          logo: () =>
            getMenuConfig.value.menuSiderBarLogo ? (
              <SiderBarLogo collapsed={false} />
            ) : null,
        }}
      </ShellTopNavigation>
    )
  },
})
