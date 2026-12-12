import { watch } from 'vue'
import {
  hasClass,
  removeClass,
  removeStyle,
  setClass,
  setStyle,
} from '../../apps/admin/src/utils/element'
import createRefElement from '../utils/createRefElement'

vi.mock('vue', async (importOriginal) => {
  const vue = await importOriginal<typeof import('vue')>()

  return { ...vue, watch: vi.fn(vue.watch) }
})

describe('setStyle', () => {
  const div = document.createElement('div')
  const removeKeys = ['width', 'height']
  const wrapper = createRefElement()

  document.body.appendChild(div)

  it('should be defined', () => {
    expect(setStyle).toBeDefined()
  })

  it('should set style', () => {
    removeStyle(div, removeKeys)

    setStyle(div, {
      width: '100px',
      height: '100px',
    })

    expect(div.style.width).toBe('100px')
    expect(div.style.height).toBe('100px')
  })

  it('should set style with string', () => {
    removeStyle(div, removeKeys)

    setStyle(div, 'width: 100px; height: 100px;')

    expect(div.style.width).toBe('100px')
    expect(div.style.height).toBe('100px')
  })

  it('should set style with string array', () => {
    removeStyle(div, removeKeys)

    setStyle(div, ['width: 100px', 'height: 100px'])

    expect(div.style.width).toBe('100px')
    expect(div.style.height).toBe('100px')
  })

  it('should set style with css variable', () => {
    removeStyle(div, ['--width', '--height'])

    setStyle(div, {
      '--width': '100px',
      '--height': '100px',
    })

    expect(div.style.getPropertyValue('--width')).toBe('100px')
    expect(div.style.getPropertyValue('--height')).toBe('100px')
  })

  it('should set style to ref element', () => {
    const element = wrapper.vm.domRef as HTMLElement
    const style = element.style

    removeStyle(element, removeKeys)

    setStyle(element, {
      width: '100px',
      height: '100px',
    })

    expect(style.width).toBe('100px')
    expect(style.height).toBe('100px')
  })
})

it('keeps existing styles, parses complete CSS values, and removes camelCase names', () => {
  const element = document.createElement('div')

  element.style.color = 'red'
  setStyle(element, { zIndex: 3, '--Token': 'large' })
  expect(element.style.zIndex).toBe('3')
  expect(element.style.getPropertyValue('--Token')).toBe('large')
  setStyle(
    element,
    'width: 20px !important; background-image: url("https://example.test/a:b");',
  )
  expect(element.style.color).toBe('red')
  expect(element.style.getPropertyPriority('width')).toBe('important')
  expect(element.style.backgroundImage).toContain('https://example.test/a:b')
  removeStyle(element, ['zIndex', '--Token', 'backgroundImage'])
  expect(element.style.zIndex).toBe('')
  expect(element.style.getPropertyValue('--Token')).toBe('')
  expect(element.style.backgroundImage).toBe('')
})

it('skips watchers for fixed nodes but tracks replacement from a getter until disposal', async () => {
  const watchSpy = vi.mocked(watch).mockClear()
  const scope = effectScope()
  const div = document.createElement('div')
  const target = shallowRef<HTMLElement | null>(div)

  try {
    scope.run(() => {
      setClass(div, 'selected')
      expect(hasClass(div, 'selected').value).toBe(true)
      removeClass(div, 'selected')
      setStyle(div, { height: '100px' })
      removeStyle(div, ['height'])
      expect(watchSpy).not.toHaveBeenCalled()
      setStyle(() => target.value, { width: '25px' })
    })
    expect(watchSpy).toHaveBeenCalledOnce()
    expect(div.style.width).toBe('25px')
    target.value = document.createElement('section')
    await nextTick()
    expect(target.value.style.width).toBe('25px')
    scope.stop()
    target.value = document.createElement('aside')
    await nextTick()
    expect(target.value.style.width).toBe('')
  } finally {
    scope.stop()
  }
})
