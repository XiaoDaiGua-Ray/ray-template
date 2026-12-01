import './index.scss'
import { apiMockEnabled } from '@/api/admin/client'
import AppShareLink from '@/app-components/app/AppShareLink'
import { LOCAL_OPTIONS } from '@/app-config'
import { useI18n } from '@/hooks'
import ThemeSwitch from '@/layout/components/SiderBar/components/SettingDrawer/components/ThemeSwitch'
import { useSettingActions, useSettingGetters } from '@/store'
import { navigateHorizontalChoice } from '@ray-template/composables/element'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NDropdown, NFlex, NTab, NTabs } from 'naive-ui'
import QRCodeSigning from './components/QRCodeSigning'
import Register from './components/Register'
import Signing from './components/Signing'
import SSOSigning from './components/SSOSigning'

const signInMethods = [
  { name: 'signing', label: 'Signing', Panel: Signing },
  { name: 'register', label: 'Register', Panel: Register },
  { name: 'qrcodeSigning', label: 'QRCodeSigning', Panel: QRCodeSigning },
]

export default defineComponent({
  name: 'RLogin',
  setup() {
    const { updateLocale } = useSettingActions()
    const { getThemeStyle } = useSettingGetters()
    const { t } = useI18n('views.login.index')
    const tabsValue = ref('signing')
    const tabsId = useId()

    watchEffect(() => {
      document.title = t('PageTitle')
    })

    return {
      updateLocale,
      getThemeStyle,
      tabsValue,
      tabsId,
      copyright: __APP_CFG__.layout.copyright,
    }
  },
  render() {
    const { $t } = this
    const copy = (key: string) => $t(`views.login.index.${key}`)

    return (
      <main class={['login', `login--${this.getThemeStyle}`]}>
        <header class="login__header">
          <div class="login__brand">
            <RIcon name="logo/ray" size={36} />
            <span>Ray Admin</span>
          </div>
          <NFlex align="center">
            <ThemeSwitch />
            <NDropdown
              options={LOCAL_OPTIONS}
              onSelect={this.updateLocale}
              trigger="click"
            >
              <NButton quaternary circle aria-label={copy('Language')}>
                <RIcon name="system/language" />
              </NButton>
            </NDropdown>
          </NFlex>
        </header>

        <div class="login__grid">
          <section class="login__panel" aria-labelledby="login-panel-heading">
            <div class="login__panel-heading">
              <p class="login__eyebrow">{copy('Access')}</p>
              <h1 id="login-panel-heading">{copy('Welcome')}</h1>
              <p>
                {copy(
                  apiMockEnabled ? 'AccessDescription' : 'AccountDescription',
                )}
              </p>
            </div>
            {apiMockEnabled ? (
              <>
                <NTabs
                  v-model:value={this.tabsValue}
                  type="line"
                  size="medium"
                  {...{ role: 'tablist' }}
                  aria-label={copy('SignInMethods')}
                >
                  {signInMethods.map(({ name, label }) => (
                    <NTab
                      key={name}
                      name={name}
                      {...{
                        id: `${this.tabsId}-tab-${name}`,
                        role: 'tab',
                        tabindex: this.tabsValue === name ? 0 : -1,
                        onKeydown: (event: KeyboardEvent) =>
                          navigateHorizontalChoice(event),
                      }}
                      aria-selected={this.tabsValue === name}
                      aria-controls={`${this.tabsId}-panel-${name}`}
                      tab={() => copy(label)}
                    />
                  ))}
                </NTabs>
                {signInMethods.map(({ name, Panel }) => (
                  <div
                    key={name}
                    id={`${this.tabsId}-panel-${name}`}
                    class="login__method"
                    role="tabpanel"
                    aria-labelledby={`${this.tabsId}-tab-${name}`}
                    hidden={this.tabsValue !== name}
                    tabindex={name === 'signing' ? void 0 : 0}
                  >
                    {this.tabsValue === name && <Panel />}
                  </div>
                ))}
                <div class="login__secondary">
                  <span>{copy('OtherSignInOptions')}</span>
                  <SSOSigning />
                </div>
              </>
            ) : (
              <Signing />
            )}
          </section>

          <section class="login__story" aria-labelledby="login-intro">
            <div class="login__story-copy">
              <p class="login__eyebrow">RAY TEMPLATE / WORKSPACE</p>
              <h2 id="login-intro">{copy('RayTemplate')}</h2>
              <p>{copy('TemplateDescription')}</p>
              <ul class="login__stack" aria-label={copy('Stack')}>
                <li>Vue 3</li>
                <li>TypeScript</li>
                <li>Naive UI</li>
              </ul>
            </div>
            <div class="login__mark" aria-hidden="true">
              <RIcon name="logo/ray" size={128} />
            </div>
          </section>
        </div>

        <footer class="login__footer">
          <span>{this.copyright}</span>
          <div aria-label={copy('Resources')}>
            <AppShareLink />
          </div>
        </footer>
      </main>
    )
  },
})
