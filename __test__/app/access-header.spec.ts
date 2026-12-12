import AppAccessHeader from '@/app-components/app/AppAccessHeader'
import { setupI18n } from '@/locales'
import { piniaSettingStore } from '@/store'
import { mount } from '@vue/test-utils'
import { createPinia, disposePinia } from 'pinia'
import { nextTick } from 'vue'

it('shows the configured workspace name without exposing sidebar navigation before sign-in', async () => {
  const pinia = createPinia()
  const store = piniaSettingStore(pinia)
  const language = document.documentElement.lang

  store.sideBarLogo = { title: '  Example workspace  ', url: '/dashboard' }
  const wrapper = mount(AppAccessHeader, {
    global: { plugins: [pinia, setupI18n], stubs: { RIcon: true } },
  })

  try {
    const brand = wrapper.get('.workspace-access__brand')

    expect(brand.text()).toBe('Example workspace')
    expect(brand.find('a, button').exists()).toBe(false)
    store.sideBarLogo = { title: '  ' }
    await nextTick()
    expect(brand.text()).toBe('工作区')
    store.sideBarLogo = void 0
    await nextTick()
    expect(brand.text()).toBe('工作区')
  } finally {
    wrapper.unmount()
    disposePinia(pinia)
    document.documentElement.lang = language
  }
})
