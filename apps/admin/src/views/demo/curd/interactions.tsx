import { useI18n } from '@/hooks/template/useI18n'
import { useForm } from '@ray-template/ui/form'
import { cloneDeep, isEqual } from 'lodash-es'
import { NAlert, useDialog } from 'naive-ui'

export type WriteResult = 'duplicate' | 'missingRecord' | 'saveFailed' | void

export const useCurdConfirmation = () => {
  const dialog = useDialog()
  let pending: Promise<boolean> | undefined
  let close: (() => void) | undefined
  let active = true

  onScopeDispose(() => {
    active = false
    close?.()
  })

  return (title: string, content: string, accept: string, cancel: string) => {
    if (pending) return pending

    pending = new Promise<boolean>((resolve) => {
      let accepted = false
      const confirmation = dialog.warning({
        title,
        content,
        positiveText: accept,
        negativeText: cancel,
        positiveButtonProps: { type: 'error' },
        closable: false,
        maskClosable: false,
        onPositiveClick: () => {
          accepted = true
        },
        onAfterLeave: () => {
          close = void 0
          pending = void 0
          resolve(active && accepted)
        },
      })

      close = confirmation.destroy
    })

    return pending
  }
}

export const useCurdEditor = <Draft extends Record<string, unknown>>(
  initial: Draft,
  save: (draft: Draft) => WriteResult,
  onSaved: () => void,
) => {
  const { t } = useI18n('curd')
  const confirm = useCurdConfirmation()
  const [register, { validate, formConditionRef: draft }] = useForm(initial)
  const baseline = shallowRef(initial)
  const dirty = computed(() => !isEqual(draft.value, baseline.value))
  const saving = ref(false)
  const error = ref<Exclude<WriteResult, void> | 'checkFields'>()
  const errorSummary = shallowRef<HTMLElement>()
  let active = true

  onScopeDispose(() => {
    active = false
  })

  const canLeave = () =>
    !saving.value &&
    (!dirty.value ||
      confirm(
        t('discardTitle'),
        t('discardMessage'),
        t('discard'),
        t('keepEditing'),
      ))

  const beforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault()
    event.returnValue = ''
  }

  watch(
    () => dirty.value || saving.value,
    (hasDraft, _, onCleanup) => {
      if (!hasDraft) return

      window.addEventListener('beforeunload', beforeUnload)
      onCleanup(() => window.removeEventListener('beforeunload', beforeUnload))
    },
    { flush: 'sync' },
  )

  const submit = async (event: Event) => {
    event.preventDefault()

    if (saving.value) return

    saving.value = true
    error.value = void 0

    try {
      try {
        await validate()
      } catch {
        error.value = 'checkFields'

        return
      }

      if (!active) return

      const snapshot = cloneDeep(draft.value)

      error.value = save(snapshot) ?? void 0

      if (error.value) return

      baseline.value = snapshot
    } catch {
      error.value = 'saveFailed'

      return
    } finally {
      saving.value = false

      if (error.value && active) {
        await nextTick()
        errorSummary.value?.focus()
      }
    }

    onSaved()
  }

  return {
    draft,
    dirty,
    saving,
    canLeave,
    formProps: {
      onRegister: register,
      onSubmit: submit,
      onKeydownCapture: (event: KeyboardEvent) => {
        if (event.isComposing && event.key === 'Enter') event.preventDefault()
      },
      novalidate: true,
    },
    errorNotice: () =>
      error.value && (
        <div ref={errorSummary} tabindex={-1}>
          <NAlert type="error">{t(error.value)}</NAlert>
        </div>
      ),
  }
}
