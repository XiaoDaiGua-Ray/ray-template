import './index.scss'
import { apiMockEnabled } from '@/api/admin/client'
import AppAccessHeader from '@/app-components/app/AppAccessHeader'
import AppShareLink from '@/app-components/app/AppShareLink'
import { useI18n } from '@/hooks'
import { NButton, NModal } from 'naive-ui'
import Register from './components/Register'
import Signing from './components/Signing'
import SSOSigning from './components/SSOSigning'

const QRCodeSigning = defineAsyncComponent(
  () => import('./components/QRCodeSigning'),
)

export default defineComponent({
  name: 'RLogin',
  setup() {
    const { t } = useI18n('views.login.index')
    const dialog = ref<'Resources' | 'Examples'>()

    watchEffect(() => {
      document.title = t('PageTitle')
    })

    return () => (
      <main class="workspace-access login">
        <AppAccessHeader />
        <section
          class="workspace-access__panel"
          aria-labelledby="login-panel-heading"
        >
          <h1 id="login-panel-heading">{t('PageTitle')}</h1>
          <p class="login__description">{t('Description')}</p>
          <Signing />
        </section>

        <footer class="workspace-access__footer">
          {apiMockEnabled && (
            <NButton
              text
              aria-haspopup="dialog"
              onClick={() => {
                dialog.value = 'Examples'
              }}
            >
              {t('Examples')}
            </NButton>
          )}
          <NButton
            text
            aria-haspopup="dialog"
            onClick={() => {
              dialog.value = 'Resources'
            }}
          >
            {t('Resources')}
          </NButton>
        </footer>
        <NModal
          show={!!dialog.value}
          preset="card"
          class="login-extra"
          closeFocusable
          title={dialog.value && t(dialog.value)}
          aria-label={dialog.value && t(dialog.value)}
          style={{ width: 'min(430px, calc(100vw - 32px))' }}
          onUpdateShow={(show) => {
            if (!show) dialog.value = void 0
          }}
        >
          {dialog.value === 'Resources' ? (
            <>
              <AppShareLink variant="cards" />
              <p class="login-extra__copyright">
                {__APP_CFG__.layout.copyright}
              </p>
            </>
          ) : apiMockEnabled && dialog.value === 'Examples' ? (
            <>
              <Register />
              <div class="login-extra__providers">
                <span>{t('OtherSignInOptions')}</span>
                <SSOSigning />
              </div>
              <QRCodeSigning />
            </>
          ) : null}
        </NModal>
      </main>
    )
  },
})
