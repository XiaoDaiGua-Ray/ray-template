import * as adminApi from '@/api/admin'
import * as source from '@/router/config/source'
import { piniaSigningStore } from '@/store/modules/signing'
import VisualEditor from '@/views/route-management/visual'
import { flushPromises, mount } from '@vue/test-utils'
import { NSelect } from 'naive-ui'
import { onTestFinished } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import setupMiniApp from '../utils/setupMiniApp'

const mountEditor = async (canRead: boolean) => {
  const { app } = await setupMiniApp()
  const store = piniaSigningStore()

  store.permissions = canRead
    ? ['routes:write', 'users:read']
    : ['routes:write']
  source.routeSourceStatus.active = 'remote'
  vi.spyOn(source, 'readRouteEditorSnapshot').mockResolvedValue({
    revision: 'fixture',
    config: {
      version: 1,
      routes: [
        {
          path: '/test',
          component: 'dashboard',
          meta: { noLocalTitle: 'Test', role: ['legacy', 7, '7'] },
        },
      ],
    },
  })
  const save = vi
    .spyOn(source, 'saveRemoteRouteConfig')
    .mockResolvedValue(void 0)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/visual', component: VisualEditor }],
  })

  await router.push('/visual')
  const wrapper = mount(RouterView, {
    global: { plugins: [router], stubs: { Tree: true, Select: true } },
  })

  onTestFinished(() => {
    wrapper.unmount()
    app.unmount()
    source.resetRouteSource()
    vi.restoreAllMocks()
  })
  await flushPromises()
  const roles = () =>
    wrapper
      .findAllComponents(NSelect)
      .find((select) => select.props('multiple'))!

  return { wrapper, roles, save }
}

it('merges role identifiers from the catalog and draft without inheriting assignment restrictions', async () => {
  const lookup = vi.spyOn(adminApi, 'getUserOptions').mockResolvedValue({
    departments: [],
    roles: [
      {
        value: 'admin',
        label: 'admin',
        labelKey: 'userManagement.roles.admin',
        disabled: true,
      },
      { value: 'manager', label: 'Team lead' },
      { value: '7', label: 'Seven' },
    ],
  })
  const { wrapper, roles, save } = await mountEditor(true)

  expect(lookup).toHaveBeenCalledOnce()
  expect(roles().props('options')).toEqual([
    { value: 'admin', label: '管理员 · admin' },
    { value: 'manager', label: 'Team lead · manager' },
    { value: '7', label: 'Seven · 7' },
    { value: 'legacy', label: 'legacy' },
    { value: 7, label: '7' },
  ])
  expect(roles().props('value')).toEqual(['legacy', 7, '7'])
  const changed = ['manager', 7, '7', 'custom']

  roles().vm.$emit('updateValue', changed)
  await flushPromises()
  expect(roles().props('value')).toEqual(changed)
  await wrapper.get('.route-management__draft-actions button').trigger('click')
  await flushPromises()
  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.lastCall?.[0].routes[0].meta.role).toEqual(changed)
  expect(save.mock.lastCall?.[1]).toBe('fixture')
})

it.each([false, true])(
  'keeps manual role editing when no catalog is available (read grant: %s)',
  async (canRead) => {
    const lookup = vi
      .spyOn(adminApi, 'getUserOptions')
      .mockRejectedValue(new Error('offline'))
    const { wrapper, roles } = await mountEditor(canRead)

    expect(lookup).toHaveBeenCalledTimes(canRead ? 1 : 0)
    expect(
      roles()
        .props('options')
        ?.map((item) => item.value),
    ).toEqual(['admin', 'legacy', 7, '7'])
    expect(roles().props('tag')).toBe(true)
    expect(wrapper.text()).toContain('手动输入角色标识')
    expect(wrapper.find('.route-management__error').exists()).toBe(false)
  },
)
