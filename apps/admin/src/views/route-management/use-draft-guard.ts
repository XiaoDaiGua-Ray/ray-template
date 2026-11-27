import { useI18n } from '@/hooks'
import { useSigningGetters } from '@/store'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

export function useRouteDraftGuard(
  dirty: () => boolean,
  saving: () => boolean,
) {
  const { t } = useI18n('routeManagement')
  const { getSigningCallback } = useSigningGetters()
  let pending: Promise<boolean> | undefined
  let dialog: ReturnType<typeof window.$dialog.warning> | undefined

  const confirmDiscard = () => {
    if (!dirty()) return Promise.resolve(true)

    pending ??= new Promise<boolean>((resolve) => {
      let discarded = false

      dialog = window.$dialog.warning({
        title: t('discardTitle'),
        content: t('discardPrompt'),
        positiveText: t('discardChanges'),
        negativeText: t('keepEditing'),
        closable: false,
        maskClosable: false,
        onPositiveClick: () => {
          discarded = true
        },
        onAfterLeave: () => {
          pending = void 0
          dialog = void 0
          resolve(discarded)
        },
      })
    })

    return pending
  }

  const canLeave = () =>
    !getSigningCallback.value.id || (!saving() && confirmDiscard())

  onBeforeRouteLeave(canLeave)
  onBeforeRouteUpdate(canLeave)
  onScopeDispose(() => dialog?.destroy())

  return confirmDiscard
}
