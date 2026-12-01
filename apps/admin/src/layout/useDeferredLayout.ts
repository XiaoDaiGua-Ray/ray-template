import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import type { Component, ComputedRef } from 'vue'

interface Presentation {
  id: string
  renderer: Component
  shared: boolean
  key: symbol
}

// 开放 Shadow DOM 内的 iframe 也有独立文档；封闭组件可以用属性声明其内嵌内容。
function findEmbeddedDocuments(page: HTMLElement) {
  const roots: (Element | ShadowRoot)[] = [page]
  let found = false

  for (const root of roots) {
    if (root.querySelector('iframe, [data-layout-preserve-embed]')) found = true

    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) roots.push(element.shadowRoot)
    }
  }

  return { found, roots }
}

export function useDeferredLayout(
  requested: ComputedRef<Presentation>,
  page: HTMLElement,
) {
  const presentation = shallowRef(requested.value)
  const same = (a: Presentation, b: Presentation) =>
    a.id === b.id && a.renderer === b.renderer
  const preparing = shallowRef<symbol>()
  const deferred = computed(
    () =>
      preparing.value !== requested.value.key &&
      !same(requested.value, presentation.value),
  )
  let mounted = presentation.value
  let settled: symbol | undefined
  let disposed = false
  let observer: MutationObserver | undefined

  const stopWatching = () => {
    observer?.disconnect()
    observer = void 0
  }

  const needsMoveGuard = (next: Presentation) => {
    const source = page.parentElement

    return (
      source?.isConnected &&
      typeof source.moveBefore !== 'function' &&
      !(source.closest('[data-shared-layout-frame]') && next.shared)
    )
  }
  const observePage = (
    roots: (Element | ShadowRoot)[],
    callback: () => void,
  ) => {
    stopWatching()
    observer = new MutationObserver(callback)

    for (const root of roots)
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-layout-preserve-embed'],
      })
  }

  const reconcile = () => {
    stopWatching()

    if (disposed) return

    const next = requested.value

    if (same(next, presentation.value)) return

    if (same(next, mounted)) {
      presentation.value = mounted

      return
    }

    if (needsMoveGuard(next)) {
      const { found, roots } = findEmbeddedDocuments(page)

      if (found) {
        observePage(roots, reconcile)

        return
      }

      // 自管占位的异步组件会立即卸载自由布局。预先等待同一个加载任务，
      // 使等待期间新出现的 iframe 始终留在其原始、可见的容器内。
      const component = next.renderer

      if (
        !page.closest('[data-shared-layout-frame]') &&
        settled !== next.key &&
        '__asyncLoader' in component &&
        typeof component.__asyncLoader === 'function' &&
        !component.__asyncResolved
      ) {
        if (preparing.value === next.key) return

        preparing.value = next.key
        const resume = () => {
          if (disposed || requested.value !== next) return

          settled = next.key
          preparing.value = void 0
          reconcile()
        }

        // 拒绝也交还 Vue 的原有错误边界处理。
        void component.__asyncLoader().then(resume, resume)

        return
      }
    }

    presentation.value = next
  }

  const guardPending = () => {
    if (same(presentation.value, mounted) || !needsMoveGuard(requested.value))
      return

    const { found, roots } = findEmbeddedDocuments(page)

    if (found) {
      // 加载期间旧页面仍可操作。新建的内嵌文档必须跟随旧的已挂载分支。
      presentation.value = mounted
      reconcile()
    } else observePage(roots, guardPending)
  }

  watch(requested, reconcile, { flush: 'pre' })
  onScopeDispose(() => {
    disposed = true
    stopWatching()
  })

  return {
    presentation,
    deferred,
    reconcile,
    guardPending,
    markMounted: () => {
      mounted = presentation.value

      if (!deferred.value) stopWatching()
    },
  }
}
