import { layoutHostKey } from '../host-context'

export default defineComponent({
  name: 'LayoutOutletTarget',
  setup() {
    const host = inject(layoutHostKey)

    if (!host)
      throw new Error('LayoutOutlet requires the application layout host.')

    const element = useTemplateRef<HTMLDivElement>('element')

    onMounted(() => host.addOutlet(element.value!))
    onBeforeUnmount(() => host.removeOutlet(element.value!))

    return () => <div ref="element" class="r-layout-outlet" />
  },
})
