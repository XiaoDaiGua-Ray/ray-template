import type { LayoutMode, LayoutPreview } from '@ray-template/admin-shell'
import type { Component } from 'vue'

export interface LayoutDefinition {
  readonly id: string
  readonly label: string | Readonly<Record<'zh-CN' | 'en-US', string>>
  readonly component: Component
  /** 渲染器固定以单一 LayoutFrame 为根，沿用宿主的页面容器。 */
  readonly sharedFrame?: boolean
  /** 设置卡片展示的积木、行顺序与侧栏位置。 */
  readonly preview?: LayoutPreview
  /** 用于兼容偏好文件 v1 的内置导航模式，默认使用 side。 */
  readonly fallbackMode?: LayoutMode
  readonly selectable?: boolean
  readonly autoRegister?: boolean
}
