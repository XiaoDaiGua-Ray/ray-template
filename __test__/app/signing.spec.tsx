import { AdminApiError } from '@/api/admin/client'
import Signing from '@/views/login/components/Signing'
import { flushPromises, mount } from '@vue/test-utils'
import { onTestFinished } from 'vitest'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const translationPrefix = ref('')

const { signing, loadRoutes, announceSession, clearSigningCallback, client } =
  vi.hoisted(() => ({
    signing: vi.fn(),
    clearSigningCallback: vi.fn(),
    client: {
      apiMockEnabled: false,
      AdminApiError: class extends Error {
        constructor(
          public code: number,
          public key: string,
          message: string,
        ) {
          super(message)
        }
      },
    },
    loadRoutes: vi.fn(),
    announceSession: vi.fn(),
  }))

vi.mock('@/api/admin/client', () => client)
vi.mock('@/router', () => ({ loadAccountRoutes: loadRoutes }))
vi.mock('@/store/modules/signing', () => ({
  announceAdminSessionChange: announceSession,
}))
vi.mock('@/hooks', () => ({
  useI18n: () => ({ t: (key: string) => translationPrefix.value + key }),
}))
vi.mock('@/store', () => ({
  useSigningActions: () => ({ signing, clearSigningCallback }),
}))

async function mountSigning(demo = false) {
  vi.clearAllMocks()
  translationPrefix.value = ''
  client.apiMockEnabled = demo
  signing.mockResolvedValue(void 0)
  loadRoutes.mockResolvedValue(void 0)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/welcome'].map((path) => ({
      path,
      component: { render: () => null },
    })),
  })

  await router.push('/')
  const wrapper = mount(Signing, {
    attachTo: document.body,
    global: { plugins: [router] },
  })

  onTestFinished(() => wrapper.unmount())

  return { router, wrapper }
}

it('submits the real login form with native credential fields and no demo shortcuts', async () => {
  const { router, wrapper } = await mountSigning()
  const username = wrapper.get('input[name="username"]')
  const password = wrapper.get('input[name="password"]')

  expect(username.attributes('autocomplete')).toBe('username')
  expect(password.attributes('autocomplete')).toBe('current-password')
  expect(password.attributes('type')).toBe('password')
  expect(wrapper.text()).not.toMatch(/UseDemo|UseMember|UseManager/u)
  await username.setValue('qa-account')
  await password.setValue('qa-fixture-password')
  await wrapper.get('button[aria-label="ShowPassword"]').trigger('click')
  expect(password.attributes('type')).toBe('text')
  expect(signing).not.toHaveBeenCalled()
  await wrapper.get('button[aria-label="HidePassword"]').trigger('click')
  expect(password.attributes('type')).toBe('password')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(signing).toHaveBeenCalledExactlyOnceWith({
    name: 'qa-account',
    pwd: 'qa-fixture-password',
  })
  expect(loadRoutes).toHaveBeenCalledExactlyOnceWith()
  expect(signing.mock.invocationCallOrder[0]).toBeLessThan(
    loadRoutes.mock.invocationCallOrder[0]!,
  )
  expect(loadRoutes.mock.invocationCallOrder[0]).toBeLessThan(
    announceSession.mock.invocationCallOrder[0]!,
  )
  expect(router.currentRoute.value.path).toBe('/welcome')
})

it('updates existing validation messages when the sign-in language changes', async () => {
  const { wrapper } = await mountSigning()

  await wrapper.get('form').trigger('submit')
  await flushPromises()
  translationPrefix.value = 'en.'
  await flushPromises()

  for (const name of ['username', 'password']) {
    const messageId = wrapper
      .get(`input[name="${name}"]`)
      .attributes('aria-describedby')

    expect(document.getElementById(messageId!)?.textContent).toBe('en.Required')
  }
})

it('moves from a filled username to an empty password without intercepting IME or autofilled submission', async () => {
  const { wrapper } = await mountSigning()
  const username = wrapper.get<HTMLInputElement>('input[name="username"]')
  const password = wrapper.get('input[name="password"]')
  const enter = (options: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      ...options,
    })

    username.element.dispatchEvent(event)

    return event.defaultPrevented
  }

  username.element.focus()
  await username.setValue('qa-account')
  expect(enter({ isComposing: true })).toBe(false)
  expect(enter({ ctrlKey: true })).toBe(false)
  expect(document.activeElement).toBe(username.element)
  expect(enter()).toBe(true)
  expect(document.activeElement).toBe(password.element)
  expect(signing).not.toHaveBeenCalled()

  await password.setValue('filled')
  username.element.focus()
  expect(enter()).toBe(false)
  expect(document.activeElement).toBe(username.element)
})

it('focuses the first invalid field and reports Caps Lock only while entering a password', async () => {
  const { wrapper } = await mountSigning()
  const password = wrapper.get('input[name="password"]')

  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(document.activeElement).toBe(
    wrapper.get('input[name="username"]').element,
  )
  await wrapper.get('input[name="username"]').setValue('qa-account')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(document.activeElement).toBe(password.element)
  expect(signing).not.toHaveBeenCalled()
  const event = new KeyboardEvent('keydown', { bubbles: true, key: 'A' })

  vi.spyOn(event, 'getModifierState').mockImplementation(
    (key) => key === 'CapsLock',
  )
  password.element.dispatchEvent(event)
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toBe('CapsLock')
  await password.trigger('blur')
  expect(wrapper.text()).not.toContain('CapsLock')
})

it.each([
  [401, 'invalidCredentials', 'SignInError'],
  [429, 'rateLimit', 'RateLimit'],
  [503, 'requestFailed', 'SignInUnavailable'],
] as const)(
  'retains the draft on HTTP %i and clears the notice when corrected',
  async (code, key, notice) => {
    const { wrapper } = await mountSigning()

    signing.mockRejectedValueOnce(
      new AdminApiError(code, key, 'internal details'),
    )
    const password = wrapper.get('input[name="password"]')

    await wrapper.get('input[name="username"]').setValue('qa-account')
    await password.setValue('first')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe(notice)
    expect(wrapper.text()).not.toContain('internal details')
    expect(password.element).toHaveProperty('value', 'first')
    await password.setValue('second')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(announceSession).toHaveBeenCalledOnce()
  },
)

it('keeps demo credentials out of the form, prevents duplicate attempts and recovers from route load failure', async () => {
  const { wrapper, router } = await mountSigning(true)
  const name = wrapper.get('input[name="username"]')
  const password = wrapper.get('input[name="password"]')

  await name.setValue('my-draft')
  await password.setValue('my-draft-password')
  const pending = Promise.withResolvers<void>()

  signing.mockReturnValueOnce(pending.promise)
  loadRoutes.mockRejectedValueOnce(new Error('routes unavailable'))
  await wrapper.get('fieldset button').trigger('click')
  await wrapper.get('form').trigger('submit')
  expect(
    wrapper.get('button[type="submit"]').attributes('disabled'),
  ).toBeDefined()
  expect(wrapper.get('fieldset button').attributes('aria-busy')).toBe('true')
  expect(wrapper.findAll('button[aria-busy="true"]')).toHaveLength(1)
  expect(wrapper.findAll('fieldset button[disabled]')).toHaveLength(2)
  expect(signing).toHaveBeenCalledExactlyOnceWith({
    name: 'user001',
    pwd: '123456',
  })
  expect(name.element).toHaveProperty('value', 'my-draft')
  expect(password.element).toHaveProperty('value', 'my-draft-password')
  pending.resolve()
  await flushPromises()
  expect(clearSigningCallback).toHaveBeenCalledOnce()
  expect(wrapper.get('[role="alert"]').text()).toBe('RouteLoadError')
  expect(wrapper.findAll('button[disabled]')).toHaveLength(0)
  expect(wrapper.find('button[aria-busy="true"]').exists()).toBe(false)
  expect(announceSession).not.toHaveBeenCalled()
  expect(router.currentRoute.value.path).toBe('/')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(signing).toHaveBeenLastCalledWith({
    name: 'my-draft',
    pwd: 'my-draft-password',
  })
  expect(router.currentRoute.value.path).toBe('/welcome')
})
