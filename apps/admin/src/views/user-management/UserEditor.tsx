import { createUser, updateUser } from '@/api/admin'
import { AdminApiError } from '@/api/admin/client'
import { userInputSchema } from '@/api/admin/contracts'
import type { AdminUser, UserInput, UserOptions } from '@/api/admin/contracts'
import { useAccess, useI18n } from '@/hooks'
import { useSigningGetters } from '@/store'
import { RForm, useForm } from '@ray-template/ui/form'
import {
  NAlert,
  NButton,
  NFlex,
  NFormItem,
  NInput,
  NModal,
  NRadio,
  NRadioGroup,
  NSelect,
} from 'naive-ui'
import type { FormRules, InputInst } from 'naive-ui'
import { is } from 'valibot'
import type { PropType } from 'vue'
import { useUserErrorMessage } from './error-message'

export default defineComponent({
  name: 'UserEditor',
  props: {
    user: { type: Object as PropType<AdminUser>, default: void 0 },
    options: { type: Object as PropType<UserOptions>, required: true },
    departmentId: { type: String, default: void 0 },
    revision: { type: String, default: void 0 },
    currentUserId: { type: String, default: void 0 },
  },
  emits: { close: () => true, saved: (_user: AdminUser) => true },
  setup(props, { emit }) {
    const { t } = useI18n('userManagement')
    const errorText = useUserErrorMessage()
    const { t: translate } = useI18n()
    const { hasPermission } = useAccess()
    const initial: UserInput = {
      username: props.user?.username ?? '',
      name: props.user?.name ?? '',
      email: props.user?.email ?? '',
      phone: props.user?.phone ?? '',
      departmentId:
        props.user?.departmentId ??
        props.departmentId ??
        props.options.departments.find((item) => item.parentId)?.id ??
        props.options.departments[0]?.id ??
        '',
      role:
        props.user?.role ??
        props.options.roles.find(
          (item) => item.value === 'member' && !item.disabled,
        )?.value ??
        props.options.roles.find((item) => !item.disabled)?.value ??
        '',
      status: props.user?.status ?? 'enabled',
      remark: props.user?.remark ?? '',
    }
    const [register, { validate, formConditionRef: model }] =
      useForm<UserInput>(initial)
    const saving = ref(false)
    const error = ref('')
    const duplicate = ref<'username' | 'email'>()
    const { getSigningCallback } = useSigningGetters()
    const discard = shallowRef<(accept: boolean) => void>()
    const firstInput = shallowRef<InputInst>()
    const formElement = shallowRef<HTMLElement>()
    const id = useId()
    const formId = `${id}-form`
    const self = !!props.user && props.user.id === props.currentUserId
    const rules = computed<FormRules>(() => ({
      username: [
        { required: true, message: t('required'), trigger: 'blur' },
        {
          validator: (_, value) => is(userInputSchema.entries.username, value),
          message: t('usernameHint'),
          trigger: 'blur',
        },
      ],
      name: {
        required: true,
        whitespace: true,
        message: t('required'),
        trigger: 'blur',
      },
      email: [
        { required: true, message: t('required'), trigger: 'blur' },
        {
          validator: (_, value) => is(userInputSchema.entries.email, value),
          message: t('emailInvalid'),
          trigger: 'blur',
        },
      ],
      phone: {
        validator: (_, value) => is(userInputSchema.entries.phone, value),
        message: t('phoneInvalid'),
        trigger: 'blur',
      },
      departmentId: {
        required: true,
        message: t('required'),
        trigger: 'change',
      },
      role: { required: true, message: t('required'), trigger: 'change' },
    }))
    const dirty = computed(
      () => JSON.stringify(model.value) !== JSON.stringify(initial),
    )
    const confirmExit = () => {
      if (saving.value || discard.value) return false

      if (!dirty.value) return true

      return new Promise<boolean>((resolve) => {
        discard.value = resolve
      })
    }
    const resolveDiscard = (accept: boolean) => {
      discard.value?.(accept)
      discard.value = void 0
    }
    const close = async () => {
      if (await confirmExit()) emit('close')
    }
    const canLeave = () => !getSigningCallback.value.id || confirmExit()

    const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault()

    watch(
      () => dirty.value || saving.value,
      (protect, _, onCleanup) => {
        if (!protect) return

        window.addEventListener('beforeunload', preventUnload)
        onCleanup(() =>
          window.removeEventListener('beforeunload', preventUnload),
        )
      },
      { flush: 'sync' },
    )
    onBeforeRouteLeave(canLeave)
    onBeforeRouteUpdate(canLeave)
    onScopeDispose(() => resolveDiscard(false))

    const focusField = (field: string) => {
      const control = ['username', 'name', 'email', 'phone'].includes(field)
        ? formElement.value?.querySelector<HTMLElement>(
            `input[name="${field}"]`,
          )
        : formElement.value?.querySelector<HTMLElement>(
            '.n-base-selection [tabindex="0"], .n-base-selection input',
          )

      if (control) control.focus()
      else firstInput.value?.focus()
    }
    const submit = async (event: Event) => {
      event.preventDefault()

      if (saving.value || discard.value) return

      let invalidField: string | undefined

      saving.value = true
      duplicate.value = void 0
      error.value = ''

      try {
        await validate()

        const user = props.user
          ? await updateUser(props.user.id, model.value, props.revision)
          : await createUser(model.value)

        emit('saved', user)
      } catch (reason) {
        if (Array.isArray(reason)) {
          invalidField = reason
            .flat()
            .find((item) => item && typeof item.field === 'string')?.field
        } else if (
          reason instanceof AdminApiError &&
          (reason.key === 'duplicateUsername' ||
            reason.key === 'duplicateEmail')
        ) {
          duplicate.value =
            reason.key === 'duplicateUsername' ? 'username' : 'email'
          invalidField = duplicate.value
        } else error.value = errorText(reason)
      } finally {
        saving.value = false

        if (invalidField) {
          await nextTick()
          focusField(invalidField)
        }
      }
    }

    return () => (
      <NModal
        show
        preset="card"
        class="user-management__modal"
        contentScrollable
        footer={() => (
          <>
            {error.value && (
              <NAlert
                type="error"
                class="user-management__feedback"
                {...{ role: 'alert' }}
              >
                {error.value}
              </NAlert>
            )}
            <NFlex justify="end">
              <NButton disabled={saving.value} onClick={close}>
                {t('cancel')}
              </NButton>
              <NButton
                type="primary"
                attrType="submit"
                {...{ form: formId }}
                loading={saving.value}
              >
                {t(props.user ? 'save' : 'createUser')}
              </NButton>
            </NFlex>
          </>
        )}
        title={t(props.user ? 'editUser' : 'createUser')}
        aria-label={t(props.user ? 'editUser' : 'createUser')}
        maskClosable={false}
        closable={!saving.value}
        closeOnEsc={!saving.value}
        onUpdateShow={(show) => {
          if (!show) close()
        }}
        onAfterEnter={() => firstInput.value?.focus()}
      >
        <div ref={formElement}>
          <RForm
            model={model.value}
            rules={rules.value}
            disabled={saving.value}
            labelPlacement="top"
            onRegister={register}
            onSubmit={submit}
            {...{
              id: formId,
              novalidate: true,
              onKeydown: (event: KeyboardEvent) => {
                if (event.isComposing && event.key === 'Enter')
                  event.preventDefault()
              },
            }}
          >
            <div class="user-management__form-grid">
              <NFormItem
                label={t('username')}
                labelProps={{ for: `${id}-username` }}
                path="username"
                validationStatus={
                  duplicate.value === 'username' ? 'error' : void 0
                }
                feedback={
                  duplicate.value === 'username'
                    ? t('errors.duplicateUsername')
                    : void 0
                }
              >
                <NInput
                  ref={firstInput}
                  value={model.value.username}
                  onUpdateValue={(value) => {
                    model.value.username = value

                    if (duplicate.value === 'username') duplicate.value = void 0
                  }}
                  maxlength={32}
                  inputProps={{
                    id: `${id}-username`,
                    name: 'username',
                    required: true,
                    autocapitalize: 'off',
                    spellcheck: false,
                  }}
                  placeholder={t('usernameHint')}
                />
              </NFormItem>
              <NFormItem
                label={t('name')}
                labelProps={{ for: `${id}-name` }}
                path="name"
              >
                <NInput
                  v-model:value={model.value.name}
                  maxlength={60}
                  inputProps={{
                    id: `${id}-name`,
                    name: 'name',
                    required: true,
                  }}
                  placeholder={t('nameHint')}
                />
              </NFormItem>
              <NFormItem
                label={t('email')}
                labelProps={{ for: `${id}-email` }}
                path="email"
                validationStatus={
                  duplicate.value === 'email' ? 'error' : void 0
                }
                feedback={
                  duplicate.value === 'email'
                    ? t('errors.duplicateEmail')
                    : void 0
                }
              >
                <NInput
                  value={model.value.email}
                  onUpdateValue={(value) => {
                    model.value.email = value

                    if (duplicate.value === 'email') duplicate.value = void 0
                  }}
                  maxlength={120}
                  inputProps={{
                    id: `${id}-email`,
                    name: 'email',
                    type: 'email',
                    required: true,
                    autocapitalize: 'off',
                    spellcheck: false,
                  }}
                  placeholder="user@example.com"
                />
              </NFormItem>
              <NFormItem
                label={t('phone')}
                labelProps={{ for: `${id}-phone` }}
                path="phone"
              >
                <NInput
                  v-model:value={model.value.phone}
                  maxlength={24}
                  inputProps={{ id: `${id}-phone`, name: 'phone', type: 'tel' }}
                  placeholder={t('optional')}
                />
              </NFormItem>
              <NFormItem
                label={t('department')}
                labelProps={{ id: `${id}-department` }}
                path="departmentId"
              >
                <NSelect
                  v-model:value={model.value.departmentId}
                  aria-labelledby={`${id}-department`}
                  options={props.options.departments.map((item) => ({
                    value: item.id,
                    label: item.labelKey ? translate(item.labelKey) : item.name,
                  }))}
                  filterable
                />
              </NFormItem>
              <NFormItem
                label={t('role')}
                labelProps={{ id: `${id}-role` }}
                path="role"
              >
                <NSelect
                  v-model:value={model.value.role}
                  aria-labelledby={`${id}-role`}
                  disabled={self || saving.value}
                  options={props.options.roles.map((item) => ({
                    ...item,
                    label: item.labelKey
                      ? translate(item.labelKey)
                      : item.label,
                  }))}
                />
              </NFormItem>
              <NFormItem
                label={t('status')}
                labelProps={{ id: `${id}-status` }}
              >
                <NRadioGroup
                  v-model:value={model.value.status}
                  aria-labelledby={`${id}-status`}
                  disabled={
                    saving.value ||
                    self ||
                    (!!props.user && !hasPermission('users:status'))
                  }
                  name={`${id}-status`}
                >
                  <NFlex>
                    <NRadio value="enabled">{t('enabled')}</NRadio>
                    <NRadio value="disabled">{t('disabled')}</NRadio>
                  </NFlex>
                </NRadioGroup>
              </NFormItem>
              <NFormItem
                class="user-management__form-wide"
                label={t('remark')}
                labelProps={{ for: `${id}-remark` }}
              >
                <NInput
                  v-model:value={model.value.remark}
                  type="textarea"
                  maxlength={300}
                  showCount
                  inputProps={{ id: `${id}-remark`, name: 'remark' }}
                  placeholder={t('optional')}
                />
              </NFormItem>
            </div>
          </RForm>
        </div>
        {discard.value && (
          <NModal
            show
            preset="dialog"
            type="warning"
            title={t('unsaved')}
            aria-label={t('unsaved')}
            positiveText={t('discard')}
            positiveButtonProps={{ type: 'error' }}
            negativeText={t('keepEditing')}
            closable={false}
            maskClosable={false}
            onPositiveClick={() => resolveDiscard(true)}
            onUpdateShow={() => resolveDiscard(false)}
          />
        )}
      </NModal>
    )
  },
})
