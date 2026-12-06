import type { Component, PropType, RenderFunction } from 'vue'

type AsyncLayout = Component & {
  __asyncResolved?: Component
  setup: () => RenderFunction | Promise<RenderFunction>
}

export function isAsyncLayout(renderer: Component): renderer is AsyncLayout {
  return (
    '__asyncLoader' in renderer &&
    typeof renderer.__asyncLoader === 'function' &&
    'setup' in renderer &&
    typeof renderer.setup === 'function'
  )
}

export default defineComponent({
  name: 'LayoutPreparation',
  props: {
    renderer: { type: Object as PropType<AsyncLayout>, required: true },
    onReady: { type: Function as PropType<() => void>, required: true },
  },
  setup({ renderer, onReady }) {
    // 沿用 Vue 异步包装器的超时与错误处理。只读取渲染状态，正式切换时才挂载布局。
    const observe = (render: RenderFunction) => () => {
      render()

      return renderer.__asyncResolved
        ? h('span', { hidden: true, onVnodeMounted: onReady })
        : null
    }
    const render = renderer.setup()

    return typeof render === 'function' ? observe(render) : render.then(observe)
  },
})
