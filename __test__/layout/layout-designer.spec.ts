import { generateLayoutSource, layoutWriteEndpoint } from '@/layout/designer'
import { flushPromises, mount } from '@vue/test-utils'

vi.mock('@/hooks/template/useI18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: { row?: number }) =>
      typeof params?.row === 'number' ? `${key} ${params.row}` : key,
  }),
}))
vi.mock('@/layout/useLayout', () => ({
  useLayout: () => ({ layouts: { value: [{ id: 'side' }] } }),
}))

async function mountDesigner(writer: boolean) {
  vi.stubGlobal('__LAYOUT_PROJECT_WRITER__', writer)
  vi.resetModules()
  const { default: Designer } =
    await import('@/views/demo/layout-lab/LayoutDesigner')

  return mount(Designer, { global: { stubs: { teleport: true } } })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('posts the edited visual design on the local development server and blocks duplicate IDs', async () => {
  const post = vi.fn().mockResolvedValue(new Response(null, { status: 201 }))

  vi.stubGlobal('fetch', post)
  const wrapper = await mountDesigner(true)

  try {
    const button = wrapper.get('.layout-designer__project button')

    expect(button.text()).toBe('generate')
    const id = wrapper.get('input[aria-label="id"]')

    await id.setValue('side')
    expect(button.attributes('disabled')).toBeDefined()
    await id.setValue('con')
    expect(wrapper.text()).toContain('reservedId')
    expect(button.attributes('disabled')).toBeDefined()
    await id.setValue('lab-demo')
    const palette = (name: string) => wrapper.get(`[data-palette="${name}"]`)
    const tile = (name: string) => wrapper.get(`[data-tile="${name}"]`)
    const action = (label: string) => {
      const control = wrapper
        .findAll('.layout-designer__inspector button')
        .find((item) => item.text() === label)

      expect.assert(control)

      return control
    }
    const selectRow = async (label: string) => {
      const select = wrapper.getComponent({ name: 'Select' })

      await select.get('.n-base-selection').trigger('click')
      const option = select
        .findAll('.n-base-select-option')
        .find((item) => item.text() === label)

      expect.assert(option)
      await option.trigger('click')
    }

    expect(wrapper.find('[data-tile]').exists()).toBe(false)
    expect(wrapper.find('.layout-designer__outlet').exists()).toBe(true)
    await palette('actions').trigger('click')
    await palette('tabs').trigger('click')
    await action('rowUp').trigger('click')
    expect(
      wrapper
        .findAll('[data-region="rows"] [data-tile]')
        .map((item) => item.text()),
    ).toEqual(['tabs', 'actions'])
    await tile('actions').trigger('click')
    await selectRow('topRow 1')
    await action('left').trigger('click')
    await selectRow('topRow 1')
    await action('rowDown').trigger('click')
    expect(
      wrapper
        .findAll('[data-region="bottomRows"] [data-tile]')
        .map((item) => item.text()),
    ).toEqual(['actions', 'tabs'])
    await action('rowUp').trigger('click')
    await palette('navigation').trigger('click')
    await wrapper
      .get('[data-region="bottomRows"] .layout-designer__new-row')
      .trigger('click')
    await palette('sidebar').trigger('click')
    await action('sidebarRight').trigger('click')
    await palette('footer').trigger('click')
    await action('remove').trigger('click')
    expect(wrapper.find('[data-tile="footer"]').exists()).toBe(false)
    await palette('footer').trigger('click')
    expect(tile('sidebar').element.previousElementSibling).toBe(
      wrapper.get('.layout-designer__viewer').element,
    )
    expect(tile('footer').element.parentElement).toBe(
      wrapper.get('.layout-designer__viewer').element,
    )
    const transfer = { setData: vi.fn(), effectAllowed: '' }

    const newRows = wrapper
      .findAll('.layout-designer__new-row')
      .map((item) => item.element)
    const destination = tile('navigation').element

    expect(newRows).toHaveLength(2)
    await palette('breadcrumb').trigger('dragstart', { dataTransfer: transfer })
    expect(
      wrapper
        .findAll('.layout-designer__new-row')
        .every((item, index) => item.element === newRows[index]),
    ).toBe(true)
    expect(tile('navigation').element).toBe(destination)
    await tile('navigation').trigger('drop', {
      dataTransfer: transfer,
      clientX: -10,
    })
    expect(
      wrapper
        .findAll('[data-region="bottomRows"] [data-tile]')
        .map((item) => item.text()),
    ).toEqual(['breadcrumb', 'navigation'])
    await button.trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledTimes(1)
    const [endpoint, request] = post.mock.calls[0]

    expect(endpoint).toBe(layoutWriteEndpoint)
    expect(request.method).toBe('POST')
    expect(request.headers['X-Ray-Layout-Write']).toBe('1')
    expect(JSON.parse(request.body)).toMatchObject({
      id: 'lab-demo',
      rows: [['actions', 'tabs']],
      bottomRows: [['breadcrumb', 'navigation']],
      sidebar: 'right',
      footer: true,
    })
    expect(
      wrapper.get('.layout-designer__project [role="status"]').text(),
    ).toBe('written')
  } finally {
    wrapper.unmount()
  }
})

it.each([
  { writer: false, embedded: false, development: true },
  { writer: true, embedded: false, development: false },
  { writer: true, embedded: true, development: true },
])(
  'downloads without requesting a project write for writer=$writer, development=$development, embedded=$embedded',
  async ({ writer, embedded, development }) => {
    vi.stubEnv('DEV', development)

    if (embedded) vi.stubGlobal('top', {})

    const post = vi.fn()

    vi.stubGlobal('fetch', post)
    const blobUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:layout-sample')
    let filename = ''

    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      filename = this.download
    })
    const wrapper = await mountDesigner(writer)

    try {
      const button = wrapper.get('.layout-designer__project button')

      expect(button.text()).toBe('download')
      await button.trigger('click')
      expect(filename).toBe('my-workspace.layout.tsx')
      const [blob] = blobUrl.mock.calls[0]

      expect.assert(blob instanceof Blob)
      expect(await blob.text()).toBe(
        generateLayoutSource({
          id: 'my-workspace',
          label: 'defaultName',
          selectable: true,
          rows: [],
        }),
      )
      expect(post).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  },
)
