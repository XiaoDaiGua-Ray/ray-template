import Layout from '@/layout'
import { LayoutFrame, LayoutOutlet } from '@/layout/blocks'
import { useLayout } from '@/layout/useLayout'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { defineAsyncComponent, Fragment, h, nextTick } from 'vue'
import type { Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const loaded = {
  render: () => h(LayoutFrame, { class: 'loaded-layout' }),
}

let pinia: ReturnType<typeof createPinia>
let wrapper: VueWrapper

beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: loaded }],
  })

  wrapper = mount(Layout, {
    attachTo: document.body,
    slots: {
      default: () => [
        h('input', { 'aria-label': 'Draft' }),
        h('button', { type: 'button' }, 'Save draft'),
      ],
    },
    global: {
      plugins: [router, pinia],
      stubs: {
        AppMenu: true,
        LayoutHeader: true,
        LayoutFooter: true,
        LayoutTabs: true,
        TopNavigation: true,
        ContentLoading: true,
        SettingDrawer: true,
      },
    },
  })
  await nextTick()
})

afterEach(() => {
  wrapper.unmount()
  disposePinia(pinia)
  vi.restoreAllMocks()
})

function selectPendingLayout(suspensible = true) {
  const gate = Promise.withResolvers<Component>()
  const layout = useLayout()

  layout.registerLayout({
    id: 'deferred',
    label: 'Deferred',
    component: defineAsyncComponent({
      loader: () => gate.promise,
      suspensible,
      delay: 0,
      loadingComponent: { render: () => h('p', { class: 'loading-layout' }) },
    }),
  })
  layout.updateLayout('deferred')

  return { layout, gate }
}

it.each([
  ['shared', loaded],
  ['freeform', { render: () => h('section', [h(loaded)]) }],
] as const)(
  'keeps the old page usable and its latest state in a %s layout',
  async (_, component) => {
    const previous = wrapper.get('.r-layout-full').element
    const field = wrapper.get('input').element
    const viewport = () =>
      field.closest('.r-layout-content-scroll')!.parentElement!
    const save = wrapper.get<HTMLButtonElement>('main button').element

    field.focus()

    viewport().scrollTop = 150
    const { layout, gate } = selectPendingLayout()

    await flushPromises()
    expect(layout.selectedLayoutId.value).toBe('deferred')
    expect(wrapper.get('.r-layout-full').element).toBe(previous)
    const draft = wrapper.get('input')

    expect(draft.element).toBe(field)
    expect(draft.isVisible()).toBe(true)
    expect(draft.element.closest('[inert]')).toBeNull()
    await draft.setValue('edited while loading')
    viewport().scrollTop = 320
    save.focus()
    gate.resolve(component)
    await flushPromises()
    expect(wrapper.get('.loaded-layout input').element).toBe(field)
    expect(field.value).toBe('edited while loading')
    expect(viewport().scrollTop).toBe(320)
    expect(document.activeElement).toBe(save)
    expect(layout.selectedLayoutId.value).toBe('deferred')
  },
)

it('accepts a layout that controls its own async loading state', async () => {
  const { layout, gate } = selectPendingLayout(false)

  await flushPromises()
  expect(wrapper.find('.loading-layout').exists()).toBe(true)
  expect(layout.selectedLayoutId.value).toBe('deferred')
  gate.resolve(loaded)
  await flushPromises()
  expect(wrapper.find('.loaded-layout input').exists()).toBe(true)
})

it('restores the last usable layout after a loader rejects', async () => {
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const error = new Error('Layout module failed to load')

  useLayout().updateLayout('right')
  await flushPromises()
  const { layout, gate } = selectPendingLayout()

  await flushPromises()
  gate.reject(error)
  await flushPromises()
  expect(report).toHaveBeenCalledWith(
    expect.stringContaining('"deferred"'),
    error,
  )
  expect(layout.selectedLayoutId.value).toBe('right')
  expect(wrapper.find('main input').exists()).toBe(true)
})

it.each(['success', 'failure'])(
  'ignores a stale loader after switching again (%s)',
  async (outcome) => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { layout, gate } = selectPendingLayout()

    await flushPromises()
    layout.updateLayout('top')
    await nextTick()

    if (outcome === 'success') gate.resolve(loaded)
    else gate.reject(new Error('Stale layout failed'))

    await flushPromises()
    expect(layout.selectedLayoutId.value).toBe('top')
    expect(wrapper.find('.loaded-layout').exists()).toBe(false)
    expect(wrapper.find('main input').exists()).toBe(true)
    expect(report).not.toHaveBeenCalled()
  },
)

it.each([
  ['no outlet', () => h('section')],
  [
    'two embedded outlets',
    () => h('section', [h(LayoutOutlet), h(LayoutOutlet)]),
  ],
  ['two root frames', () => h(Fragment, [h(LayoutFrame), h(LayoutFrame)])],
] as const)('rejects a resolved layout with %s', async (_, render) => {
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { layout, gate } = selectPendingLayout()

  await flushPromises()
  const field = wrapper.get('input').element
  const viewport = () =>
    field.closest('.r-layout-content-scroll')!.parentElement!

  field.focus()
  viewport().scrollTop = 280
  gate.resolve({ render })
  await flushPromises()

  expect(report).toHaveBeenCalledWith(
    expect.stringContaining('"deferred"'),
    expect.stringContaining('exactly one'),
  )
  expect(layout.selectedLayoutId.value).toBe('side')
  expect(wrapper.get('input').isVisible()).toBe(true)
  expect(wrapper.get('input').element).toBe(field)
  expect(document.activeElement).toBe(field)
  expect(viewport().scrollTop).toBe(280)
})
