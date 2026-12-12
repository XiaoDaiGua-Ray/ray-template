import { resolve } from 'node:path'
import { RModal } from '@ray-template/ui/modal'
import { mount } from '@vue/test-utils'
import type { Window as HappyWindow } from 'happy-dom'
import { compile } from 'sass'
import { h } from 'vue'

describe('RModal', () => {
  const style = document.createElement('style')
  const viewport = document.defaultView as unknown as HappyWindow
  const width = viewport.innerWidth

  beforeAll(() => {
    viewport.happyDOM.setViewport({ width: 390 })
    style.textContent = compile(
      resolve('packages/ui/src/RModal/src/index.scss'),
    ).css
    document.head.append(style)
  })

  afterAll(() => {
    style.remove()
    viewport.happyDOM.setViewport({ width })
  })

  it('constrains the default width and forwards the enter event to the owner', async () => {
    const onAfterEnter = vi.fn()
    const wrapper = mount(RModal, {
      props: { show: false, onAfterEnter },
      global: { stubs: { transition: false } },
      slots: { default: () => h('div', 'Hello World') },
    })

    try {
      await wrapper.setProps({ show: true })
      const modal = document.querySelector<HTMLElement>('.r-modal')!

      await vi.waitFor(() => expect(onAfterEnter).toHaveBeenCalled())
      expect(onAfterEnter.mock.calls[0][0]).toBe(modal)
      expect(getComputedStyle(modal).width).toBe('600px')
      expect(getComputedStyle(modal).maxWidth).toBe('calc(390px - 32px)')
    } finally {
      wrapper.unmount()
    }
  })

  it('keeps card sizing responsive until fullscreen is requested', async () => {
    const wrapper = mount(RModal, {
      props: { show: true, preset: 'card', cardWidth: 960 },
      slots: { default: 'Report' },
    })

    try {
      const modal = document.querySelector<HTMLElement>('.r-modal.n-card')!

      expect(getComputedStyle(modal).width).toBe('960px')
      expect(getComputedStyle(modal).maxWidth).toBe('calc(390px - 32px)')
      await wrapper.setProps({ fullscreen: true })
      expect(getComputedStyle(modal).maxWidth).not.toBe('calc(390px - 32px)')
      expect(getComputedStyle(modal).inlineSize).toBe('100%')
      await wrapper.setProps({ fullscreen: false, cardWidth: '32rem' })
      expect(modal.style.getPropertyValue('--r-modal-card-width')).toBe('32rem')
      expect(getComputedStyle(modal).maxWidth).toBe('calc(390px - 32px)')
    } finally {
      wrapper.unmount()
    }
  })

  it('respects an explicit max-width override', () => {
    const wrapper = mount(RModal, {
      props: { show: true, preset: 'card' },
      attrs: { style: { maxWidth: '90vw' } },
    })

    try {
      const modal = document.querySelector<HTMLElement>('.r-modal.n-card')!

      expect(modal.style.maxWidth).toBe('90vw')
    } finally {
      wrapper.unmount()
    }
  })
})
