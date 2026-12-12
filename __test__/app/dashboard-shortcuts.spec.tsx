import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AppMenuOption } from '../../apps/admin/src/types'
import Dashboard from '../../apps/admin/src/views/dashboard'

const menus = ref<AppMenuOption[]>([])
const allowed = ref(false)
const { list } = vi.hoisted(() => ({ list: vi.fn() }))

vi.mock('@/api/admin', () => ({ getUsers: list }))

vi.mock('@/store', () => ({
  useMenuGetters: () => ({ getMenuOptions: menus }),
}))
vi.mock('@/hooks', () => ({
  useI18n: () => ({ t: (key: string) => key }),
  useAccess: () => ({ hasPermission: () => allowed.value }),
}))

const menu = (
  path: string,
  children?: AppMenuOption[],
  show = true,
): AppMenuOption => ({
  path,
  fullPath: path,
  key: path,
  name: path,
  label: path,
  meta: {},
  children,
  show,
})

const setupDashboard = async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      '/dashboard',
      '/system/users',
      '/route-management/visual',
      '/curd/projects',
      '/tables/remote',
      '/doc/doc-inside',
      '/template-hooks',
      '/layout-demo',
      '/svg-icons',
    ].map((path) => ({
      path,
      component: { render: () => null },
    })),
  })

  await router.push('/dashboard')
  const wrapper = mount(Dashboard, { global: { plugins: [router] } })
  const links = () => wrapper.findAll('.r-dashboard-shortcut')

  return { router, wrapper, links }
}

it('shows declared destinations below visible menu groups and navigates to the chosen page', async () => {
  menus.value = [
    menu('/examples', [
      menu('/hooks', [menu('/template-hooks')]),
      menu('/layout-demo'),
      menu('/resources', [menu('/svg-icons')]),
    ]),
    menu('/curd', [menu('/curd/projects')]),
    menu('/tables', [menu('/tables/remote')]),
    menu('/doc/doc-inside'),
  ]
  const { router, wrapper, links } = await setupDashboard()

  try {
    expect(links().map((link) => link.attributes('href'))).toEqual([
      '/curd/projects',
      '/tables/remote',
      '/doc/doc-inside',
      '/template-hooks',
      '/layout-demo',
      '/svg-icons',
    ])
    await links()[0].trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/curd/projects')
  } finally {
    wrapper.unmount()
  }
})

it('prunes hidden ancestors and hidden leaves instead of exposing their destinations', async () => {
  menus.value = [
    menu('/hidden-root', [menu('/template-hooks')], false),
    menu('/visible-root', [
      menu('/hidden-nested', [menu('/layout-demo')], false),
      menu('/svg-icons'),
    ]),
  ]
  const { wrapper, links } = await setupDashboard()

  try {
    expect(links().map((link) => link.attributes('href'))).toEqual([
      '/svg-icons',
    ])
    menus.value[1].children![1].show = false
    await nextTick()
    expect(links()).toHaveLength(0)
    expect(wrapper.find('.r-dashboard-shortcuts').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

it('reacts to the current permitted tree without inventing a default or treating external entries as pages', async () => {
  menus.value = [menu('/template-hooks')]
  const { router, wrapper, links } = await setupDashboard()

  try {
    expect(links()).toHaveLength(1)
    menus.value = [menu('/unrelated')]
    await nextTick()
    expect(links()).toHaveLength(0)
    expect(router.currentRoute.value.path).toBe('/dashboard')

    menus.value = [
      { ...menu('/svg-icons'), meta: { windowOpen: 'https://example.com' } },
    ]
    await nextTick()
    expect(links()).toHaveLength(0)
  } finally {
    wrapper.unmount()
  }
})

it('keeps real account actions when demos are off and drops revoked menus', async () => {
  menus.value = [
    menu('/dashboard'),
    menu('/system', [menu('/system/users')]),
    menu('/route-management', [menu('/route-management/visual')]),
  ]
  const { router, wrapper, links } = await setupDashboard()

  try {
    router.addRoute({
      name: 'AccountProfile',
      path: '/account/profile',
      component: { render: () => null },
    })
    menus.value = [...menus.value]
    await nextTick()
    expect(links().map((link) => link.attributes('href'))).toEqual([
      '/system/users',
      '/route-management/visual',
      '/account/profile',
    ])
    menus.value = [
      { ...menu('/system', [menu('/system/users')]), meta: { hidden: true } },
    ]
    await nextTick()
    expect(links().map((link) => link.attributes('href'))).toEqual([
      '/account/profile',
    ])
    expect(wrapper.get('details').element.open).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

it('loads a bounded member preview only with a visible entry and read access, supports retry and drops revoked data', async () => {
  menus.value = [menu('/system/users')]
  const { wrapper } = await setupDashboard()

  try {
    expect(list).not.toHaveBeenCalled()
    list.mockRejectedValueOnce(new Error('offline'))
    allowed.value = true
    await flushPromises()
    expect(wrapper.get('.r-dashboard-members').text()).toContain('loadFailed')
    list.mockResolvedValueOnce({
      total: 1,
      data: [
        {
          id: '1',
          name: 'Pat',
          role: 'member',
          status: 'enabled',
          credentialPending: true,
        },
      ],
    })
    await wrapper.get('.r-dashboard-members button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 5 },
      expect.any(AbortSignal),
    )
    expect(wrapper.get('.r-dashboard-members').text()).toContain('Pat')
    expect(wrapper.text()).toContain('userManagement.pending')
    const signal = list.mock.lastCall?.[1]

    menus.value = []
    await nextTick()
    expect(signal.aborted).toBe(true)
    expect(wrapper.text()).not.toContain('Pat')
  } finally {
    wrapper.unmount()
    allowed.value = false
  }
})
