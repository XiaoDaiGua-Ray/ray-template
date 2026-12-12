import '../../index.scss'
import AppAccessHeader from '@/app-components/app/AppAccessHeader'
import AccountAvatar from '@/app-components/app/AppAvatar/AccountAvatar'
import { APP_CATCH_KEY } from '@/app-config'
import { useI18n } from '@/hooks'
import {
  useSettingGetters,
  useSigningActions,
  useSigningGetters,
} from '@/store'
import { getStorage, removeStorage } from '@/utils/cache'
import { decrypt } from '@/utils/legacy-crypto/decrypt'
import { useEventListener, useTitle } from '@vueuse/core'
import dayjs from 'dayjs'
import { NButton } from 'naive-ui'
import useAppLockScreen from '../../appLockVar'
import LockForm from '../../LockForm'

export default defineComponent({
  name: 'UnlockScreen',
  setup() {
    const { t } = useI18n('appComponents.lockScreen')
    const { t: accountText } = useI18n('account')
    const { logout } = useSigningActions()
    const { getSigningCallback } = useSigningGetters()
    const { setLockAppScreen } = useAppLockScreen()
    const { getLocaleLanguage } = useSettingGetters()
    const now = shallowRef(dayjs())
    const date = computed(() =>
      new Intl.DateTimeFormat(getLocaleLanguage.value, {
        dateStyle: 'full',
      }).format(now.value.toDate()),
    )
    let clockTimer: ReturnType<typeof setTimeout> | undefined

    useTitle(() => t('locked'))

    // 在分钟边界更新，切回标签页时立即校准跨日的日期和时间。
    const updateClock = () => {
      clearTimeout(clockTimer)

      if (document.hidden) return

      now.value = dayjs()
      clockTimer = setTimeout(updateClock, 60_000 - (Date.now() % 60_000))
    }

    onMounted(updateClock)
    useEventListener(document, 'visibilitychange', updateClock)
    onBeforeUnmount(() => clearTimeout(clockTimer))

    const signOut = async () => {
      try {
        await logout()

        return true
      } catch {
        window.$message.error(accountText('signOutFailed'))

        return false
      }
    }
    const backToSigning = () => {
      window.$dialog.create({
        title: t('backToSignIn'),
        content: t('returnPrompt'),
        showIcon: false,
        positiveText: t('signIn'),
        negativeText: t('cancel'),
        positiveButtonProps: { type: 'primary' },
        onPositiveClick: signOut,
      })
    }
    const unlock = (password: string) => {
      const key = APP_CATCH_KEY.appLockScreenPasswordKey
      const saved = getStorage<string>(key, 'localStorage')
      const expected: unknown = saved && decrypt(saved)

      if (typeof expected !== 'string' || !expected) return 'passwordChanged'

      if (expected !== password) return 'wrongPassword'

      setLockAppScreen(false)
      removeStorage(key, 'localStorage')
    }

    return () => (
      <main class="workspace-access screen-lock">
        <AppAccessHeader />
        <section
          class="workspace-access__panel"
          aria-labelledby="locked-account"
        >
          <time
            class="screen-lock__time"
            datetime={now.value.format('YYYY-MM-DDTHH:mm')}
          >
            <span>{now.value.format('HH:mm')}</span>
            {date.value}
          </time>
          <div class="screen-lock__identity">
            <AccountAvatar
              round
              size={44}
              name={getSigningCallback.value.name}
              src={getSigningCallback.value.avatar}
            />
            <h1 id="locked-account">{getSigningCallback.value.name}</h1>
            <p>{t('locked')}</p>
          </div>
          <LockForm unlock confirm={unlock} />
        </section>
        <footer class="workspace-access__footer">
          <NButton text class="screen-lock__switch" onClick={backToSigning}>
            {t('backToSignIn')}
          </NButton>
        </footer>
      </main>
    )
  },
})
