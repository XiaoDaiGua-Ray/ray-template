import { useDevice } from '../../apps/admin/src/hooks/web/useDevice'

describe('useDevice', () => {
  const addEventListenerSpy = vi.spyOn(window, 'addEventListener')
  const matchMediaSpy = vi.spyOn(window, 'matchMedia')

  beforeEach(() => {
    addEventListenerSpy.mockClear()
    matchMediaSpy.mockClear()
  })

  afterAll(() => {
    addEventListenerSpy.mockRestore()
    matchMediaSpy.mockRestore()
  })

  it('should be defined', () => {
    expect(useDevice).toBeDefined()
  })

  it('should work', () => {
    const { width, height } = useDevice({
      initialWidth: 100,
      initialHeight: 200,
    })

    expect(width.value).toBe(window.innerWidth)
    expect(height.value).toBe(window.innerHeight)
  })

  it('should exclude scrollbar', () => {
    const { width, height } = useDevice({
      initialWidth: 100,
      initialHeight: 200,
      includeScrollbar: false,
    })

    expect(width.value).toBe(window.document.documentElement.clientWidth)
    expect(height.value).toBe(window.document.documentElement.clientHeight)
  })

  it('sets handler for window resize event', async () => {
    useDevice({
      initialWidth: 100,
      initialHeight: 200,
      listenOrientation: false,
    })

    await nextTick()

    expect(addEventListenerSpy).toHaveBeenCalledOnce()

    const call = addEventListenerSpy.mock.calls[0]

    expect(call[0]).toEqual('resize')
    expect(call[2]).toEqual({
      passive: true,
    })
  })

  it('sets handler for window.matchMedia("(orientation: portrait)") change event', async () => {
    useDevice({
      initialWidth: 100,
      initialHeight: 200,
    })

    await nextTick()

    expect(addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(matchMediaSpy).toHaveBeenCalledTimes(1)

    const call = matchMediaSpy.mock.calls[0]

    expect(call[0]).toEqual('(orientation: portrait)')
  })

  it('should update width and height on window resize', async () => {
    const { width, height } = useDevice({
      initialWidth: 100,
      initialHeight: 200,
    })

    window.innerWidth = 300
    window.innerHeight = 400

    window.dispatchEvent(new Event('resize'))

    await nextTick()

    expect(width.value).toBe(300)
    expect(height.value).toBe(400)
  })

  it('should update isTabletOrSmaller on window resize', async () => {
    const { isTabletOrSmaller } = useDevice()

    window.innerWidth = 300

    window.dispatchEvent(new Event('resize'))

    await nextTick()

    expect(isTabletOrSmaller.value).toBe(true)
  })

  it('shares default listeners until the last scope stops, keeping state and custom options separate', async () => {
    const first = effectScope()
    const second = effectScope()
    const custom = effectScope()
    const before = window.innerWidth
    const remove = vi.spyOn(window, 'removeEventListener')
    const observer = vi.fn()

    try {
      window.innerWidth = 700
      const a = first.run(() => useDevice())!
      const b = second.run(() => useDevice({ media: 600, observer }))!

      await nextTick()
      const listeners = () =>
        addEventListenerSpy.mock.calls.filter(([type]) => type === 'resize')

      expect(listeners()).toHaveLength(1)
      expect(matchMediaSpy).toHaveBeenCalledOnce()
      expect(a.isTabletOrSmaller.value).toBe(true)
      expect(b.isTabletOrSmaller.value).toBe(false)
      a.width.value = 400
      expect(b.width.value).toBe(700)

      const c = custom.run(() => useDevice({ includeScrollbar: false }))!

      await nextTick()
      expect(listeners()).toHaveLength(2)
      expect(c.width.value).toBe(document.documentElement.clientWidth)
      const handler = listeners()[0][1]

      first.stop()
      expect(remove.mock.calls.some(([, fn]) => fn === handler)).toBe(false)
      window.innerWidth = 500
      window.dispatchEvent(new Event('resize'))
      await nextTick()
      expect(a.width.value).toBe(400)
      expect(b.width.value).toBe(500)
      expect(observer).toHaveBeenLastCalledWith(true, {
        width: 500,
        height: window.innerHeight,
      })
      second.stop()
      expect(remove.mock.calls.some(([, fn]) => fn === handler)).toBe(true)
    } finally {
      first.stop()
      second.stop()
      custom.stop()
      remove.mockRestore()
      window.innerWidth = before
    }
  })
})

it('observes changes at the custom breakpoint and stops after scope disposal', async () => {
  const before = window.innerWidth
  const scope = effectScope()
  const unrelated = ref(0)
  const observer = vi.fn(() => unrelated.value)

  window.innerWidth = 640

  try {
    const state = scope.run(() => useDevice({ media: 640, observer }))!

    await nextTick()
    expect(state.isTabletOrSmaller.value).toBe(true)
    expect(observer).toHaveBeenLastCalledWith(true, {
      width: 640,
      height: window.innerHeight,
    })
    observer.mockClear()
    unrelated.value += 1
    await nextTick()
    expect(observer).not.toHaveBeenCalled()
    window.innerWidth = 641
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(state.isTabletOrSmaller.value).toBe(false)

    scope.stop()
    observer.mockClear()
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(observer).not.toHaveBeenCalled()
  } finally {
    scope.stop()
    window.innerWidth = before
  }
})
