import { NButton } from 'naive-ui'
import type { PropType } from 'vue'
import { useLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'

export const projectList = { name: 'CurdProjects' }
export const projectCreate = { name: 'CurdProjectCreate' }
export const projectDetail = (id: string) => ({
  name: 'CurdProjectDetail',
  params: { id },
})
export const projectEdit = (id: string) => ({
  name: 'CurdProjectEdit',
  params: { id },
})

export const useProjectReturn = () => {
  const router = useRouter()
  const cameFrom = (target: RouteLocationRaw) =>
    router.options.history.state.back === router.resolve(target).fullPath

  const returnTo = (target: RouteLocationRaw) => {
    if (cameFrom(target)) router.back()
    else void router.replace(target)
  }

  return { cameFrom, returnTo }
}

export const ProjectLink = defineComponent({
  name: 'ProjectLink',
  props: {
    to: { type: Object as PropType<RouteLocationRaw>, required: true },
    id: { type: String, default: void 0 },
    text: Boolean,
    primary: Boolean,
    onFollow: {
      type: Function as PropType<(event: MouseEvent) => void>,
      default: void 0,
    },
  },
  setup(props, { slots }) {
    const { href, navigate } = useLink(props)

    return () => (
      <NButton
        tag="a"
        {...{ id: props.id, href: href.value }}
        text={props.text}
        type={props.primary ? 'primary' : 'default'}
        onClick={(event: MouseEvent) => {
          props.onFollow?.(event)
          void navigate(event)
        }}
      >
        {slots.default?.()}
      </NButton>
    )
  },
})
