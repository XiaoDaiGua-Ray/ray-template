import './index.scss'
import {
  deleteUsers,
  getUser,
  getUserOptions,
  getUsers,
  resetDemoUsers,
  setUserCredential,
  updateUserStatus,
} from '@/api/admin'
import { apiMockEnabled } from '@/api/admin/client'
import type { AdminUser, UserOptions, UserStatus } from '@/api/admin/contracts'
import AccountPasswordForm from '@/app-components/app/AccountPasswordForm'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import { useAccess, useI18n } from '@/hooks'
import {
  useSettingGetters,
  useSigningActions,
  useSigningGetters,
} from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { RTablePro } from '@ray-template/ui/table-pro'
import type {
  TableProInst,
  TableProSearchFieldConfig,
} from '@ray-template/ui/table-pro'
import { useElementSize } from '@vueuse/core'
import {
  NAlert,
  NButton,
  NCard,
  NDescriptions,
  NDescriptionsItem,
  NDropdown,
  NFlex,
  NModal,
  NResult,
  NScrollbar,
  NSpin,
  NTag,
  NTree,
} from 'naive-ui'
import type { DataTableColumn, DataTableColumns, TreeOption } from 'naive-ui'
import { useUserErrorMessage } from './error-message'
import UserEditor from './UserEditor'

const contractUrl = `${import.meta.env.BASE_URL}contracts/admin-api.json`

export default defineComponent({
  name: 'UserManagement',
  setup() {
    const { t } = useI18n('userManagement')
    const { t: translate } = useI18n()
    const { hasPermission } = useAccess()
    const { getSigningCallback } = useSigningGetters()
    const { restoreSession } = useSigningActions()
    const { getLocaleLanguage } = useSettingGetters()
    const table = shallowRef<TableProInst>()
    const pageElement = shallowRef<HTMLElement>()
    const { width } = useElementSize(pageElement)
    const stacked = computed(() => width.value > 0 && width.value <= 850)
    const compact = computed(() => width.value > 0 && width.value < 600)
    const options = shallowRef<UserOptions>()
    const optionError = ref(false)
    const optionLoading = ref(false)
    const departmentId = ref('')
    const queryParams = computed(() => ({ departmentId: departmentId.value }))
    const pagination = { pageSizes: [10, 20, 50] }
    const searchFields = computed<TableProSearchFieldConfig[]>(() => [
      {
        type: 'text',
        key: 'name',
        label: t('name'),
        placeholder: t('nameHint'),
      },
      { type: 'text', key: 'username', label: t('username') },
      {
        type: 'select',
        key: 'status',
        label: t('status'),
        options: [
          { value: 'enabled', label: t('enabled') },
          { value: 'disabled', label: t('disabled') },
        ],
      },
    ])
    const search = computed(() => ({
      fields: searchFields.value,
      defaultCollapsed: stacked.value,
    }))
    const checked = ref<(string | number)[]>([])
    const editorOpen = ref(false)
    const editing = shallowRef<AdminUser>()
    const editingRevision = ref<string>()
    const details = shallowRef<AdminUser>()
    const credentialTarget = shallowRef<AdminUser>()
    const loadingUser = ref('')
    const busy = ref(false)
    const abort = new AbortController()

    onScopeDispose(() => abort.abort())
    const errorText = useUserErrorMessage()
    const loadOptions = async () => {
      optionLoading.value = true
      optionError.value = false

      try {
        options.value = await getUserOptions(abort.signal)
      } catch {
        if (!abort.signal.aborted) optionError.value = true
      } finally {
        optionLoading.value = false
      }
    }

    void loadOptions()

    const organization = computed(() => {
      const departments = options.value?.departments ?? []
      const byId = new Map(
        departments.map(({ id, name, labelKey }) => [
          id,
          {
            key: id,
            label: labelKey ? translate(labelKey) : name,
            children: [] as TreeOption[],
          },
        ]),
      )
      const root = {
        key: '',
        label: t('allUsers'),
        children: [] as TreeOption[],
      }
      const expandedKeys = ['']

      for (const { id, parentId } of departments) {
        // 接口契约保证父节点存在；先建索引以支持子节点排在父节点之前。
        const parent = parentId === null ? root : byId.get(parentId)!

        if (parentId !== null && !parent.children.length)
          expandedKeys.push(parentId)

        parent.children.push(byId.get(id)!)
      }

      return { byId, tree: [root], expandedKeys }
    })
    const departmentLabel = (id: string) =>
      organization.value.byId.get(id)?.label ?? (id || t('allUsers'))
    const roleLabel = (value: string) => {
      const role = options.value?.roles.find((item) => item.value === value)

      return role?.labelKey ? translate(role.labelKey) : (role?.label ?? value)
    }
    const renderOrganizationTree = () => (
      <NTree
        data={organization.value.tree}
        blockLine
        indent={12}
        defaultExpandedKeys={organization.value.expandedKeys}
        selectedKeys={[departmentId.value]}
        onUpdateSelectedKeys={(keys) => {
          departmentId.value = String(keys[0] ?? '')
          checked.value = []
        }}
      />
    )
    const roleEditable = (user: AdminUser) =>
      !!options.value?.roles.some(
        (role) => role.value === user.role && !role.disabled,
      )
    const editable = (user: AdminUser) =>
      hasPermission('users:update') && roleEditable(user)
    const removable = (user: AdminUser) =>
      hasPermission('users:delete') &&
      roleEditable(user) &&
      user.id !== getSigningCallback.value.id
    const canSetCredential = (user: AdminUser) =>
      hasPermission('users:credentials') &&
      roleEditable(user) &&
      user.id !== getSigningCallback.value.id
    const saveCredential = async (password: string) => {
      const target = credentialTarget.value

      if (!target) return

      await setUserCredential(target.id, password)
      credentialTarget.value = void 0
      window.$message.success(translate('account.credentialSaved'))
    }
    const reload = async () => {
      checked.value = []
      await table.value?.reload(true)
    }
    const mutate = async (action: () => Promise<unknown>) => {
      if (busy.value) return false

      busy.value = true

      try {
        await action()
        await reload()
        window.$message.success(t('updated'))

        return true
      } catch (error) {
        window.$message.error(errorText(error))

        return false
      } finally {
        busy.value = false
      }
    }
    const confirmDelete = (ids: string[], name?: string) =>
      window.$dialog.warning({
        title: t('confirmDelete'),
        content: name
          ? t('deleteOne', { name })
          : t('deleteMany', { count: ids.length }),
        positiveText: t('delete'),
        negativeText: t('cancel'),
        onPositiveClick: () => mutate(() => deleteUsers(ids)),
      })
    const changeStatus = (ids: string[], status: UserStatus) =>
      window.$dialog.warning({
        title: t(status === 'enabled' ? 'confirmEnable' : 'confirmDisable'),
        content: t('changeMany', { count: ids.length }),
        positiveText: t(status === 'enabled' ? 'enable' : 'disable'),
        negativeText: t('cancel'),
        onPositiveClick: () => mutate(() => updateUserStatus(ids, status)),
      })
    const openUser = async (id: string, edit = false) => {
      if (loadingUser.value) return

      loadingUser.value = id

      try {
        const user = await getUser(id, abort.signal, (revision) => {
          if (edit) editingRevision.value = revision
        })

        if (abort.signal.aborted) return

        if (edit) {
          editing.value = user
          editorOpen.value = true
        } else details.value = user
      } catch (error) {
        window.$message.error(errorText(error))
      } finally {
        loadingUser.value = ''
      }
    }
    const renderStatus = (row: AdminUser) => (
      <NTag
        size="small"
        bordered={false}
        type={row.status === 'enabled' ? 'success' : 'default'}
      >
        {t(row.status)}
      </NTag>
    )
    const renderActions = (row: AdminUser) => {
      const enabled = row.status === 'enabled'
      const actions = [
        {
          key: 'edit',
          visible: editable(row),
          label: t('edit'),
          name: t('editNamed', { name: row.name }),
          disabled: !!loadingUser.value || busy.value,
          run: () => void openUser(row.id, true),
        },
        {
          key: 'status',
          visible:
            hasPermission('users:status') &&
            row.id !== getSigningCallback.value.id &&
            roleEditable(row),
          label: t(enabled ? 'disable' : 'enable'),
          name: t(enabled ? 'disableNamed' : 'enableNamed', { name: row.name }),
          disabled: busy.value,
          run: () => changeStatus([row.id], enabled ? 'disabled' : 'enabled'),
        },
        {
          key: 'credential',
          visible: canSetCredential(row),
          label: translate('account.setPassword'),
          name: translate('account.setPasswordFor', { name: row.name }),
          run: () => {
            credentialTarget.value = row
          },
        },
        {
          key: 'delete',
          visible: removable(row),
          label: t('delete'),
          name: t('deleteNamed', { name: row.name }),
          disabled: busy.value,
          run: () => confirmDelete([row.id], row.name),
        },
      ].filter((action) => action.visible)

      return (
        <NFlex
          class="user-management__row-actions"
          size={compact.value ? 5 : 'small'}
          wrap={false}
          align="center"
        >
          <NButton
            text
            size="small"
            aria-label={t('viewNamed', { name: row.name })}
            loading={loadingUser.value === row.id}
            onClick={() => void openUser(row.id)}
          >
            {t('view')}
          </NButton>
          {compact.value
            ? actions.length > 0 && (
                <NDropdown
                  trigger="click"
                  options={actions.map(({ key, label, disabled }) => ({
                    key,
                    label,
                    disabled,
                  }))}
                  onSelect={(key) =>
                    actions.find((action) => action.key === key)?.run()
                  }
                >
                  <NButton
                    text
                    size="small"
                    aria-label={t('moreNamed', { name: row.name })}
                    aria-haspopup="menu"
                  >
                    <RIcon name="action/more" size={16} aria-hidden="true" />
                  </NButton>
                </NDropdown>
              )
            : actions.map((action) => (
                <NButton
                  key={action.key}
                  text
                  type={
                    action.key === 'delete'
                      ? 'error'
                      : action.key === 'edit'
                        ? 'primary'
                        : 'default'
                  }
                  size="small"
                  aria-label={action.name}
                  disabled={action.disabled}
                  onClick={action.run}
                >
                  {action.label}
                </NButton>
              ))}
        </NFlex>
      )
    }
    const columns = computed<DataTableColumns<AdminUser>>(() => {
      const actionColumn: DataTableColumn<AdminUser> = {
        title: t('actions'),
        key: 'actions',
        fixed: stacked.value ? void 0 : 'right',
        width: compact.value
          ? 100
          : hasPermission('users:credentials')
            ? 300
            : 240,
        allowExport: false,
        render: renderActions,
      }
      const result: DataTableColumns<AdminUser> = [
        {
          type: 'selection',
          width: 44,
          disabled: (row) =>
            row.id === getSigningCallback.value.id || !roleEditable(row),
        },
        {
          title: t('name'),
          key: 'name',
          width: compact.value ? 116 : void 0,
          minWidth: compact.value ? 116 : 155,
          render: (row) => (
            <div class="user-management__identity">
              <strong>{row.name}</strong>
              <span>{row.username}</span>
              {compact.value && renderStatus(row)}
            </div>
          ),
        },
        ...(compact.value ? [actionColumn] : []),
        {
          title: t('email'),
          key: 'email',
          minWidth: 210,
          ellipsis: { tooltip: true },
        },
        {
          title: t('department'),
          key: 'departmentId',
          width: 130,
          render: (row) => departmentLabel(row.departmentId),
        },
        {
          title: t('role'),
          key: 'role',
          width: 110,
          render: (row) => roleLabel(row.role),
        },
        {
          title: t('status'),
          key: 'status',
          width: 90,
          render: renderStatus,
        },
        ...(compact.value ? [] : [actionColumn]),
      ]

      return hasPermission(['users:delete', 'users:status'], 'any')
        ? result
        : result.filter((column) => column.type !== 'selection')
    })
    const closeEditor = () => {
      editorOpen.value = false
      editing.value = void 0
    }
    const saved = async (user: AdminUser) => {
      const created = !editing.value

      closeEditor()
      window.$message.success(
        created ? translate('account.userCreated') : t('saved'),
      )

      if (user.id === getSigningCallback.value.id) await restoreSession()

      await reload()
    }
    const reset = () =>
      window.$dialog.warning({
        title: t('reset'),
        content: t('resetConfirm'),
        positiveText: t('reset'),
        negativeText: t('cancel'),
        onPositiveClick: () =>
          mutate(async () => {
            await resetDemoUsers()
            departmentId.value = ''
            await table.value?.resetSearch()
          }),
      })

    const canReset = computed(
      () => apiMockEnabled && hasPermission('users:reset'),
    )

    return () => (
      <section
        ref={pageElement}
        class={[
          'user-management',
          {
            'user-management--stacked': stacked.value,
            'user-management--compact': compact.value,
          },
        ]}
      >
        <AppPageHeader
          eyebrow="WORKSPACE / USERS"
          title={t('title')}
          description={t(
            apiMockEnabled
              ? compact.value
                ? 'descriptionMockCompact'
                : 'descriptionMock'
              : 'descriptionServer',
          )}
        >
          {hasPermission('users:create') && (
            <NButton
              type="primary"
              onClick={() => {
                editing.value = void 0
                editorOpen.value = true
              }}
            >
              <RIcon name="action/add" /> {t('createUser')}
            </NButton>
          )}
          {compact.value ? (
            <NDropdown
              trigger="click"
              options={[
                ...(canReset.value
                  ? [{ key: 'reset', label: t('reset'), disabled: busy.value }]
                  : []),
                { key: 'contract', label: t('apiContract') },
              ]}
              onSelect={(key) => {
                if (key === 'contract')
                  window.open(contractUrl, '_blank', 'noopener,noreferrer')
                else if (key === 'reset' && canReset.value && !busy.value)
                  reset()
              }}
            >
              <NButton
                secondary
                aria-label={translate('appComponents.moreActions')}
                aria-haspopup="menu"
              >
                <RIcon name="action/more" aria-hidden="true" />
              </NButton>
            </NDropdown>
          ) : (
            <>
              {canReset.value && (
                <NButton secondary disabled={busy.value} onClick={reset}>
                  {t('reset')}
                </NButton>
              )}
              <NButton
                tag="a"
                {...{
                  href: contractUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                }}
                secondary
              >
                {t('apiContract')}
              </NButton>
            </>
          )}
        </AppPageHeader>
        <NSpin show={optionLoading.value}>
          {optionError.value ? (
            <NResult status="error" title={t('optionsFailed')}>
              <NButton onClick={() => void loadOptions()}>{t('retry')}</NButton>
            </NResult>
          ) : (
            options.value && (
              <div class="user-management__layout">
                <NCard
                  title={stacked.value ? void 0 : t('organization')}
                  class="user-management__organization"
                  size={stacked.value ? 'small' : 'medium'}
                  contentScrollable
                  contentStyle={{ paddingInline: '12px', paddingBlock: '8px' }}
                >
                  {stacked.value ? (
                    <details class="user-management__organization-picker">
                      <summary>
                        {t('organization')}
                        <span>{departmentLabel(departmentId.value)}</span>
                      </summary>
                      {renderOrganizationTree()}
                    </details>
                  ) : (
                    renderOrganizationTree()
                  )}
                </NCard>
                <NScrollbar
                  class="user-management__list-viewport"
                  contentClass="user-management__list"
                >
                  {checked.value.length > 0 && (
                    <div class="user-management__selection" role="status">
                      <span>
                        {t('selected', { count: checked.value.length })}
                      </span>
                      <NButton
                        text
                        onClick={() => {
                          checked.value = []
                        }}
                      >
                        {t('clearSelection')}
                      </NButton>
                      {hasPermission('users:status') && (
                        <>
                          <NButton
                            size="small"
                            disabled={busy.value}
                            onClick={() =>
                              changeStatus(checked.value.map(String), 'enabled')
                            }
                          >
                            {t('batchEnable')}
                          </NButton>
                          <NButton
                            size="small"
                            disabled={busy.value}
                            onClick={() =>
                              changeStatus(
                                checked.value.map(String),
                                'disabled',
                              )
                            }
                          >
                            {t('batchDisable')}
                          </NButton>
                        </>
                      )}
                      {hasPermission('users:delete') && (
                        <NButton
                          size="small"
                          type="error"
                          secondary
                          disabled={busy.value}
                          onClick={() =>
                            confirmDelete(checked.value.map(String))
                          }
                        >
                          {t('batchDelete')}
                        </NButton>
                      )}
                    </div>
                  )}
                  <RTablePro
                    autoHeight={!stacked.value}
                    ref={table}
                    title={departmentLabel(departmentId.value)}
                    request={getUsers}
                    params={queryParams.value}
                    columns={columns.value}
                    v-model:checkedRowKeys={checked.value}
                    columnStateKey="system:users"
                    scrollX={1060}
                    pageSize={10}
                    pagination={pagination}
                    search={search.value}
                    onSearch={() => {
                      checked.value = []
                    }}
                    onUpdatePage={() => {
                      checked.value = []
                    }}
                    onUpdatePageSize={() => {
                      checked.value = []
                    }}
                    downloadCsvTableOptions={{ fileName: 'users' }}
                    getCsvCell={(value, _row, column) =>
                      column.key === 'departmentId'
                        ? departmentLabel(String(value))
                        : column.key === 'role'
                          ? roleLabel(String(value))
                          : column.key === 'status'
                            ? t(String(value))
                            : String(value ?? '')
                    }
                  />
                </NScrollbar>
              </div>
            )
          )}
        </NSpin>
        {editorOpen.value && options.value && (
          <UserEditor
            user={editing.value}
            revision={editingRevision.value}
            options={options.value}
            departmentId={departmentId.value || void 0}
            currentUserId={getSigningCallback.value.id}
            onClose={closeEditor}
            onSaved={(user) => void saved(user)}
          />
        )}
        <NModal
          show={!!credentialTarget.value}
          onUpdateShow={(show) => {
            if (!show) credentialTarget.value = void 0
          }}
          preset="card"
          class="user-management__modal user-management__modal--details"
          title={translate('account.setPasswordFor', {
            name: credentialTarget.value?.name ?? '',
          })}
          aria-label={translate('account.setPassword')}
          maskClosable={false}
        >
          {credentialTarget.value && (
            <NFlex vertical>
              <p>
                {translate(
                  apiMockEnabled
                    ? 'account.demoPasswordNotice'
                    : 'account.credentialNotice',
                )}
              </p>
              <AccountPasswordForm
                username={credentialTarget.value.username}
                save={saveCredential}
              />
            </NFlex>
          )}
        </NModal>
        <NModal
          show={!!details.value}
          onUpdateShow={(show) => {
            if (!show) details.value = void 0
          }}
          preset="card"
          class="user-management__modal user-management__modal--details"
          title={t('details')}
          aria-label={t('details')}
        >
          {details.value && (
            <NDescriptions column={1} labelPlacement="left" bordered>
              {(
                [
                  'username',
                  'name',
                  'email',
                  'phone',
                  'departmentId',
                  'role',
                  'status',
                  'createdAt',
                  'remark',
                ] as const
              ).map((key) => (
                <NDescriptionsItem
                  key={key}
                  label={t(key === 'departmentId' ? 'department' : key)}
                >
                  {key === 'departmentId'
                    ? departmentLabel(details.value!.departmentId)
                    : key === 'role'
                      ? roleLabel(details.value!.role)
                      : key === 'status'
                        ? t(details.value!.status)
                        : key === 'createdAt'
                          ? new Intl.DateTimeFormat(getLocaleLanguage.value, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            }).format(new Date(details.value!.createdAt))
                          : details.value![key] || '—'}
                </NDescriptionsItem>
              ))}
            </NDescriptions>
          )}
        </NModal>
      </section>
    )
  },
})
