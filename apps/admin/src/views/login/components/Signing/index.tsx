import { AdminApiError, apiMockEnabled } from '@/api/admin/client'
import AppPasswordReveal from '@/app-components/app/AppPasswordReveal'
import { useI18n } from '@/hooks'
import { loadAccountRoutes } from '@/router'
import { resolveLandingPath } from '@/router/utils/resolve-landing-path'
import { useSigningActions } from '@/store'
import { announceAdminSessionChange } from '@/store/modules/signing'
import { accessFieldTheme, accessInputTheme } from '@/styles/access'
import { RForm, useForm } from '@ray-template/ui/form'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NFormItem, NInput, NText } from 'naive-ui'

const roles = [
  ['user001', 'UseDemo', 'users/user-shield'],
  ['user011', 'UseManager', 'users/users'],
  ['user002', 'UseMember', 'users/user'],
] as const

export default defineComponent({
  name: 'RSigning',
  setup() {
    const [register, { validate }] = useForm()
    const { t } = useI18n('views.login.index')
    const { signing, clearSigningCallback } = useSigningActions()
    const router = useRouter()
    const route = useRoute()
    const pending = ref<string>()
    const loading = computed(() => !!pending.value)
    const errorKey = ref('')
    const capsLock = ref(false)
    const passwordVisible = ref(false)
    const signingForm = reactive({ name: '', pwd: '' })
    const nameId = useId()
    const passwordId = useId()

    const checkCapsLock = (event: KeyboardEvent) => {
      capsLock.value = event.getModifierState('CapsLock')
    }

    watch(signingForm, () => {
      errorKey.value = ''
    })

    const required = (id: string) => ({
      required: true,
      trigger: 'input',
      renderMessage: () => (
        <span role="alert" id={`${id}-error`}>
          {t('Required')}
        </span>
      ),
    })
    const rules = {
      name: required(nameId),
      pwd: required(passwordId),
    }

    const nextField = (event: KeyboardEvent) => {
      if (
        event.key !== 'Enter' ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return

      if (signingForm.name && !signingForm.pwd) {
        event.preventDefault()
        document.getElementById(passwordId)?.focus()
      }
    }

    const handleLogin = async (demo?: string) => {
      if (loading.value) return

      pending.value = demo ?? 'account'
      errorKey.value = ''

      if (!demo) {
        try {
          await validate()
        } catch {
          pending.value = void 0
          document
            .getElementById(!signingForm.name ? nameId : passwordId)
            ?.focus()

          return
        }
      }

      let signedIn = false

      try {
        await signing(demo ? { name: demo, pwd: '123456' } : { ...signingForm })
        signedIn = true
        await loadAccountRoutes()

        announceAdminSessionChange()
        await router.replace(resolveLandingPath(router, route.query.redirect))
      } catch (error) {
        if (signedIn) clearSigningCallback()

        errorKey.value = signedIn
          ? 'RouteLoadError'
          : error instanceof AdminApiError && error.code === 429
            ? 'RateLimit'
            : error instanceof AdminApiError &&
                error.key === 'invalidCredentials'
              ? 'SignInError'
              : 'SignInUnavailable'
      } finally {
        pending.value = void 0
      }
    }

    return () => (
      <RForm
        {...{ method: 'post', novalidate: true }}
        class="login__form"
        autocomplete="on"
        model={signingForm}
        showRequireMark={false}
        onRegister={register}
        rules={rules}
        onSubmit={(event: Event) => {
          event.preventDefault()
          void handleLogin()
        }}
      >
        <NFormItem
          class="access-field"
          themeOverrides={accessFieldTheme}
          label={t('Name')}
          labelProps={{ for: nameId }}
          path="name"
        >
          <NInput
            size="large"
            themeOverrides={accessInputTheme}
            readonly={loading.value}
            v-model:value={signingForm.name}
            inputProps={{
              id: nameId,
              'aria-describedby': `${nameId}-error`,
              name: 'username',
              autocomplete: 'username',
              autocapitalize: 'off',
              autocorrect: 'off',
              spellcheck: false,
              required: true,
              enterkeyhint: 'next',
            }}
            placeholder={t('NameHint')}
            onKeydown={nextField}
          >
            {{
              prefix: () => (
                <RIcon name="users/user" size={17} aria-hidden="true" />
              ),
            }}
          </NInput>
        </NFormItem>
        <NFormItem
          class="access-field"
          themeOverrides={accessFieldTheme}
          label={t('Password')}
          labelProps={{ for: passwordId }}
          path="pwd"
        >
          {{
            default: () => (
              <NInput
                size="large"
                themeOverrides={accessInputTheme}
                readonly={loading.value}
                v-model:value={signingForm.pwd}
                onBlur={() => {
                  capsLock.value = false
                }}
                inputProps={{
                  id: passwordId,
                  'aria-describedby': `${passwordId}-error`,
                  name: 'password',
                  autocomplete: 'current-password',
                  onKeydown: checkCapsLock,
                  onKeyup: checkCapsLock,
                  required: true,
                  enterkeyhint: 'go',
                }}
                type={passwordVisible.value ? 'text' : 'password'}
                placeholder={t('PasswordHint')}
              >
                {{
                  prefix: () => (
                    <RIcon name="action/lock" size={18} aria-hidden="true" />
                  ),
                  suffix: () => (
                    <AppPasswordReveal
                      v-model:visible={passwordVisible.value}
                      controls={passwordId}
                      label={t(
                        passwordVisible.value ? 'HidePassword' : 'ShowPassword',
                      )}
                    />
                  ),
                }}
              </NInput>
            ),
            feedback: () =>
              errorKey.value ? (
                <NText type="error" {...{ role: 'alert' }}>
                  {t(errorKey.value)}
                </NText>
              ) : capsLock.value ? (
                <span role="status">{t('CapsLock')}</span>
              ) : null,
          }}
        </NFormItem>
        <NButton
          block
          class="login__submit access-action"
          bordered={false}
          type="primary"
          size="large"
          iconPlacement="right"
          attrType="submit"
          aria-busy={pending.value === 'account'}
          loading={pending.value === 'account'}
          disabled={loading.value && pending.value !== 'account'}
        >
          {{
            default: () => t('Login'),
            icon: () => (
              <RIcon
                name="directional/right_arrow"
                size={18}
                aria-hidden="true"
              />
            ),
          }}
        </NButton>
        {apiMockEnabled && (
          <fieldset class="login__roles">
            <legend>{t('DemoRoles')}</legend>
            <div>
              {roles.map(([name, label, icon]) => (
                <NButton
                  key={name}
                  secondary
                  attrType="button"
                  aria-busy={pending.value === name}
                  loading={pending.value === name}
                  disabled={loading.value && pending.value !== name}
                  onClick={() => void handleLogin(name)}
                >
                  {{
                    default: () => t(label),
                    icon: () => (
                      <RIcon name={icon} size={16} aria-hidden="true" />
                    ),
                  }}
                </NButton>
              ))}
            </div>
          </fieldset>
        )}
      </RForm>
    )
  },
})
