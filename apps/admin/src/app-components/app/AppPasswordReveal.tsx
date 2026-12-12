import { RIcon } from '@ray-template/ui/icon'

export default defineComponent({
  name: 'AppPasswordReveal',
  props: {
    controls: { type: String, required: true },
    label: { type: String, required: true },
    visible: Boolean,
  },
  emits: ['update:visible'],
  setup(props, { emit }) {
    return () => (
      <button
        type="button"
        class="access-reveal"
        aria-controls={props.controls}
        aria-label={props.label}
        title={props.label}
        onClick={() => emit('update:visible', !props.visible)}
      >
        <RIcon
          name={props.visible ? 'action/eye-off' : 'action/eye'}
          size={20}
          aria-hidden="true"
        />
      </button>
    )
  },
})
