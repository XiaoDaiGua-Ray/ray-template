import { LAYOUT_CONTENT_REF } from '@/app-config'
import { useI18n, useMaximize } from '@/hooks'
import { useRuntimeGetters, useSettingGetters } from '@/store'
import { AdminShell } from '@ray-template/admin-shell'
import type { PropType, VNode } from 'vue'
import ContentLoading from '../default/ContentWrapper/ContentLoading'
import { layoutFrameKey, layoutHostKey } from '../host-context'
import LayoutPresentation from '../renderers/LayoutPresentation'
import LayoutOutlet from './LayoutOutlet'
import OutletTarget from './OutletTarget'

// ref、指令、过渡与作用域样式依赖原节点上的 DOM 绑定。
function hasDomBindings(node: VNode) {
  return !!(node.ref || node.dirs || node.transition || node.scopeId)
}

export default defineComponent({
  name: 'LayoutFrame',
  inheritAttrs: false,
  props: {
    sidebarPlacement: {
      type: String as PropType<'left' | 'right'>,
      default: 'left',
    },
    wideHeader: Boolean,
    embedded: Boolean,
  },
  setup(props, { attrs, slots }) {
    const instance = getCurrentInstance()!
    const ancestor = instance.parent
    // 渲染器的局部 provide 应继续由原组件树传递。
    const inheritsHostProviders =
      !!ancestor &&
      'provides' in ancestor &&
      !!ancestor.provides &&
      typeof ancestor.provides === 'object' &&
      Object.hasOwn(ancestor.provides, layoutHostKey)

    provide(layoutFrameKey, true)
    const { getLayoutConfig, getMenuTagSwitch, getCopyrightSwitch } =
      useSettingGetters()
    const {
      globalMainLayoutLoad,
      layoutContentSpinning,
      layoutContentMaximize,
      layoutContentMaximizeStyle,
    } = useRuntimeGetters()
    const host = inject(layoutHostKey)
    const { maximize } = useMaximize()
    const { t } = useI18n('layout')

    const marker = useTemplateRef<HTMLElement>('marker')
    const inline = ref(false)
    const sharedVNode = shallowRef<VNode>()
    const sharedRenderer = () => sharedVNode.value!
    const release = () => {
      if (host?.sharedFrame.value === sharedRenderer)
        host.sharedFrame.value = void 0
    }
    const placeFrame = () => {
      const element = marker.value

      if (!host || !element) {
        release()

        return
      }

      // Fragment 可能有多个顶层区域；只有单一根节点可提升，避免吞掉兄弟出口。
      let owner = ancestor

      while (owner && owner.type !== LayoutPresentation) owner = owner.parent

      if (
        element.parentElement === host.frameRoot.value &&
        owner?.subTree.el === element &&
        (!host.sharedFrame.value || host.sharedFrame.value === sharedRenderer)
      )
        host.sharedFrame.value = sharedRenderer
      else {
        inline.value = true
        release()
      }
    }

    onMounted(placeFrame)
    onUpdated(placeFrame)
    onBeforeUnmount(release)

    const renderShell = (content: (() => VNode | VNode[]) | undefined) => {
      const overrides = host?.slots
      const footer =
        slots.footer && getCopyrightSwitch.value
          ? (overrides?.footer ?? slots.footer)
          : void 0

      return (
        <AdminShell
          {...attrs}
          class={[attrs.class, props.embedded && 'r-layout-embedded']}
          layout={getLayoutConfig.value}
          sidebarPlacement={slots.sidebar ? props.sidebarPlacement : 'none'}
          wideHeader={props.wideHeader}
          showTabs={!!slots.tabs && getMenuTagSwitch.value}
          showFooter={!!slots.bottom || !!footer}
          busy={
            !overrides?.default &&
            (!globalMainLayoutLoad.value || layoutContentSpinning.value)
          }
          maximized={layoutContentMaximize.value}
          maximizedStyle={layoutContentMaximizeStyle.value}
          contentRef={LAYOUT_CONTENT_REF}
          restoreOnUnmount={false}
          restore={() => maximize(false)}
          skipContentLabel={t('skipToContent')}
          restoreLabel={t('restore')}
        >
          {{
            header: overrides?.header ?? slots.header,
            sidebar: overrides?.sidebar ?? slots.sidebar,
            tabs: overrides?.tabs ?? slots.tabs,
            footer: () => [slots.bottom?.(), footer?.()],
            default: content ?? (() => <OutletTarget />),
            loading: overrides?.default ? void 0 : () => <ContentLoading />,
          }}
        </AdminShell>
      )
    }

    return () => {
      if (
        !host ||
        props.embedded ||
        inline.value ||
        !inheritsHostProviders ||
        hasDomBindings(instance.vnode)
      )
        return renderShell(slots.default)

      const children = slots.default?.()
      const child = children?.length === 1 ? children[0] : void 0

      if (
        children &&
        (child?.type !== LayoutOutlet || child.props || hasDomBindings(child))
      )
        return renderShell(() => children)

      // 只有宿主的直接子节点能复用滚动容器；带原生外层的布局保留自身位置。
      sharedVNode.value = renderShell(void 0)

      return <span ref="marker" hidden aria-hidden="true" />
    }
  },
})
