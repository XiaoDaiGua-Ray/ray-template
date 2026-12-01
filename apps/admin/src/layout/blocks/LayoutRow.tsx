export default defineComponent({
  name: 'LayoutRow',
  setup(_, { slots }) {
    return () => <div class="r-layout-row">{slots.default?.()}</div>
  },
})
