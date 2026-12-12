import LockScreen from '@/app-components/app/AppLockScreen/components/LockScreen'
import UnlockScreen from '@/app-components/app/AppLockScreen/components/UnlockScreen'
import { APP_CATCH_KEY } from '@/app-config'
import * as cache from '@/utils/cache'
import { flushPromises, mount } from '@vue/test-utils'
import { onTestFinished } from 'vitest'
import { ref } from 'vue'

const { setLocked, updateSettingState, logout } = vi.hoisted(() => ({
  setLocked: vi.fn(),
  updateSettingState: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('@/store', () => ({
  useSigningGetters: () => ({ getSigningCallback: ref({ name: 'Tester' }) }),
  useSigningActions: () => ({ logout }),
  useSettingActions: () => ({ updateSettingState }),
  useSettingGetters: () => ({ getLocaleLanguage: ref('en-US') }),
  useLockScreenActions: () => ({ setLocked }),
  useLockScreenGetters: () => ({ getLocked: ref(true) }),
}))
vi.mock('@/hooks', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

const key = APP_CATCH_KEY.appLockScreenPasswordKey

function render(screen: typeof LockScreen | typeof UnlockScreen) {
  const wrapper = mount(screen, {
    attachTo: document.body,
    global: {
      stubs: { RIcon: true, AccountAvatar: true, AppAccessHeader: true },
    },
  })

  onTestFinished(() => wrapper.unmount())
  const input = wrapper.get('input')
  const submit = async (value: string) => {
    await input.setValue(value)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  return { wrapper, input, submit }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  localStorage.removeItem(key)
})

it('validates setup on submit and locks only after the password is stored', async () => {
  const { wrapper, input, submit } = render(LockScreen)

  await input.setValue('abc')
  expect(wrapper.text()).not.toContain('passwordRule')
  await submit('abc')
  expect(wrapper.get('[role=alert]').text()).toBe('passwordRule')
  expect(setLocked).not.toHaveBeenCalled()
  const save = vi.spyOn(cache, 'setStorage').mockImplementationOnce(() => {})

  await submit('fixture')
  expect(wrapper.get('[role=alert]').text()).toBe('storageFailed')
  expect(setLocked).not.toHaveBeenCalled()
  const reveal = wrapper.get('button[aria-label=showPassword]')

  expect(reveal.attributes('type')).toBe('button')
  expect(reveal.attributes('aria-controls')).toBe(input.attributes('id'))
  await reveal.trigger('click')
  expect(input.attributes('type')).toBe('text')
  expect(setLocked).not.toHaveBeenCalled()
  await wrapper.get('[aria-label=hidePassword]').trigger('click')
  expect(input.attributes('type')).toBe('password')
  await submit('fixture')
  expect(save).toHaveBeenCalledTimes(2)
  expect(setLocked).toHaveBeenCalledExactlyOnceWith(true)
  expect(updateSettingState).toHaveBeenCalledExactlyOnceWith(
    'lockScreenSwitch',
    false,
  )
  expect(localStorage.getItem(key)).toBeTruthy()
  expect(input.element.value).toBe('')
})

it('does not lock or store anything when setup is cancelled', async () => {
  const { input, wrapper } = render(LockScreen)

  await input.setValue('fixture')
  await wrapper.get('.screen-lock__actions button').trigger('click')
  expect(updateSettingState).toHaveBeenCalledExactlyOnceWith(
    'lockScreenSwitch',
    false,
  )
  expect(setLocked).not.toHaveBeenCalled()
  expect(localStorage.getItem(key)).toBeNull()
})

it('keeps the screen locked when the password is wrong or sign-out fails and lets the user retry', async () => {
  const create = vi.fn()
  const error = vi.fn()

  vi.stubGlobal('$dialog', { create })
  vi.stubGlobal('$message', { error })
  const setup = render(LockScreen)

  await setup.submit('fixture')
  setup.wrapper.unmount()
  setLocked.mockClear()
  const { wrapper, input, submit } = render(UnlockScreen)

  expect(document.title).toBe('locked')
  expect(input.attributes('type')).toBe('password')
  expect(wrapper.find('button[aria-label=showPassword]').exists()).toBe(false)
  await submit('incorrect')
  expect(wrapper.get('[role=alert]').text()).toBe('wrongPassword')
  expect(document.activeElement).toBe(input.element)
  expect(setLocked).not.toHaveBeenCalled()
  await wrapper.get('.screen-lock__switch').trigger('click')
  expect(logout).not.toHaveBeenCalled()
  logout.mockRejectedValueOnce(new Error('offline'))
  expect(await create.mock.calls[0]![0].onPositiveClick()).toBe(false)
  expect(error).toHaveBeenCalledWith('signOutFailed')
  expect(localStorage.getItem(key)).toBeTruthy()
  expect(setLocked).not.toHaveBeenCalled()
  await submit('fixture')
  expect(setLocked).toHaveBeenCalledExactlyOnceWith(false)
  expect(localStorage.getItem(key)).toBeNull()
})

it('offers sign-in when the saved password is unavailable', async () => {
  const { wrapper, submit } = render(UnlockScreen)

  await submit('fixture')
  expect(wrapper.get('[role=alert]').text()).toBe('passwordChanged')
  expect(wrapper.get('.screen-lock__switch').text()).toBe('backToSignIn')
  expect(setLocked).not.toHaveBeenCalled()
})
