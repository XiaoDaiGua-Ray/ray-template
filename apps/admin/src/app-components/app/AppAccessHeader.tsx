import { LOCAL_OPTIONS } from '@/app-config'
import { useI18n, useTheme } from '@/hooks'
import { useSettingActions, useSettingGetters } from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { themeStyles } from '@ray-template/ui/theme-presets'
import type { ThemeStyle } from '@ray-template/ui/theme-presets'
import { NButton, NDropdown } from 'naive-ui'

export default defineComponent({
  name: 'AppAccessHeader',
  setup() {
    const { updateLocale, updateSettingState } = useSettingActions()
    const { getThemeStyle, getAppTheme, getLocaleLanguage, getSideBarLogo } =
      useSettingGetters()
    const { toggleTheme } = useTheme()
    const { t } = useI18n('views.login.index')
    const { t: translate } = useI18n()
    const changeStyle = (value: ThemeStyle) =>
      updateSettingState('themeStyle', value)

    return () => (
      <>
        <header class="workspace-access__header">
          <div class="workspace-access__brand">
            <RIcon name="logo/ray" size={30} aria-hidden="true" />
            <span>{getSideBarLogo.value?.title?.trim() || t('Workspace')}</span>
          </div>
          <div class="workspace-access__tools">
            <NDropdown
              options={themeStyles.map((key) => ({
                label: translate(`preferences.themeStyle.${key}`),
                key,
              }))}
              value={getThemeStyle.value}
              onSelect={changeStyle}
              trigger="click"
            >
              <NButton
                quaternary
                circle
                aria-label={translate('preferences.appearance.themeStyle')}
                aria-haspopup="menu"
                {...{ title: translate('preferences.appearance.themeStyle') }}
              >
                <RIcon
                  name="navigation/appearance"
                  size={17}
                  aria-hidden="true"
                />
              </NButton>
            </NDropdown>
            <NButton
              quaternary
              circle
              aria-label={translate('preferences.theme.darkMode')}
              aria-pressed={getAppTheme.value}
              {...{ title: t(getAppTheme.value ? 'ToLight' : 'ToDark') }}
              onClick={toggleTheme}
            >
              <RIcon
                name={getAppTheme.value ? 'system/light' : 'system/dark'}
                size={17}
                aria-hidden="true"
              />
            </NButton>
            <NDropdown
              options={LOCAL_OPTIONS}
              value={getLocaleLanguage.value}
              onSelect={updateLocale}
              trigger="click"
            >
              <NButton
                quaternary
                circle
                aria-label={t('Language')}
                aria-haspopup="menu"
                {...{ title: t('Language') }}
              >
                <RIcon name="system/language" size={17} aria-hidden="true" />
              </NButton>
            </NDropdown>
          </div>
        </header>
        <div class="workspace-access__art" aria-hidden="true">
          <span class="workspace-access__tile">
            <RIcon name="logo/ray" size={76} aria-hidden="true" />
          </span>
        </div>
      </>
    )
  },
})
