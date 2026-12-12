import './index.scss'
import { useI18n } from '@/hooks'
import { useSettingActions, useSettingGetters } from '@/store'
import { RModal } from '@ray-template/ui/modal'
import LockScreen from './components/LockScreen'

export default defineComponent({
  name: 'AppLockScreen',
  setup() {
    const { t } = useI18n('appComponents.lockScreen')
    const { updateSettingState } = useSettingActions()
    const { getLockScreenSwitch } = useSettingGetters()
    const restoreFocus = async () => {
      // 等退场的输入框从 DOM 移除，避免焦点随弹窗一起丢失。
      await nextTick()

      if (document.activeElement === document.body)
        document
          .querySelector<HTMLElement>(
            '.screen-lock input, .layout-header__account',
          )
          ?.focus({ preventScroll: true })
    }

    return () => (
      <RModal
        show={getLockScreenSwitch.value}
        onUpdateShow={(value) => updateSettingState('lockScreenSwitch', value)}
        onAfterLeave={restoreFocus}
        transformOrigin="center"
        maskClosable={false}
        preset="card"
        cardWidth={408}
        closable={false}
        class="screen-lock__dialog"
        aria-label={t('title')}
      >
        <LockScreen />
      </RModal>
    )
  },
})
