import AccountAvatar from '@/app-components/app/AppAvatar/AccountAvatar'
import { APP_CATCH_KEY } from '@/app-config'
import { useI18n } from '@/hooks'
import { useSettingActions, useSigningGetters } from '@/store'
import { getStorage, setStorage } from '@/utils/cache'
import { encrypt } from '@/utils/legacy-crypto/encrypt'
import useAppLockScreen from '../../appLockVar'
import LockForm from '../../LockForm'

export default defineComponent({
  name: 'LockScreen',
  setup() {
    const { t } = useI18n('appComponents.lockScreen')
    const { getSigningCallback } = useSigningGetters()
    const { updateSettingState } = useSettingActions()
    const { setLockAppScreen } = useAppLockScreen()
    const close = () => updateSettingState('lockScreenSwitch', false)
    const lock = (password: string) => {
      const key = APP_CATCH_KEY.appLockScreenPasswordKey
      const encrypted = encrypt(password)

      // 写入失败时保留设置弹窗，避免进入无法用本次密码解开的锁屏。
      setStorage(key, encrypted, 'localStorage')

      if (getStorage(key, 'localStorage') !== encrypted) return 'storageFailed'

      setLockAppScreen(true)
      close()
    }

    return () => (
      <section class="screen-lock__setup">
        <header>
          <AccountAvatar
            round
            size={48}
            name={getSigningCallback.value.name}
            src={getSigningCallback.value.avatar}
          />
          <div>
            <h2>{t('title')}</h2>
            <p>{getSigningCallback.value.name}</p>
          </div>
        </header>
        <p>{t('setupHint')}</p>
        <LockForm confirm={lock} onCancel={close} />
      </section>
    )
  },
})
