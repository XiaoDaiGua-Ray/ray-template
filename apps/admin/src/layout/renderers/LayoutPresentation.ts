import type { Component, ComponentPublicInstance, PropType } from 'vue'
import LayoutPreparation, { isAsyncLayout } from './LayoutPreparation'

// Vue 跳过已卸载分支的错误钩子，迟到的加载错误由仍在挂载的宿主识别。
const abandoned = new WeakSet<ComponentPublicInstance>()

export function ignoreAbandonedLayoutErrors() {
  onErrorCaptured((_error, source) => {
    for (let owner = source; owner; owner = owner.$parent) {
      if (abandoned.has(owner)) return false
    }
  })
}

export default defineComponent({
  name: 'LayoutPresentation',
  props: {
    renderer: {
      type: [Object, Function] as PropType<Component>,
      required: true,
    },
    prepare: Boolean,
    onReady: { type: Function as PropType<() => void>, required: true },
    onFailure: {
      type: Function as PropType<(error: unknown) => void>,
      required: true,
    },
  },
  setup(props) {
    const owner = getCurrentInstance()!.proxy!
    let mounted = false

    onBeforeUnmount(() => {
      if (!mounted) abandoned.add(owner)
    })

    onErrorCaptured((error) => {
      // 首次装配失败由宿主回退；已挂载后的事件错误沿用应用错误处理。
      if (mounted) return

      props.onFailure(error)

      return false
    })

    const ready = () => {
      mounted = true
      props.onReady()
    }

    const renderer = props.renderer

    if (props.prepare && isAsyncLayout(renderer))
      return () => h(LayoutPreparation, { renderer, onReady: ready })

    return () =>
      h(props.renderer, {
        onVnodeMounted: () => {
          // Vue 将相同的 vnode 挂载钩子转发给非 Suspense 加载占位及最终组件。
          if (
            '__asyncResolved' in props.renderer &&
            !props.renderer.__asyncResolved
          )
            return

          ready()
        },
      })
  },
})
