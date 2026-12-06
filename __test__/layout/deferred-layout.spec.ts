import Layout from '@/layout'
import { LayoutFrame } from '@/layout/blocks'
import { useLayout } from '@/layout/useLayout'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { defineAsyncComponent, h, nextTick, ref } from 'vue'
import type { Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const freeform = { render: () => h('section', [h(LayoutFrame)]) }
const originalMove = Object.getOwnPropertyDescriptor(
  Element.prototype,
  'moveBefore',
)

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'moveBefore', {
    configurable: true,
    value: void 0,
  })
})
afterAll(() => {
  if (originalMove)
    Object.defineProperty(Element.prototype, 'moveBefore', originalMove)
  else Reflect.deleteProperty(Element.prototype, 'moveBefore')
})

const stubs = {
  AppMenu: true,
  LayoutHeader: true,
  LayoutFooter: true,
  LayoutTabs: true,
  LayoutHeaderActions: true,
  TopNavigation: true,
  ContentLoading: true,
  SettingDrawer: true,
}

async function workspace(initial = 'side') {
  const pinia = createPinia()

  setActivePinia(pinia)
  const layout = useLayout()

  layout.registerLayout({
    id: 'wrapped',
    label: 'Wrapped frame',
    component: freeform,
  })
  layout.updateLayout(initial)
  const embedded = ref(true)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: freeform }],
  })
  const wrapper = mount(Layout, {
    attachTo: document.body,
    slots: {
      default: () =>
        embedded.value
          ? h('iframe', { srcdoc: '<input>' })
          : h('p', 'Next page'),
    },
    global: { plugins: [router, pinia], stubs },
  })

  await flushPromises()

  return {
    wrapper,
    layout,
    embedded,
    dispose: () => {
      wrapper.unmount()
      disposePinia(pinia)
    },
  }
}

it.each([
  ['side', 'wrapped'],
  ['wrapped', 'top'],
])(
  'keeps the current embed connected when moving from %s to %s requires recreating its document',
  async (from, to) => {
    const { wrapper, layout, embedded, dispose } = await workspace(from)

    try {
      const frame = wrapper.get('iframe').element
      const original = frame.contentDocument

      expect(original).toBeTruthy()
      layout.updateLayout(to)
      await flushPromises()
      expect(layout.selectedLayoutId.value).toBe(to)
      expect(wrapper.attributes('data-layout')).toBe(from)
      expect(wrapper.find('.r-layout-switch-notice').exists()).toBe(true)
      expect(wrapper.get('iframe').element.contentDocument).toBe(original)

      layout.updateLayout(from)
      await flushPromises()
      expect(wrapper.find('.r-layout-switch-notice').exists()).toBe(false)
      expect(frame.contentDocument).toBe(original)
      layout.updateLayout(to)
      await flushPromises()
      embedded.value = false
      await vi.waitFor(() => expect(wrapper.attributes('data-layout')).toBe(to))
      expect(wrapper.get('main p').text()).toBe('Next page')
      expect(wrapper.find('.r-layout-switch-notice').exists()).toBe(false)
    } finally {
      dispose()
    }
  },
)

it('uses the declared shared frame on a generated layout’s first visit with an iframe', async () => {
  const { wrapper, layout, dispose } = await workspace()

  try {
    const original = wrapper.get('iframe').element.contentDocument

    layout.registerLayout({
      id: 'generated',
      label: 'Generated',
      sharedFrame: true,
      component: { render: () => h(LayoutFrame, { class: 'generated-frame' }) },
    })
    layout.updateLayout('generated')
    await flushPromises()
    expect(wrapper.get('.generated-frame iframe').element).toBe(
      wrapper.get('iframe').element,
    )
    expect(wrapper.get('iframe').element.contentDocument).toBe(original)
    expect(wrapper.find('.r-layout-switch-notice').exists()).toBe(false)
  } finally {
    dispose()
  }
})

it('restores the previous freeform layout at the async component timeout', async () => {
  const { wrapper, layout, embedded, dispose } = await workspace('wrapped')
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const loader = Promise.withResolvers<Component>()

  try {
    embedded.value = false
    await nextTick()
    const page = wrapper.get('main p').element

    vi.useFakeTimers()
    layout.registerLayout({
      id: 'slow-shell',
      label: 'Slow shell',
      component: defineAsyncComponent({
        loader: () => loader.promise,
        suspensible: false,
        delay: 0,
        timeout: 60,
      }),
    })
    layout.updateLayout('slow-shell')
    await nextTick()
    await vi.advanceTimersByTimeAsync(59)
    expect(layout.selectedLayoutId.value).toBe('slow-shell')
    expect(wrapper.attributes('data-layout')).toBe('wrapped')
    expect(wrapper.get('main p').element).toBe(page)

    await vi.advanceTimersByTimeAsync(1)
    expect(report).toHaveBeenCalledWith(
      expect.stringContaining('"slow-shell"'),
      expect.objectContaining({ message: expect.stringContaining('60ms') }),
    )
    expect(layout.selectedLayoutId.value).toBe('wrapped')
    expect(wrapper.get('main p').element).toBe(page)

    loader.resolve({ render: () => h(LayoutFrame, { class: 'late-shell' }) })
    await vi.advanceTimersByTimeAsync(0)
    expect(wrapper.find('.late-shell').exists()).toBe(false)
  } finally {
    dispose()
    vi.useRealTimers()
    report.mockRestore()
  }
})

it.each([
  ['side', true],
  ['side', false],
  ['wrapped', true],
  ['wrapped', false],
] as const)(
  'protects an iframe opened from %s while a freeform async renderer loads (suspensible %s)',
  async (from, suspensible) => {
    const { wrapper, embedded, layout, dispose } = await workspace(from)

    try {
      embedded.value = false
      await nextTick()
      const loader = Promise.withResolvers<Component>()

      layout.registerLayout({
        id: 'loading-shell',
        label: 'Loading',
        component: defineAsyncComponent({
          loader: () => loader.promise,
          suspensible,
          delay: 0,
        }),
      })
      layout.updateLayout('loading-shell')
      await flushPromises()
      embedded.value = true
      await nextTick()
      const original = wrapper.get('iframe').element.contentDocument

      loader.resolve(freeform)
      await flushPromises()
      expect(wrapper.attributes('data-layout')).toBe(from)
      expect(wrapper.get('iframe').isVisible()).toBe(true)
      expect(wrapper.get('iframe').element.contentDocument).toBe(original)
      embedded.value = false
      await vi.waitFor(() =>
        expect(wrapper.attributes('data-layout')).toBe('loading-shell'),
      )
    } finally {
      dispose()
    }
  },
)
