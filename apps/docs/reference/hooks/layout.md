# 布局与滚动 Hooks

<script setup>
import AdminExample from '../../examples/AdminExample.vue'
</script>

本页 API 操作模板默认布局。替换布局内容或侧栏前，先确认[插槽和布局实例](../../guide/layout)仍在预期位置。

## 交互示例

<AdminExample path="/template-hooks" title="内容加载、最大化和滚动" focus="useMaximize,useSpinning,useContentScroll,useSiderScroll" layout />

::: details 查看示例源码
<<< @/../admin/src/views/demo/template-hooks/index.tsx
:::

## useLayout

从 `@/layout/api` 导入，在组件的 `setup()` 中调用。每个应用实例独立管理注册表。

| 成员                             | 用法                                                      |
| -------------------------------- | --------------------------------------------------------- |
| `layouts`                        | 只读的已注册布局列表，包含禁止切换的布局。                |
| `selectedLayoutId`               | 保存的布局 ID，用于恢复选择。                             |
| `activeLayout`、`activeLayoutId` | 当前解析到的桌面布局。窄屏宿主使用完整菜单抽屉。          |
| `registerLayout(definition)`     | 显式注册，重复 ID 或无效定义会抛错。                      |
| `updateLayout(id)`               | 选中可用布局时返回 `true`，未知或关闭的 ID 返回 `false`。 |

布局定义可提供 `preview` 描述设置卡片的缩略图。例如 `{ rows: [['actions']], bottomRows: [['tabs']], sidebar: 'right', footer: true }` 表示顶栏放操作区、内容下方放页面标签，并显示右侧导航和页脚。实验室根据积木组合自动生成这段配置。手写定义省略 `preview` 时，卡片使用 `fallbackMode` 的缩略图，默认使用侧边导航。

参见[布局文件约定与实验室](../../guide/layout#自定义布局与源码生成)。

布局组件可以使用 Vue 的 `defineAsyncComponent`。默认加载期间可以继续操作原页面。新布局挂载后，宿主会确认它提供一个内容出口；加载失败或出口数量有误时，会恢复上一个有效布局。连续切换时，以最后一次选择为准。

内置布局和设计器生成的布局共用主内容区，因此切换时会保留 iframe 的文档和未保存输入。手写布局若需要跨 DOM 容器移动页面，而浏览器缺少原子移动能力，宿主会保留正在使用的内嵌文档，并提示何时应用新布局。

## useMaximize

`useMaximize(defaults?)` 返回 `isLayoutContentMaximized`（`isFullscreen` 是同一状态的别名）、`maximize(full, options?)`、`toggleFullscreen()`。页面、标签菜单和退出按钮共享同一个 Pinia 状态。需要单独放大一个 DOM 元素时，使用 [useElementFullscreen](./browser#useelementfullscreen)。

每次调用的 `options` 覆盖 `defaults`。支持 `zIndex`（默认 999）、`backgroundColor`、`transition`、`scrollToOptions: { left?, top?, behavior? }`，以及 `beforeEnter`、`enter`、`beforeExit`、`exit`。前置回调先执行，完成回调在下一次 Vue 更新后执行，并非 CSS 动画完成事件。进入时可以调整滚动位置。连续切换只执行最新状态的完成回调；切到当前状态时直接返回。

```ts
import { useMaximize } from '@/hooks'

export function useReportLayout() {
  const { isLayoutContentMaximized, maximize } = useMaximize()
  const expand = () => maximize(true, { scrollToOptions: { top: 0 } })
  return { expand, collapse: () => maximize(false), isLayoutContentMaximized }
}
```

## useSpinning

| 返回方法                     | 用途                                                         |
| ---------------------------- | ------------------------------------------------------------ |
| `openSpin()` / `closeSpin()` | 开关布局内容区的加载动画，不改变应用全局 Spin。              |
| `reload(wait?)`              | 重新挂载当前地址的页面，保留其他标签的缓存，缺省等待 800ms。 |
| `reloadWorkspace(wait?)`     | 重新挂载整个内容区，释放所有标签的页面实例。                 |

内容区用细线进度与普通文本提示呈现加载；`openSpin` 持续超过 120ms 才显示，短操作不会闪烁，`reload` 则立即显示。只想表示请求未完成时调用 `openSpin`，并在 `finally` 用 `closeSpin` 关闭。`reload` 会丢失当前页面未持久化的本地状态；多次重载时，Runtime Store 只保留最后一次恢复计时。

```ts
import { useSpinning } from '@/hooks'

export function useLoadWithSpinner() {
  const { openSpin, closeSpin } = useSpinning()
  return async <T>(load: () => Promise<T>) => {
    openSpin()
    try {
      return await load()
    } finally {
      closeSpin()
    }
  }
}
```

## useContentScroll

`useContentScroll()` 直接返回 `scrollTo` 函数。可传 `(x, y?)` 或 `{ top, left, behavior }`，例如 `scrollContent({ top: 0, behavior: 'smooth' })`。调用时读取 `LAYOUT_CONTENT_REF`，所以可以在 `setup` 创建，在事件触发时使用。没有挂载布局实例时不执行。

## useSiderScroll

`useSiderScroll()` 返回同签名的函数，操作 `LAYOUT_SIDER_REF`。顶部模式、未挂载或侧栏已卸载时安全忽略。它滚动侧栏容器，不改变菜单选中项。

```ts
import { useContentScroll, useSiderScroll } from '@/hooks'

export function useScrollShortcuts() {
  const scrollContent = useContentScroll()
  const scrollSider = useSiderScroll()
  return {
    toTop: () => scrollContent(0, 0),
    toMenuTop: () => scrollSider(0, 0),
  }
}
```

源码：[useMaximize](https://github.com/XiaoDaiGua-Ray/ray-template/blob/main/apps/admin/src/hooks/template/useMaximize.ts) · [useSpinning](https://github.com/XiaoDaiGua-Ray/ray-template/blob/main/apps/admin/src/hooks/template/useSpinning.ts) · [useContentScroll](https://github.com/XiaoDaiGua-Ray/ray-template/blob/main/apps/admin/src/hooks/template/useContentScroll.ts) · [useSiderScroll](https://github.com/XiaoDaiGua-Ray/ray-template/blob/main/apps/admin/src/hooks/template/useSiderScroll.ts)
