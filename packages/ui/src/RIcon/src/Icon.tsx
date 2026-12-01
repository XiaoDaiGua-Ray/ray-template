import { computed, defineComponent, onMounted, shallowRef, watch } from 'vue'
import './index.scss'
import { completeSize } from '@ray-template/composables/element'
import { call } from '@ray-template/composables/vue'
import type { loadIconAsset } from '@ray-template/icons/load-asset'
import { useUiServices } from '../../services'
import props from './props'

export default defineComponent({
  name: 'RIcon',
  props,
  setup(props) {
    const { iconUrl } = useUiServices()
    const symbolId = computed(() => iconUrl?.(props.name, props.prefix))
    const asset = shallowRef<Awaited<ReturnType<typeof loadIconAsset>>>()

    if (!iconUrl) {
      onMounted(() => {
        watch(
          () => props.name,
          async (name, _, onCleanup) => {
            let active = true

            onCleanup(() => {
              active = false
            })
            asset.value = void 0
            const { loadIconAsset } =
              await import('@ray-template/icons/load-asset')

            if (!active) return

            const next = await loadIconAsset(name)

            if (active) asset.value = next
          },
          { immediate: true },
        )
      })
    }

    const cssVars = computed(() => {
      const cssVar = {
        '--r-icon-width': props.width
          ? completeSize(props.width)
          : completeSize(props.size),
        '--r-icon-height': props.height
          ? completeSize(props.height)
          : completeSize(props.size),
        '--r-icon-depth': props.depth,
        '--r-icon-cursor': props.cursor,
        '--r-icon-color': props.color,
      }

      return cssVar
    })

    const iconClick = (e: MouseEvent) => {
      const { onClick } = props

      if (onClick) {
        call(onClick, e)
      }
    }

    return {
      symbolId,
      asset,
      cssVars,
      iconClick,
    }
  },
  render() {
    const svgAttrs = { RIconAttribute: 'r-icon', 'aria-hidden': true }

    return (
      <span
        class={['r-icon', this.customClassName]}
        style={[this.cssVars]}
        onClick={this.iconClick}
      >
        {this.asset ? (
          <svg
            {...svgAttrs}
            viewBox={this.asset.viewBox}
            fill={this.color}
            {...this.asset.paint}
            innerHTML={this.asset.body}
          />
        ) : (
          <svg {...svgAttrs} fill={this.color}>
            {this.symbolId && <use href={this.symbolId} fill={this.color} />}
          </svg>
        )}
      </span>
    )
  },
})
