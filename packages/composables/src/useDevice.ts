import { createSharedComposable, useWindowSize } from '@vueuse/core'
import type { UseWindowSizeOptions } from '@vueuse/core'
import { computed, getCurrentScope, shallowRef, watch } from 'vue'

type Callback = (
  isSmaller: boolean,
  size: { width: number; height: number },
) => void

export interface UseDeviceOptions extends UseWindowSizeOptions {
  /** 平板宽度上限，默认 768 像素。 */
  media?: number
  /** 窗口尺寸或断点结果更新后执行。 */
  observer?: Callback
}

const useSharedWindowSize = createSharedComposable(() => useWindowSize())

function useDeviceSize(options?: UseDeviceOptions) {
  // 自定义测量方式不能共用默认监听；无作用域时也无法登记共享订阅的释放操作。
  if (
    !getCurrentScope() ||
    (options &&
      Object.keys(options).some((key) => key !== 'media' && key !== 'observer'))
  )
    return useWindowSize(options)

  const source = useSharedWindowSize()
  // 保留各实例可独立写入的尺寸引用，卸载后不再跟随其他订阅者更新。
  const width = shallowRef(source.width.value)
  const height = shallowRef(source.height.value)

  watch(
    [source.width, source.height],
    ([w, h]) => {
      width.value = w
      height.value = h
    },
    { flush: 'sync' },
  )

  return { width, height }
}

/**
 *
 * @param options 窗口尺寸选项、断点与观察回调
 *
 * @description
 * 默认断点为 768 像素（含等于）。
 *
 * @returns 响应式窗口宽高和只读的断点判断。
 */
export function useDevice(options?: UseDeviceOptions) {
  const { width, height } = useDeviceSize(options)
  const isTabletOrSmaller = computed(
    () => width.value <= (options?.media ?? 768),
  )

  if (options?.observer) {
    // 只跟踪尺寸与断点，避免观察回调读到的其他状态触发重复通知。
    watch(
      [isTabletOrSmaller, width, height],
      ([smaller, width, height]) => {
        options.observer?.(smaller, { width, height })
      },
      { immediate: true },
    )
  }

  return {
    width,
    height,
    isTabletOrSmaller,
  } as const
}

export type UseDeviceReturnType = ReturnType<typeof useDevice>
