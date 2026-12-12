import GlobalSearch from '@/layout/components/Search/GlobalSearch'
import { router } from '@/router'
import { piniaMenuStore } from '@/store/modules/menu'
import { piniaNavigationHistoryStore } from '@/store/modules/navigation-history'
import { piniaRuntimeStore } from '@/store/modules/runtime'
import { piniaSettingStore } from '@/store/modules/setting'
import { piniaSigningStore } from '@/store/modules/signing'
import type { AppMenuOption } from '@/types'
import { flushPromises, mount } from '@vue/test-utils'
import setupMiniApp from '../utils/setupMiniApp'

const option = (path: string, label: string, show = true): AppMenuOption => ({
  path,
  fullPath: path,
  key: path,
  name: path,
  breadcrumbLabel: label,
  label,
  show,
  meta: {},
})

const mountSearch = (onOpenSettings?: () => void) =>
  mount(GlobalSearch, {
    attachTo: document.body,
    props: { show: true, onOpenSettings },
    global: {
      plugins: [router],
      stubs: {
        teleport: true,
        transition: false,
        RIcon: { inheritAttrs: false, template: '<span />' },
      },
    },
  })

it('filters cached entries by current menu visibility and keeps favorite toggles separate from navigation', async () => {
  vi.stubGlobal('innerWidth', 1440)
  const { app } = await setupMiniApp()

  piniaSigningStore().signingCallback = {
    id: 'search-user',
    name: 'Search User',
    role: 'admin',
  }
  const menu = piniaMenuStore()

  menu.options = [
    option('/visible', 'Visible page'),
    option('/hidden', 'Hidden page', false),
  ]
  const history = piniaNavigationHistoryStore()

  history.recordVisit('/visible')
  history.toggleFavorite('/hidden')
  history.toggleFavorite('/removed')
  const navigate = vi
    .spyOn(menu, 'changeMenuModelValue')
    .mockImplementation(() => void 0)
  const wrapper = mountSearch()

  try {
    await flushPromises()
    expect(wrapper.find('.global-search').text()).toContain('Visible page')
    expect(wrapper.find('.global-search').text()).not.toContain('Hidden page')
    const star = wrapper.find('.global-search__favorite')
      .element as HTMLButtonElement

    star.click()
    await flushPromises()
    expect(history.favoritePaths).toContain('/visible')
    expect(navigate).not.toHaveBeenCalled()
    menu.options = []
    await flushPromises()
    expect(wrapper.find('.global-search__destination').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    app.unmount()
    vi.unstubAllGlobals()
  }
})

it('does not navigate while composing and supports keyboard result focus and Enter', async () => {
  vi.stubGlobal('innerWidth', 1440)
  const { app } = await setupMiniApp()

  piniaSigningStore().signingCallback = {
    id: 'keyboard-user',
    name: 'Keyboard User',
    role: 'admin',
  }
  const menu = piniaMenuStore()

  menu.options = [
    {
      ...option('/tables', 'Table examples'),
      meta: { extra: { label: 'TablePro' } },
      children: [
        option('/visible', 'Visible page'),
        option('/hidden', 'Hidden page', false),
      ],
    },
  ]
  const navigate = vi
    .spyOn(menu, 'changeMenuModelValue')
    .mockImplementation(() => void 0)
  const wrapper = mountSearch()

  try {
    await flushPromises()
    const input = wrapper.find('input').element as HTMLInputElement

    expect(document.activeElement).toBe(input)
    await wrapper.get('input').setValue('tablepro')
    await flushPromises()
    expect(wrapper.findAll('.global-search__destination')).toHaveLength(1)
    expect(
      wrapper.get('[data-enter-target] .global-search__page-label').text(),
    ).toBe('Visible page')
    expect(
      document.getElementById(input.getAttribute('aria-describedby')!)
        ?.textContent,
    ).toContain('Visible page')
    expect(wrapper.get('.global-search__destination small').text()).toBe(
      'Table examples',
    )
    await wrapper.get('input').setValue('Table examples')
    await flushPromises()
    expect(wrapper.findAll('.global-search__destination')).toHaveLength(1)
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        isComposing: true,
        bubbles: true,
      }),
    )
    expect(navigate).not.toHaveBeenCalled()
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(
      document.activeElement?.classList.contains('global-search__destination'),
    ).toBe(true)
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    )
    await flushPromises()
    expect(navigate).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
    app.unmount()
    vi.unstubAllGlobals()
  }
})

it('combines paths and ancestor labels, disambiguates duplicate names and rechecks visibility on click', async () => {
  const { app } = await setupMiniApp()

  piniaSigningStore().signingCallback = {
    id: 'reports-user',
    name: 'Reports User',
    role: 'admin',
  }
  const menu = piniaMenuStore()

  menu.options = [
    {
      ...option('/north', 'Northern Region'),
      children: [option('/north/reports', 'Monthly reports')],
    },
    {
      ...option('/south', 'Southern Region'),
      children: [option('/south/reports', 'Monthly reports')],
    },
    {
      ...option('/private', 'Private', false),
      children: [option('/private/reports', 'Monthly reports')],
    },
    { ...option('/hidden', 'Monthly reports'), meta: { hidden: true } },
    { ...option('/detail', 'Monthly reports'), meta: { sameLevel: true } },
  ]
  const navigate = vi
    .spyOn(menu, 'changeMenuModelValue')
    .mockImplementation(() => void 0)
  const wrapper = mountSearch()

  try {
    await flushPromises()
    const input = wrapper.get('input')

    await input.setValue('Monthly')
    expect(
      wrapper
        .findAll('.global-search__destination small')
        .map((el) => el.text()),
    ).toEqual(['Northern Region', 'Southern Region'])
    await input.setValue('  /south   MONTHLY REGION ')
    const matches = wrapper.findAll('.global-search__destination')

    expect(matches).toHaveLength(1)
    expect(matches[0].get('small').text()).toBe('Southern Region')
    const star = wrapper.get('.global-search__favorite')
    const history = piniaNavigationHistoryStore()

    expect(star.attributes('aria-label')).toContain('Southern Region')
    expect(wrapper.get('.global-search__enter-hint').text()).toContain(
      'Southern Region',
    )
    menu.options = []
    star.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await matches[0].trigger('click')
    expect(navigate).not.toHaveBeenCalled()
    expect(history.favoritePaths).not.toContain('/south/reports')
    expect(wrapper.find('.global-search__empty').exists()).toBe(true)
  } finally {
    wrapper.unmount()
    app.unmount()
  }
})

it('filters actions with the button or prefix and runs the current settings handler without saving a page', async () => {
  const { app } = await setupMiniApp()
  const history = piniaNavigationHistoryStore()
  const menu = piniaMenuStore()

  menu.options = [option('/settings', 'Settings')]
  const openSettings = vi.fn()
  const wrapper = mountSearch(openSettings)

  try {
    await flushPromises()
    const input = wrapper.get('input')
    const filter = wrapper.get('.global-search__filter')

    await input.setValue('settings')
    expect(wrapper.findAll('.global-search__destination')).toHaveLength(1)
    expect(wrapper.findAll('.global-search__command')).toHaveLength(1)
    await input.trigger('keydown', { key: 'ArrowDown' })
    const page = wrapper.get('.global-search__destination')

    expect(document.activeElement).toBe(page.element)
    await page.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(
      wrapper.get('.global-search__command').element,
    )
    await filter.trigger('click')
    expect(filter.attributes('aria-pressed')).toBe('true')
    expect(document.activeElement).toBe(input.element)
    expect(input.element.value).toBe('> settings')
    expect(wrapper.find('.global-search__favorite').exists()).toBe(false)
    expect(wrapper.find('.global-search__destination').exists()).toBe(false)
    await filter.trigger('click')
    expect(input.element.value).toBe('settings')
    await input.setValue('＞偏好设置')
    expect(
      wrapper.find('[data-enter-target] .global-search__command').exists(),
    ).toBe(true)
    await input.trigger('keydown', { key: 'Enter', isComposing: true })
    expect(openSettings).not.toHaveBeenCalled()
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(openSettings).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('update:show')).toEqual([[false]])
    expect(history.favoritePaths).toEqual([])
    expect(history.recentPaths).toEqual([])
    await wrapper.setProps({ onOpenSettings: void 0 })
    await input.setValue('> settings')
    expect(wrapper.find('.global-search__command').exists()).toBe(false)
    expect(wrapper.find('.global-search__empty').exists()).toBe(true)
  } finally {
    wrapper.unmount()
    app.unmount()
  }
})

it('uses live theme, language and maximize actions and keeps Escape inside search', async () => {
  const { app } = await setupMiniApp()
  const settings = piniaSettingStore()
  const runtime = piniaRuntimeStore()
  const locale = settings.localeLanguage
  const theme = settings.appTheme

  settings.updateLocale('zh-CN')
  settings.updateSettingState('appTheme', 'light')
  const wrapper = mountSearch()

  try {
    await flushPromises()
    const input = wrapper.get('input')
    const run = async (text: string) => {
      await input.setValue(text)
      expect(wrapper.findAll('.global-search__command')).toHaveLength(1)
      await wrapper.get('.global-search__command').trigger('click')
      await flushPromises()
    }

    await run('> theme dark mode')
    expect(settings.appTheme).toBe('dark')
    await run('> 浅色模式')
    expect(settings.appTheme).toBe('light')
    await run('> English')
    expect(settings.localeLanguage).toBe('en-US')
    expect(wrapper.get('.global-search__title').text()).toBe('Quick search')
    await run('> 最大化')
    expect(runtime.layoutContentMaximize).toBe(true)
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      cancelable: true,
      bubbles: true,
    })

    input.element.dispatchEvent(escape)
    expect(escape.defaultPrevented).toBe(true)
    expect(wrapper.emitted('update:show')).toHaveLength(5)
    await run('> restore')
    expect(runtime.layoutContentMaximize).toBe(false)
  } finally {
    wrapper.unmount()
    settings.updateLocale(locale)
    settings.updateSettingState('appTheme', theme)
    app.unmount()
  }
})

it('leaves the search shortcut to an open modal and re-enables it when the modal closes', async () => {
  const { app } = await setupMiniApp()
  const wrapper = mount(GlobalSearch, { global: { plugins: [router] } })
  const modal = document.createElement('div')

  modal.setAttribute('aria-modal', 'true')
  document.body.append(modal)
  const search = () =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        metaKey: true,
        cancelable: true,
      }),
    )

  try {
    search()
    expect(wrapper.emitted('update:show')).toBeUndefined()
    modal.remove()
    search()
    expect(wrapper.emitted('update:show')).toEqual([[true]])
  } finally {
    modal.remove()
    wrapper.unmount()
    app.unmount()
  }
})
