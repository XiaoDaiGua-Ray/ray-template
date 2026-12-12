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
import type {
  AdminUser,
  UserList,
  UserOptions,
  UserStatus,
} from '@/api/admin/contracts'
import AccountPasswordForm from '@/app-components/app/AccountPasswordForm'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import { useAccess, useI18n } from '@/hooks'
import {
  useSettingGetters,
  useSigningActions,
  useSigningGetters,
} from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { RTablePro, useTablePro } from '@ray-template/ui/table-pro'
import type {
  TableProSearchFieldConfig,
  TableProSearchOptions,
  TableProSearchValues,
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
import SavedFilters from './SavedFilters'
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
    const [register, table] = useTablePro()
    const pageElement = shallowRef<HTMLElement>()
    const { width } = useElementSize(pageElement)
    const stacked = computed(() => width.value > 0 && width.value <= 850)
    const compact = computed(() => width.value > 0 && width.value < 600)
    const options = shallowRef<UserOptions>()
    const optionError = ref(false)
    const optionLoading = ref(false)
    const departmentId = ref('')
    const queryParams = computed(() => ({ departmentId: departmentId.value }))
    const requestUsers: typeof getUsers = async (params, signal) => {
      // 同时切换组织和表单时，等外部 params 同步，让表格先取消旧组织的请求。
      if (params.departmentId !== departmentId.value) {
        await nextTick()
        signal?.throwIfAborted()
      }

      return getUsers(params, signal)
    }
    const pagination = { pageSizes: [10, 20, 50] }
    const searchFields = computed<TableProSearchFieldConfig[]>(() => [
      {
        type: 'text',
        key: 'name',
        label: t('name'),
        placeholder: t('nameHint'),
        fieldProps: { maxlength: 60 },
      },
      {
        type: 'text',
        key: 'username',
        label: t('username'),
        fieldProps: { maxlength: 32 },
      },
      {
        type: 'select',
        key: 'status',
        label: t('status'),
        options: [
          { value: 'enabled', label: t('enabled') },
          { value: 'disabled', label: t('disabled') },
        ],
      },
      {
        type: 'select',
        key: 'role',
        label: t('role'),
        // 角色禁用仅限制分配，查询时仍需能选到只读角色。
        options: options.value?.roles.map(({ value, label, labelKey }) => ({
          value,
          label: labelKey ? translate(labelKey) : label,
        })),
      },
      {
        type: 'text',
        key: 'email',
        label: t('email'),
        fieldProps: { maxlength: 120, inputProps: { inputmode: 'email' } },
      },
    ])
    const search = computed<TableProSearchOptions>(() => ({
      fields: searchFields.value,
      defaultCollapsed: true,
    }))
    const checked = ref<(string | number)[]>([])
    const editorOpen = ref(false)
    const editing = shallowRef<AdminUser>()
    const editingRevision = ref<string>()
    const details = shallowRef<AdminUser>()
    const credential = shallowRef<{ user: AdminUser; created: boolean }>()
    const savingCredential = ref(false)
    const loadingUser = shallowRef<{ id: string; edit: boolean }>()
    const busy = ref(false)
    const actionsDisabled = computed(() => busy.value || !!loadingUser.value)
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
    const applied = computed(() =>
      table.isReady.value ? table.getSearchValues('applied') : {},
    )
    const currentFilters = computed(() => ({
      ...applied.value,
      ...(departmentId.value && { departmentId: departmentId.value }),
    }))
    const listTitle = computed(() => {
      const department = departmentLabel(departmentId.value)
      const count = Object.keys(applied.value).length

      return count ? t('filtered', { department, count }) : department
    })
    const roleLabel = (value: string) => {
      const role = options.value?.roles.find((item) => item.value === value)

      return role?.labelKey ? translate(role.labelKey) : (role?.label ?? value)
    }
    const describeFilters = (filters: TableProSearchValues) =>
      ['departmentId', ...searchFields.value.map(({ key }) => key)]
        .filter((key) => filters[key])
        .map((key) => {
          const value = filters[key]

          if (key === 'departmentId') return departmentLabel(String(value))

          if (key === 'role') return roleLabel(String(value))

          if (key === 'status') return t(String(value))

          return t('filterValue', { field: t(key), value })
        })
        .join(' · ')
    const applyFilters = (filters: TableProSearchValues) => {
      if (!table.isReady.value) return

      departmentId.value = String(filters.departmentId ?? '')
      checked.value = []
      // setSearchValues 是部分更新；缺省字段也要清空，避免带入旧草稿。
      table.setSearchValues(
        Object.fromEntries(
          searchFields.value.map(({ key }) => [key, filters[key] ?? null]),
        ),
      )
      void table.submitSearch()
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
      const target = credential.value

      if (!target || savingCredential.value) return

      savingCredential.value = true

      try {
        await setUserCredential(target.user.id, password)

        if (abort.signal.aborted || target !== credential.value) return

        credential.value = void 0
        window.$message.success(translate('account.credentialSaved'))

        if (table.isReady.value) {
          await table.reload()

          if (table.queryState.value?.failed)
            window.$message.warning(t('refreshFailed'))
        }
      } finally {
        savingCredential.value = false
      }
    }
    const reload = async (reset = false) => {
      checked.value = []

      if (!table.isReady.value) return

      if (reset) {
        departmentId.value = ''
        await table.resetSearch()
      } else await table.reload()

      if (table.queryState.value?.failed)
        window.$message.warning(t('refreshFailed'))
    }
    const mutate = async (action: () => Promise<unknown>, reset = false) => {
      if (actionsDisabled.value) return false

      busy.value = true

      try {
        await action()

        if (abort.signal.aborted) return true

        window.$message.success(t('updated'))

        await reload(reset)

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
        maskClosable: false,
        positiveButtonProps: { type: 'error' },
        content: name
          ? t('deleteOne', { name })
          : t('deleteMany', { count: ids.length }),
        positiveText: t('delete'),
        negativeText: t('cancel'),
        onPositiveClick: () => mutate(() => deleteUsers(ids)),
      })
    const changeStatus = (ids: string[], status: UserStatus, name?: string) =>
      window.$dialog.warning({
        title: t(status === 'enabled' ? 'confirmEnable' : 'confirmDisable'),
        content: name
          ? t(status === 'enabled' ? 'enableNamed' : 'disableNamed', { name })
          : t('changeMany', { count: ids.length }),
        maskClosable: false,
        positiveText: t(status === 'enabled' ? 'enable' : 'disable'),
        negativeText: t('cancel'),
        onPositiveClick: () => mutate(() => updateUserStatus(ids, status)),
      })
    const openUser = async (id: string, edit = false) => {
      if (actionsDisabled.value) return

      loadingUser.value = { id, edit }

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
        if (!abort.signal.aborted) window.$message.error(errorText(error))
      } finally {
        loadingUser.value = void 0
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
      const canEdit = editable(row)
      const actions = [
        {
          key: 'edit',
          visible: compact.value && canEdit,
          label: t('edit'),
          run: () => void openUser(row.id, true),
        },
        {
          key: 'status',
          visible:
            hasPermission('users:status') &&
            row.id !== getSigningCallback.value.id &&
            roleEditable(row),
          label: t(enabled ? 'disable' : 'enable'),
          run: () =>
            changeStatus([row.id], enabled ? 'disabled' : 'enabled', row.name),
        },
        {
          key: 'credential',
          visible: canSetCredential(row),
          label: translate('account.setPassword'),
          run: () => {
            credential.value = { user: row, created: false }
          },
        },
        {
          key: 'delete',
          visible: removable(row),
          label: t('delete'),
          run: () => confirmDelete([row.id], row.name),
        },
      ].filter((action) => action.visible)
      const loading = loadingUser.value
      const current = loading?.id === row.id
      // 当前按钮的 loading 会阻止重复操作。保留它的焦点，弹窗关闭时才能回到原行。
      const viewing = current && !loading.edit
      const editingRow = current && loading.edit

      return (
        <NFlex
          class="user-management__row-actions"
          size={compact.value ? 6 : 12}
          wrap={false}
          align="center"
        >
          <NButton
            text
            size="small"
            aria-label={t('viewNamed', { name: row.name })}
            loading={viewing}
            disabled={actionsDisabled.value && !viewing}
            onClick={() => void openUser(row.id)}
          >
            {t('view')}
          </NButton>
          {!compact.value && canEdit && (
            <NButton
              text
              size="small"
              type="primary"
              aria-label={t('editNamed', { name: row.name })}
              loading={editingRow}
              disabled={actionsDisabled.value && !editingRow}
              onClick={() => void openUser(row.id, true)}
            >
              {t('edit')}
            </NButton>
          )}
          {actions.length > 0 && (
            <NDropdown
              trigger="click"
              options={actions.map(({ key, label }) => ({ key, label }))}
              disabled={actionsDisabled.value}
              onSelect={(key) => {
                if (!actionsDisabled.value)
                  actions.find((action) => action.key === key)?.run()
              }}
            >
              <NButton
                text
                size="small"
                aria-label={t('moreNamed', { name: row.name })}
                aria-haspopup="menu"
                loading={compact.value && current && loading.edit}
                disabled={actionsDisabled.value}
              >
                <RIcon name="action/more" size={18} aria-hidden="true" />
              </NButton>
            </NDropdown>
          )}
        </NFlex>
      )
    }
    const columns = computed<DataTableColumns<UserList['items'][number]>>(
      () => {
        const actionColumn: DataTableColumn<AdminUser> = {
          title: t('actions'),
          key: 'actions',
          fixed: stacked.value ? void 0 : 'right',
          width: !compact.value && hasPermission('users:update') ? 146 : 104,
          allowExport: false,
          render: renderActions,
        }
        const result: DataTableColumns<UserList['items'][number]> = [
          {
            type: 'selection',
            width: 44,
            disabled: (row) =>
              row.id === getSigningCallback.value.id || !roleEditable(row),
          },
          {
            title: t('name'),
            key: 'name',
            minWidth: 128,
            render: (row) => (
              <div class="user-management__identity">
                <strong>{row.name}</strong>
                <span>{row.username}</span>
                {row.credentialPending && canSetCredential(row) && (
                  <NButton
                    text
                    class="user-management__pending"
                    aria-label={translate('account.setPasswordFor', {
                      name: row.name,
                    })}
                    disabled={actionsDisabled.value}
                    onClick={() => {
                      credential.value = { user: row, created: false }
                    }}
                  >
                    <RIcon name="action/lock" size={14} aria-hidden="true" />
                    {t('pending')}
                  </NButton>
                )}
                {compact.value && (
                  <NFlex size={6} align="center">
                    {renderStatus(row)}
                    <span>{roleLabel(row.role)}</span>
                  </NFlex>
                )}
              </div>
            ),
          },
          ...(compact.value ? [actionColumn] : []),
          {
            title: t('department'),
            key: 'departmentId',
            width: 110,
            ellipsis: { tooltip: true },
            render: (row) => departmentLabel(row.departmentId),
          },
          {
            title: t('role'),
            key: 'role',
            width: 106,
            ellipsis: { tooltip: true },
            render: (row) => roleLabel(row.role),
          },
          {
            title: t('status'),
            key: 'status',
            width: 86,
            render: renderStatus,
          },
          {
            title: t('email'),
            key: 'email',
            width: 180,
            ellipsis: { tooltip: true },
          },
          ...(compact.value ? [] : [actionColumn]),
        ]

        return hasPermission(['users:delete', 'users:status'], 'any')
          ? result
          : result.filter((column) => column.type !== 'selection')
      },
    )
    // 窄屏首屏只展示选择、身份和操作。其他列保留在横向滚动区，仍可导出和配置。
    const scrollX = computed(() => {
      if (!compact.value) return 800

      const extra = columns.value.reduce(
        (size, column) =>
          'key' in column && column.key !== 'actions' && column.key !== 'name'
            ? size + Number(column.width)
            : size,
        0,
      )

      return `calc(max(280px, 100cqi) + ${extra}px)`
    })
    const closeEditor = () => {
      editorOpen.value = false
      editing.value = void 0
      editingRevision.value = void 0
    }
    const saved = async (user: AdminUser) => {
      const created = !editing.value

      closeEditor()

      if (!created) window.$message.success(t('saved'))
      else if (user.status === 'disabled')
        window.$message.success(translate('account.createdDisabled'))
      else if (canSetCredential(user)) {
        // 先释放编辑器的焦点锁，避免两个弹窗同时接管键盘。
        await nextTick()

        if (abort.signal.aborted) return

        credential.value = { user, created: true }
      } else window.$message.success(translate('account.createdNoCredential'))

      if (user.id === getSigningCallback.value.id) {
        try {
          await restoreSession()
        } catch {
          if (!abort.signal.aborted)
            window.$message.warning(t('sessionRefreshFailed'))
        }
      }

      await reload()
    }
    const reset = () =>
      window.$dialog.warning({
        title: t('reset'),
        content: t('resetConfirm'),
        positiveText: t('reset'),
        negativeText: t('cancel'),
        maskClosable: false,
        onPositiveClick: () => mutate(resetDemoUsers, true),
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
          eyebrow={translate('menu.SystemManagement')}
          title={t('title')}
          description={apiMockEnabled ? t('descriptionMockCompact') : ''}
        >
          {hasPermission('users:create') && (
            <NButton
              type="primary"
              disabled={!options.value || actionsDisabled.value}
              onClick={() => {
                editing.value = void 0
                editorOpen.value = true
              }}
            >
              <RIcon name="action/add" /> {t('createUser')}
            </NButton>
          )}
          <NDropdown
            trigger="click"
            options={[
              ...(canReset.value
                ? [
                    {
                      key: 'reset',
                      label: t('reset'),
                      disabled: !options.value || actionsDisabled.value,
                    },
                  ]
                : []),
              { key: 'contract', label: t('apiContract') },
            ]}
            onSelect={(key) => {
              if (key === 'contract')
                window.open(contractUrl, '_blank', 'noopener,noreferrer')
              else if (
                key === 'reset' &&
                canReset.value &&
                !actionsDisabled.value
              )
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
                            disabled={actionsDisabled.value}
                            onClick={() =>
                              changeStatus(checked.value.map(String), 'enabled')
                            }
                          >
                            {t('batchEnable')}
                          </NButton>
                          <NButton
                            size="small"
                            disabled={actionsDisabled.value}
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
                          disabled={actionsDisabled.value}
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
                    onRegister={register}
                    title={listTitle.value}
                    request={requestUsers}
                    params={queryParams.value}
                    columns={columns.value}
                    v-model:checkedRowKeys={checked.value}
                    columnStateKey="system:users"
                    size="small"
                    scrollX={scrollX.value}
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
                  >
                    {{
                      toolbar: () => (
                        <SavedFilters
                          options={options.value!}
                          current={currentFilters.value}
                          describe={describeFilters}
                          disabled={
                            !table.isReady.value || actionsDisabled.value
                          }
                          onApply={applyFilters}
                        />
                      ),
                      notice: () =>
                        Object.keys(currentFilters.value).length > 0 && (
                          <div class="user-management__filter-summary">
                            <span>{describeFilters(currentFilters.value)}</span>
                            <NButton
                              text
                              disabled={actionsDisabled.value}
                              onClick={() => applyFilters({})}
                            >
                              {t('clearFilters')}
                            </NButton>
                          </div>
                        ),
                    }}
                  </RTablePro>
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
          show={!!credential.value}
          onUpdateShow={(show) => {
            if (!show && !savingCredential.value) credential.value = void 0
          }}
          preset="card"
          class="user-management__modal user-management__modal--details"
          title={translate('account.setPasswordFor', {
            name: credential.value?.user.name ?? '',
          })}
          aria-label={translate('account.setPasswordFor', {
            name: credential.value?.user.name ?? '',
          })}
          maskClosable={false}
          closable={!savingCredential.value}
          closeOnEsc={!savingCredential.value}
        >
          {credential.value && (
            <NFlex vertical>
              {credential.value.created && (
                <NAlert type="success" {...{ role: 'status' }}>
                  {translate('account.userCreated')}
                </NAlert>
              )}
              <p>
                {t('username')} ·{' '}
                <strong>{credential.value.user.username}</strong>
              </p>
              <p>
                {translate(
                  apiMockEnabled
                    ? 'account.demoPasswordNotice'
                    : 'account.credentialNotice',
                )}
              </p>
              <AccountPasswordForm
                key={credential.value.user.id}
                username={credential.value.user.username}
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
          closeFocusable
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
