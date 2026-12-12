import * as adminApi from '@/api/admin'
import { AdminApiError } from '@/api/admin/client'
import { userOptionsSchema } from '@/api/admin/contracts'
import AccountPasswordForm from '@/app-components/app/AccountPasswordForm'
import { router } from '@/router'
import { piniaSigningStore } from '@/store/modules/signing'
import UserManagement from '@/views/user-management'
import { useUserErrorMessage } from '@/views/user-management/error-message'
import SavedFilters from '@/views/user-management/SavedFilters'
import UserEditor from '@/views/user-management/UserEditor'
import { RTablePro } from '@ray-template/ui/table-pro'
import type { TableProInst } from '@ray-template/ui/table-pro'
import { flushPromises, mount } from '@vue/test-utils'
import { NDataTable, NDropdown, NForm, NModal, NTree } from 'naive-ui'
import type { DialogOptions } from 'naive-ui'
import { safeParse } from 'valibot'
import { onTestFinished } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import setupMiniApp from '../utils/setupMiniApp'

it('indexes unordered departments in linear work and preserves the tree order', async () => {
  const { app } = await setupMiniApp()
  let parentReads = 0
  const departments = Array.from({ length: 1000 }, (_, index) => ({
    id: String(index),
    name: `Team ${index}`,
    get parentId() {
      parentReads++

      return index < 2 ? '999' : null
    },
  }))

  vi.spyOn(adminApi, 'getUserOptions').mockResolvedValue({
    departments,
    roles: [],
  })
  const wrapper = mount(UserManagement, {
    global: {
      plugins: [router],
      stubs: {
        RTablePro: true,
        Tree: true,
        RIcon: { inheritAttrs: false, template: '<span />' },
      },
    },
  })

  try {
    await flushPromises()
    const tree = wrapper.getComponent(NTree)
    const children = tree.props('data')![0].children!

    expect(children).toHaveLength(998)
    expect(children[0].key).toBe('2')
    expect(children.at(-1)?.children?.map(({ label }) => label)).toEqual([
      'Team 0',
      'Team 1',
    ])
    expect(tree.props('defaultExpandedKeys')).toEqual(['', '999'])
    expect(parentReads).toBeLessThanOrEqual(departments.length * 2)
  } finally {
    wrapper.unmount()
    app.unmount()
    vi.restoreAllMocks()
  }
})

it('accepts a deep valid department tree and rejects cycles and missing parents', () => {
  const departments = Array.from({ length: 2000 }, (_, index) => ({
    id: String(index),
    name: String(index),
    parentId: index ? String(index - 1) : null,
  })).reverse()
  const valid = () =>
    safeParse(userOptionsSchema, { departments, roles: [] }).success
  const root = departments.at(-1)!

  expect(valid()).toBe(true)
  root.parentId = '1999'
  expect(valid()).toBe(false)
  root.parentId = 'missing'
  expect(valid()).toBe(false)
})

const mountUsers = async (name = 'admin') => {
  localStorage.clear()
  const { app } = await setupMiniApp()

  await piniaSigningStore().signing({ name, pwd: '123456' })
  const fetchUsers = vi.spyOn(adminApi, 'getUsers')
  const message = window.$message

  window.$message = {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  } as unknown as Window['$message']
  const pageRouter = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/users', component: UserManagement },
      { path: '/other', component: { template: '<div />' } },
    ],
  })

  await pageRouter.push('/users')
  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [pageRouter],
      stubs: {
        Modal: {
          inheritAttrs: false,
          template:
            '<div><slot /><component v-if="footer" :is="footer" /></div>',
          props: ['preset', 'show', 'closeOnEsc', 'footer'],
          emits: ['updateShow', 'positiveClick'],
        },
        RIcon: { inheritAttrs: false, template: '<span />' },
      },
    },
  })

  onTestFinished(async () => {
    if (wrapper.findComponent(RTablePro).exists())
      await vi.waitFor(() => expect(table.queryState?.loading).toBe(false))

    wrapper.unmount()
    app.unmount()
    window.$message = message
    localStorage.clear()
    vi.restoreAllMocks()
  })

  await vi.waitFor(() => expect(wrapper.text()).toContain('Alex Chen'), {
    timeout: 3000,
  })
  const table = wrapper.getComponent(RTablePro).vm as unknown as TableProInst
  const openCreate = async () => {
    await wrapper.get('.r-page-header__actions button').trigger('click')
    await flushPromises()

    return wrapper.getComponent(UserEditor)
  }
  const openFilters = async () => {
    const filters = wrapper.getComponent(SavedFilters)

    await filters.get('button[aria-haspopup="dialog"]').trigger('click')

    return filters
  }

  return { wrapper, table, fetchUsers, openCreate, pageRouter, openFilters }
}

const savedFiltersKey = () =>
  Object.keys(localStorage).find((key) => key.includes('rayUserFilters:v1:'))

it('saves only applied filters on demand and restores the full query in one request', async () => {
  const { wrapper, table, fetchUsers, openFilters } = await mountUsers()

  wrapper.getComponent(NTree).vm.$emit('updateSelectedKeys', ['engineering'])
  await flushPromises()
  await vi.waitFor(() => expect(table.queryState?.loading).toBe(false))
  const criteria = { status: 'enabled', role: 'member', email: 'example.com' }

  table.setSearchValues(criteria)
  await table.submitSearch()
  table.setSearchValues({ name: 'Unsaved', email: 'draft@example.com' })
  const filters = await openFilters()

  expect(filters.text()).toContain('研发中心')
  expect(filters.text()).toContain('example.com')
  expect(filters.text()).not.toContain('draft@example.com')
  expect(filters.text()).toContain('退出登录后仍保留')
  await filters.get('input[name="filterName"]').setValue('  Engineering  ')
  expect(savedFiltersKey()).toBeUndefined()
  await filters.get('form').trigger('submit')
  const key = savedFiltersKey()!
  const query = { ...criteria, departmentId: 'engineering' }

  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([
    { name: 'Engineering', criteria: query },
  ])
  fetchUsers.mockClear()
  await wrapper.get('.user-management__filter-summary button').trigger('click')
  await vi.waitFor(() => expect(table.queryState?.loading).toBe(false))
  expect(fetchUsers).toHaveBeenCalledOnce()
  expect(fetchUsers.mock.lastCall![0]).toEqual({
    departmentId: '',
    page: 1,
    pageSize: 10,
  })
  await table.setPage(2)
  table.setSearchValues({ username: 'old-draft' })
  wrapper
    .getComponent(NDataTable)
    .vm.$emit('update:checkedRowKeys', ['demo-user-13'])
  await openFilters()
  expect(wrapper.find('.user-management__selection').exists()).toBe(true)
  fetchUsers.mockClear()
  await filters
    .get('button[aria-label="应用筛选「Engineering」"]')
    .trigger('click')
  await vi.waitFor(() => expect(table.queryState?.loading).toBe(false))
  expect(fetchUsers).toHaveBeenCalledOnce()
  expect(fetchUsers.mock.lastCall![0]).toEqual({
    ...query,
    page: 1,
    pageSize: 10,
  })
  expect(table.getSearchValues('draft')).toEqual({
    ...criteria,
    name: null,
    username: null,
  })
  expect(wrapper.find('.user-management__selection').exists()).toBe(false)
  expect(wrapper.getComponent(NTree).props('selectedKeys')).toEqual([
    'engineering',
  ])

  await openFilters()
  await filters.get('input[name="filterName"]').setValue('engineering')
  await filters.get('form').trigger('submit')
  expect(filters.text()).toContain('此名称已被使用')
  expect(JSON.parse(localStorage.getItem(key)!)).toHaveLength(1)
  await filters
    .get('button[aria-label="删除筛选「Engineering」"]')
    .trigger('click')
  expect(localStorage.getItem(key)).not.toBeNull()
  filters
    .findAllComponents(NModal)
    .find((modal) => modal.props('preset') === 'dialog')!
    .vm.$emit('positiveClick')
  await flushPromises()
  expect(localStorage.getItem(key)).toBeNull()
  expect(table.getSearchValues('applied')).toEqual(criteria)
  expect(fetchUsers).toHaveBeenCalledOnce()
})

it('isolates saved filters by account and never widens invalid or stale queries', async () => {
  const { table, fetchUsers, openFilters } = await mountUsers()

  table.setSearchValues({ status: 'enabled' })
  await table.submitSearch()
  const filters = await openFilters()

  await filters.get('input[name="filterName"]').setValue('Enabled')
  await filters.get('form').trigger('submit')
  const key = savedFiltersKey()!
  const original = JSON.parse(localStorage.getItem(key)!)

  localStorage.setItem(
    key,
    JSON.stringify([
      ...original,
      { name: 'Invalid', criteria: { name: 'Alex', status: 'other' } },
      { name: 'Unknown', criteria: { name: 'Alex', missing: 'field' } },
      {
        name: 'Gone',
        criteria: { departmentId: 'removed', status: 'enabled' },
      },
      { name: 'Revoked', criteria: { role: 'removed', status: 'enabled' } },
    ]),
  )
  fetchUsers.mockClear()
  await openFilters()
  expect(filters.text()).not.toContain('Invalid')
  expect(filters.text()).not.toContain('Unknown')

  for (const name of ['Gone', 'Revoked']) {
    const apply = filters.get(`button[aria-label="应用筛选「${name}」"]`)

    expect(apply.attributes('disabled')).toBeDefined()
    await apply.trigger('click')
  }

  expect(fetchUsers).not.toHaveBeenCalled()
  expect(filters.text()).toContain('Enabled')
  piniaSigningStore().signingCallback.id = 'other-account'
  await flushPromises()
  expect(filters.getComponent(NModal).props('show')).toBe(false)
  await openFilters()
  expect(filters.text()).not.toContain('Enabled')
})

it('keeps local save conflicts and storage failures visible without claiming success', async () => {
  const { table, openFilters } = await mountUsers()

  table.setSearchValues({ role: 'member' })
  await table.submitSearch()
  const filters = await openFilters()

  await filters.get('input[name="filterName"]').setValue('Members')
  const failure = vi
    .spyOn(window.localStorage, 'setItem')
    .mockImplementationOnce(() => {
      throw new Error('Storage unavailable')
    })

  await filters.get('form').trigger('submit')
  failure.mockRestore()
  expect(filters.text()).toContain('无法读写常用筛选')
  expect(window.$message.success).not.toHaveBeenCalled()
  expect(savedFiltersKey()).toBeUndefined()
  filters.getComponent(NModal).vm.$emit('updateShow', false)
  await openFilters()
  await filters.get('input[name="filterName"]').setValue('Members')
  await filters.get('form').trigger('submit')
  const key = savedFiltersKey()!

  await openFilters()
  localStorage.removeItem(key)
  await filters.get('input[name="filterName"]').setValue('New')
  await filters.get('form').trigger('submit')
  expect(filters.text()).toContain('已在其他页面更新')
  expect(localStorage.getItem(key)).toBeNull()
})

it('keeps the current list and selection context when opening and closing an editor', async () => {
  const { wrapper, fetchUsers, openCreate } = await mountUsers()

  expect(fetchUsers).toHaveBeenCalledTimes(1)
  expect(
    wrapper.getComponent(RTablePro).getComponent(NForm).props('labelPlacement'),
  ).toBe('top')
  const editor = await openCreate()

  expect(editor.find('input[name="username"]').exists()).toBe(true)
  expect(editor.get('button[type="submit"]').attributes('form')).toBe(
    editor.get('form').attributes('id'),
  )
  expect(wrapper.text()).toContain('Alex Chen')
  expect(fetchUsers).toHaveBeenCalledTimes(1)
  await editor
    .findAll('button')
    .find((button) => button.text().trim() === '取消')!
    .trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Alex Chen')
  expect(fetchUsers).toHaveBeenCalledTimes(1)
})

it('retains a dirty user on cancelled navigation and leaves only after confirmation', async () => {
  const { wrapper, pageRouter, openCreate } = await mountUsers()
  const editor = await openCreate()
  const dialog = () =>
    wrapper
      .findAllComponents(NModal)
      .find((item) => item.props('preset') === 'dialog')!

  await editor.get('input[name="name"]').setValue('Draft')
  const update = pageRouter.push('/users?another=1')

  await flushPromises()
  dialog().vm.$emit('updateShow', false)
  await update
  expect(pageRouter.currentRoute.value.fullPath).toBe('/users')
  expect(
    (editor.get('input[name="name"]').element as HTMLInputElement).value,
  ).toBe('Draft')

  const leave = pageRouter.push('/other')

  await flushPromises()
  dialog().vm.$emit('positiveClick')
  await leave
  expect(pageRouter.currentRoute.value.fullPath).toBe('/other')
})

it('keeps the applied email and role filters and page after a successful edit', async () => {
  const { wrapper, table, fetchUsers } = await mountUsers()

  table.setSearchValues({ email: 'example.com', role: 'member' })
  await table.submitSearch()
  await table.setPage(2)
  await flushPromises()
  const expected = expect.objectContaining({
    page: 2,
    email: 'example.com',
    role: 'member',
  })

  expect(fetchUsers).toHaveBeenLastCalledWith(expected, expect.any(AbortSignal))
  expect(wrapper.text()).toContain('已筛选 2 项')
  await wrapper.get('button[aria-label^="编辑 "]').trigger('click')
  await vi.waitFor(() =>
    expect(wrapper.findComponent(UserEditor).exists()).toBe(true),
  )
  const editor = wrapper.getComponent(UserEditor)
  const user = editor.props('user')!
  const update = vi.spyOn(adminApi, 'updateUser').mockResolvedValue(user)
  const previous = fetchUsers.mock.calls.length

  await editor.get('form').trigger('submit')
  await vi.waitFor(() => expect(fetchUsers).toHaveBeenCalledTimes(previous + 1))
  expect(update).toHaveBeenCalledOnce()
  expect(fetchUsers).toHaveBeenLastCalledWith(expected, expect.any(AbortSignal))
  expect(wrapper.findComponent(AccountPasswordForm).exists()).toBe(false)
})

it('confirms status and delete actions for the selected row and refreshes the same page', async () => {
  const { wrapper, table, fetchUsers } = await mountUsers()
  const warning = vi.fn((_options: DialogOptions) => ({ destroy: vi.fn() }))

  vi.stubGlobal('$dialog', { warning })
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const change = vi
    .spyOn(adminApi, 'updateUserStatus')
    .mockResolvedValue({ affected: 1 })
  const remove = vi
    .spyOn(adminApi, 'deleteUsers')
    .mockResolvedValue({ affected: 1 })

  await table.setPage(2)
  await flushPromises()
  const row = table.getCurrentPageData()[0]

  for (const command of ['status', 'delete']) {
    const menu = wrapper
      .findAllComponents(NDropdown)
      .find((item) =>
        item.props('options')?.some((option) => option.key === command),
      )!

    menu.vm.$emit('select', command)
    const dialog = warning.mock.lastCall![0]

    expect(dialog.content).toContain(row.name)
    const previous = fetchUsers.mock.calls.length

    await dialog.onPositiveClick?.(new MouseEvent('click'))
    expect(fetchUsers).toHaveBeenCalledTimes(previous + 1)
    expect(fetchUsers.mock.lastCall?.[0].page).toBe(2)
  }

  expect(change).toHaveBeenCalledWith([row.id], 'disabled')
  expect(remove).toHaveBeenCalledWith([row.id])
})

it('validates the phone number, focuses conflicts and sets a password for the returned id', async () => {
  const { wrapper, openCreate, table, fetchUsers } = await mountUsers()
  const create = vi
    .spyOn(adminApi, 'createUser')
    .mockRejectedValueOnce(
      new AdminApiError(409, 'duplicateEmail', 'duplicateEmail'),
    )
    .mockImplementation(async (input) => ({
      ...input,
      id: 'fixture-created',
      createdAt: new Date().toISOString(),
    }))
  const editor = await openCreate()
  const phone = editor.get('input[name="phone"]')
  const email = editor.get('input[name="email"]')

  await editor.get('input[name="username"]').setValue('new-member')
  await editor.get('input[name="name"]').setValue('Fixture')
  await email.setValue('taken@example.com')
  await phone.setValue('not-a-number')
  await editor.get('form').trigger('submit')
  await flushPromises()
  expect(create).not.toHaveBeenCalled()
  expect(document.activeElement?.getAttribute('name')).toBe('phone')
  await phone.setValue('+86 100-000')
  await editor.get('form').trigger('submit')
  await flushPromises()
  expect(editor.text()).toContain('该邮箱已被使用')
  expect(document.activeElement?.getAttribute('name')).toBe('email')
  await email.setValue('new@example.com')
  const previous = fetchUsers.mock.calls.length

  await editor.get('form').trigger('submit')
  // 等待创建后的列表刷新完成，避免立即完成模拟设密时取消这次请求。
  await vi.waitFor(() => {
    expect(fetchUsers).toHaveBeenCalledTimes(previous + 1)
    expect(table.queryState?.loading).toBe(false)
  })
  expect(wrapper.findComponent(UserEditor).exists()).toBe(false)
  const password = wrapper.getComponent(AccountPasswordForm)

  expect(password.props('username')).toBe('new-member')
  expect(wrapper.text()).toContain('本地演示')
  const pending = Promise.withResolvers<null>()
  const save = vi
    .spyOn(adminApi, 'setUserCredential')
    .mockReturnValue(pending.promise)

  await password
    .get('input[name="newPassword"]')
    .setValue('fixture-new-password')
  await password
    .get('input[name="confirmPassword"]')
    .setValue('fixture-new-password')
  await password.get('form').trigger('submit')
  const modal = wrapper
    .findAllComponents(NModal)
    .find((item) => item.props('show'))!

  expect(modal.props('closeOnEsc')).toBe(false)
  modal.vm.$emit('updateShow', false)
  await flushPromises()
  expect(wrapper.findComponent(AccountPasswordForm).exists()).toBe(true)
  expect(save).toHaveBeenCalledWith('fixture-created', 'fixture-new-password')
  pending.resolve(null)
  await vi.waitFor(() => {
    expect(fetchUsers).toHaveBeenCalledTimes(previous + 2)
    expect(table.queryState?.loading).toBe(false)
  })
  expect(wrapper.findComponent(AccountPasswordForm).exists()).toBe(false)
})

it.each([
  ['admin', 'disabled', '账号启用'],
  ['user011', 'enabled', '联系有权限的管理员'],
])(
  'explains the credential handoff for %s creating %s accounts',
  async (login, status, notice) => {
    const { wrapper, openCreate } = await mountUsers(login)
    const editor = await openCreate()

    editor.vm.$emit('saved', { id: 'fixture-created', role: 'member', status })
    await flushPromises()
    expect(window.$message.success).toHaveBeenCalledWith(
      expect.stringContaining(notice),
    )
    expect(wrapper.findComponent(AccountPasswordForm).exists()).toBe(false)
  },
)

it('shows localized limit and outage messages and falls back for unknown server errors', async () => {
  const { app } = await setupMiniApp()

  try {
    const message = useUserErrorMessage()
    const label = (code: number, key: string) =>
      message(new AdminApiError(code, key, key))

    expect(label(429, 'tooManyRequests')).toBe('请求过于频繁，请稍后再试。')
    expect(label(503, 'serviceUnavailable')).toBe(
      '服务暂时不可用，请稍后重试。',
    )
    expect(label(500, 'unexpectedCode')).toBe('请求失败，请稍后重试。')
  } finally {
    app.unmount()
  }
})

it('lets an administrator finish password setup after skipping the first prompt', async () => {
  const { wrapper, table } = await mountUsers()
  const created = await adminApi.createUser({
    username: 'pending-new',
    name: 'Pending User',
    email: 'pending-new@example.com',
    phone: '',
    role: 'member',
    status: 'enabled',
    departmentId: 'product',
    remark: '',
  })

  await table.reload()
  await flushPromises()
  await wrapper.get('.user-management__pending').trigger('click')
  const form = wrapper.getComponent(AccountPasswordForm)

  expect(form.props('username')).toBe(created.username)
  await form
    .get('input[name="newPassword"]')
    .setValue('fixture-pending-password')
  await form
    .get('input[name="confirmPassword"]')
    .setValue('fixture-pending-password')
  await form.get('form').trigger('submit')
  await vi.waitFor(() => {
    expect(wrapper.findComponent(AccountPasswordForm).exists()).toBe(false)
    expect(wrapper.find('.user-management__pending').exists()).toBe(false)
  })
})
