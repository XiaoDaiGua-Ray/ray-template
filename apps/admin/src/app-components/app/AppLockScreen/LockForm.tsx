import AppPasswordReveal from '@/app-components/app/AppPasswordReveal'
import { useI18n } from '@/hooks'
import { accessFieldTheme, accessInputTheme } from '@/styles/access'
import { RForm, useForm } from '@ray-template/ui/form'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NFormItem, NInput } from 'naive-ui'
import type { InputInst } from 'naive-ui'
import type { PropType } from 'vue'

export default defineComponent({
  name: 'LockForm',
  props: {
    unlock: Boolean,
    confirm: {
      type: Function as PropType<(password: string) => string | void>,
      required: true,
    },
  },
  emits: ['cancel'],
  setup(props, { emit }) {
    const { t } = useI18n('appComponents.lockScreen')
    const [register, { validate, restoreValidation }] = useForm()
    const field = shallowRef<InputInst>()
    const id = useId()
    const model = reactive({ password: '' })
    const error = ref('')
    const visible = ref(false)
    const checking = ref(false)
    const rule = {
      required: true,
      min: 6,
      max: 12,
      trigger: 'submit',
      renderMessage: () => <span role="alert">{t('passwordRule')}</span>,
    }

    const submit = async (event: Event) => {
      event.preventDefault()

      if (checking.value) return

      checking.value = true

      try {
        try {
          await validate()
        } catch {
          field.value?.focus()

          return
        }

        const failure = props.confirm(model.password)

        if (failure) {
          error.value = failure
          field.value?.focus()
          field.value?.select()
        } else {
          model.password = ''
          visible.value = false
        }
      } finally {
        checking.value = false
      }
    }

    return () => (
      <RForm
        model={model}
        onRegister={register}
        onSubmit={submit}
        showRequireMark={false}
        {...{ method: 'post', novalidate: true }}
      >
        <NFormItem
          class="access-field"
          themeOverrides={accessFieldTheme}
          path="password"
          label={t('passwordLabel')}
          labelProps={{ for: id }}
          rule={rule}
          validationStatus={error.value ? 'error' : void 0}
        >
          {{
            default: () => (
              <NInput
                ref={field}
                value={model.password}
                onUpdateValue={(value) => {
                  model.password = value
                  error.value = ''
                  restoreValidation()
                }}
                autofocus
                clearable
                type={visible.value ? 'text' : 'password'}
                size="large"
                minlength={6}
                maxlength={props.unlock ? void 0 : 12}
                themeOverrides={accessInputTheme}
                inputProps={{
                  id,
                  'aria-label': t('passwordLabel'),
                  'aria-invalid': !!error.value,
                  autocomplete: 'off',
                  enterkeyhint: 'go',
                  required: true,
                  onKeydown: (e) => {
                    if (e.key === 'Enter' && (e.repeat || e.isComposing))
                      e.preventDefault()
                  },
                }}
                placeholder={t(
                  props.unlock ? 'unlockPlaceholder' : 'lockPlaceholder',
                )}
              >
                {{
                  prefix: () => (
                    <RIcon name="action/lock" size={18} aria-hidden="true" />
                  ),
                  suffix: () =>
                    !props.unlock && (
                      <AppPasswordReveal
                        v-model:visible={visible.value}
                        controls={id}
                        label={t(
                          visible.value ? 'hidePassword' : 'showPassword',
                        )}
                      />
                    ),
                }}
              </NInput>
            ),
            feedback: () =>
              error.value ? <span role="alert">{t(error.value)}</span> : null,
          }}
        </NFormItem>
        <div
          class={props.unlock ? 'screen-lock__submit' : 'screen-lock__actions'}
        >
          {!props.unlock && (
            <NButton
              attrType="button"
              quaternary
              onClick={() => emit('cancel')}
            >
              {t('cancel')}
            </NButton>
          )}
          <NButton
            class={['access-action', props.unlock && 'screen-lock__unlock']}
            bordered={false}
            attrType="submit"
            type="primary"
            block={props.unlock}
            iconPlacement="right"
          >
            {{
              default: () => t(props.unlock ? 'unlock' : 'lock'),
              icon: props.unlock
                ? () => (
                    <RIcon
                      name="directional/right_arrow"
                      size={18}
                      aria-hidden="true"
                    />
                  )
                : void 0,
            }}
          </NButton>
        </div>
      </RForm>
    )
  },
})
