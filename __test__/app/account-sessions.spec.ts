import * as api from '@/api/admin'
import { AdminApiError } from '@/api/admin/client'
import { useSettingActions } from '@/store'
import AccountProfile from '@/views/account-profile'
import { flushPromises, mount } from '@vue/test-utils'
import { NModal } from 'naive-ui'
import { onTestFinished } from 'vitest'
import setupMiniApp from '../utils/setupMiniApp'

const current = {
  createdAt: '2026-01-02T06:00:00.000Z',
  expiresAt: '2026-01-02T12:00:00.000Z',
}
const other = {
  createdAt: '2026-01-02T04:00:00.000Z',
  expiresAt: '2026-01-02T10:00:00.000Z',
}
const controls = () =>
  document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')

async function mountProfile() {
  const { app } = await setupMiniApp()

  vi.spyOn(api, 'getAccountProfile').mockResolvedValue({
    id: 'owner',
    username: 'member',
    role: 'member',
    name: 'Fixture',
    phone: '',
    email: 'member@example.com',
    department: { id: 'root', name: 'Root', parentId: null },
  })
  const read = vi.spyOn(api, 'getAccountSessions')
  const revoke = vi.spyOn(api, 'revokeOtherSessions')
  const wrapper = mount(AccountProfile, {
    attachTo: document.body,
    global: {
      stubs: {
        AccountAvatar: true,
        RIcon: { inheritAttrs: false, template: '<span />' },
      },
    },
  })

  onTestFinished(() => {
    wrapper.unmount()
    app.unmount()
    localStorage.clear()
    vi.restoreAllMocks()
  })
  await flushPromises()

  return { wrapper, read, revoke }
}

it('loads sessions on demand, retries failures and aborts when leaving the tab', async () => {
  const { wrapper, read, revoke } = await mountProfile()

  read.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    current,
    others: [],
    revision: 'first',
  })
  expect(read).not.toHaveBeenCalled()
  await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'End' })
  await flushPromises()
  expect(document.activeElement).toBe(
    wrapper.get('[data-section="sessions"]').element,
  )
  expect(wrapper.get('[role="alert"]').text()).toContain('无法加载会话列表')
  const retry = wrapper.get('.r-account-profile__sessions button')

  expect(retry.text()).toContain('重试')
  await retry.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('目前只有这个会话')
  expect(wrapper.findAll('time')).toHaveLength(2)
  expect(wrapper.findAll('.r-account-profile__sessions button')).toHaveLength(1)
  const signal = read.mock.calls.at(-1)?.[0]

  await wrapper.get('[data-section="profile"]').trigger('click')
  expect(signal?.aborted).toBe(true)
  expect(revoke).not.toHaveBeenCalled()
})

it('requires fresh confirmation after a new sign-in and reconciles a successful revocation', async () => {
  const { wrapper, read, revoke } = await mountProfile()
  const pending = Promise.withResolvers<{ affected: number }>()

  read
    .mockResolvedValueOnce({ current, others: [other], revision: 'first' })
    .mockResolvedValueOnce({
      current,
      others: [other, other],
      revision: 'second',
    })
    .mockResolvedValueOnce({ current, others: [], revision: 'third' })
  revoke
    .mockRejectedValueOnce(new AdminApiError(412, 'editConflict', 'changed'))
    .mockReturnValueOnce(pending.promise)
  await wrapper.get('[data-section="sessions"]').trigger('click')
  await flushPromises()
  const open = () =>
    wrapper.get('.r-account-profile__sessions section button').trigger('click')
  const dialog = () => wrapper.getComponent(NModal)

  await open()
  expect(dialog().props('content')).toContain('另外 1 个会话')
  expect(dialog().props('maskClosable')).toBe(false)
  controls()[0].click()
  await flushPromises()
  expect(dialog().props('show')).toBe(false)
  expect(revoke).not.toHaveBeenCalled()
  await open()
  controls()[1].click()
  await flushPromises()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('first')
  expect(dialog().props('show')).toBe(false)
  expect(wrapper.get('[role="alert"]').text()).toContain('会话列表已变化')
  expect(wrapper.findAll('li')).toHaveLength(2)
  useSettingActions().updateLocale('en-US')
  await open()
  expect(dialog().props('content')).toContain('2 other sessions')
  expect(wrapper.get('time').text()).toContain('Jan')
  controls()[1].click()
  controls()[1].click()
  await flushPromises()
  expect(dialog().props('loading')).toBe(true)
  expect(revoke).toHaveBeenCalledTimes(2)
  expect(revoke).toHaveBeenLastCalledWith('second')
  pending.resolve({ affected: 2 })
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toContain(
    'signed out of 2 other sessions',
  )
  expect(wrapper.findAll('li')).toHaveLength(0)
  expect(wrapper.findAll('time')).toHaveLength(2)
})

it('keeps a confirmed sign-out distinct from a failed refresh and retries only the read', async () => {
  const { wrapper, read, revoke } = await mountProfile()

  read
    .mockResolvedValueOnce({ current, others: [other], revision: 'first' })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ current, others: [], revision: 'second' })
  revoke.mockResolvedValueOnce({ affected: 1 })
  await wrapper.get('[data-section="sessions"]').trigger('click')
  await flushPromises()
  await wrapper
    .get('.r-account-profile__sessions section button')
    .trigger('click')
  controls()[1].click()
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toContain('已退出 1 个其他会话')
  expect(wrapper.get('[role="alert"]').text()).toContain('无法加载会话列表')
  expect(wrapper.findAll('time')).toHaveLength(0)
  await wrapper.get('.r-account-profile__sessions button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('目前只有这个会话')
  expect(revoke).toHaveBeenCalledExactlyOnceWith('first')
})
