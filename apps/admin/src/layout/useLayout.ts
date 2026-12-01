import {
  useSettingActions,
  useSettingGetters,
} from '@/store/hooks/useSettingStore'
import { defineStore, storeToRefs } from 'pinia'
import { computed, shallowReactive, watch } from 'vue'
import sideLayout from './definitions/side.layout'
import { discoveredLayouts, layoutEntry } from './discovery'
import type { LayoutDefinition } from './types'

const layoutStore = defineStore('workspace-layouts', () => {
  const manual = shallowReactive(new Map<string, LayoutDefinition>())
  const definitions = computed(
    () => new Map([...discoveredLayouts.value, ...manual]),
  )

  if (import.meta.hot) {
    watch(discoveredLayouts, (current, previous) => {
      for (const id of manual.keys()) {
        if (current.has(id) && !previous.has(id))
          console.error(
            `[useLayout] Ignoring discovered duplicate of registered layout "${id}"`,
          )
      }
    })
  }

  const { getCustomLayoutId, getLayoutConfig } = useSettingGetters()
  const { selectLayout } = useSettingActions()

  /**
   *
   * @param definition 布局标识、名称和 Vue 组件
   *
   * @description
   * 注册到当前应用实例。显式注册忽略自动发现开关，切换时仍检查 selectable。
   *
   * @throws 布局定义无效或 ID 已被注册。
   */
  const registerLayout = (definition: LayoutDefinition) => {
    const entry = layoutEntry(definition)

    if (definitions.value.has(entry.id))
      throw new Error(`Duplicate layout ID "${entry.id}"`)

    manual.set(entry.id, entry)
  }

  const layouts = computed(() => Object.freeze([...definitions.value.values()]))
  const selectedLayoutId = computed(
    () => getCustomLayoutId.value ?? getLayoutConfig.value.mode,
  )
  const activeLayout = computed<LayoutDefinition>((previous) => {
    const selected = definitions.value.get(selectedLayoutId.value)

    // 当前布局可以继续使用；刷新恢复及进入另一布局都需要允许切换。
    if (
      selected &&
      (selected.selectable !== false || selected.id === previous?.id)
    )
      return selected

    return (
      layouts.value.find((layout) => layout.selectable !== false) ?? sideLayout
    )
  })
  const activeLayoutId = computed(() => activeLayout.value.id)

  /**
   *
   * @param id 已注册的布局标识
   * @returns 成功选中时返回 true；未知或已关闭的布局保留当前偏好。
   */
  const updateLayout = (id: string) => {
    const layout = definitions.value.get(id)

    if (!layout || layout.selectable === false) return false

    selectLayout(id, layout.fallbackMode ?? 'side')

    return true
  }

  return {
    layouts,
    selectedLayoutId,
    activeLayout,
    activeLayoutId,
    registerLayout,
    updateLayout,
  }
})

/**
 *
 * @description
 * 获取当前 Pinia 实例的工作区布局。首次调用时按文件约定收集布局定义。
 */
export function useLayout() {
  const store = layoutStore()
  const { layouts, selectedLayoutId, activeLayout, activeLayoutId } =
    storeToRefs(store)

  return {
    layouts,
    selectedLayoutId,
    activeLayout,
    activeLayoutId,
    registerLayout: store.registerLayout,
    updateLayout: store.updateLayout,
  }
}
