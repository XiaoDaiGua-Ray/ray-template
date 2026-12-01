import { FORBIDDEN_ROUTE_PATH, WELCOME_ROUTE_PATH } from '@/router/constant'
import { resolveLandingPath } from '@/router/utils/resolve-landing-path'
import { useMenuActions, useMenuGetters } from '@/store'
import type { Key, MenuTagOptions } from '@/types'
import { useVueRouter } from './useVueRouter'

export type CloseMenuTag = Key | MenuTagOptions

/**
 *
 * @returns 标签页检查与关闭方法；状态由共享菜单 Store 持有。
 */
export function useSiderBar() {
  const { getMenuTagOptions, getCurrentMenuOption } = useMenuGetters()
  const { router } = useVueRouter()
  const { setMenuTagOptions, isMenuTagFixed } = useMenuActions()
  const canClose = (tag: MenuTagOptions) => !isMenuTagFixed(tag)

  /**
   *
   * @param target 标签页对象、索引或路径
   * @param fn 用于日志的调用方方法名
   *
   * @returns 当前标签列表中的对象和索引，找不到时返回 undefined。
   */
  const normalMenuTagOption = (target: CloseMenuTag, fn: string) => {
    const tags = getMenuTagOptions.value
    const index =
      typeof target === 'number'
        ? target
        : tags.findIndex(
            (tag) =>
              tag.fullPath ===
              (typeof target === 'string' ? target : target.fullPath),
          )

    if (!Number.isInteger(index) || index < 0 || index >= tags.length) {
      console.warn(`[${fn}]: Could not find menu tag.`)

      return
    }

    return { option: tags[index], index }
  }

  const closeTags = (
    candidates: MenuTagOptions[],
    destination?: string,
    replace = false,
  ) => {
    const closing = new Set(candidates.filter(canClose))
    const commit = () => {
      // 守卫等待期间，其他调用方可以打开、固定或替换标签；只移除本次选定且仍可关闭的项。
      const current = getMenuTagOptions.value
      const remaining = current.filter(
        (tag) => !closing.has(tag) || !canClose(tag),
      )

      if (remaining.length !== current.length)
        setMenuTagOptions(remaining, false)
    }

    if (!destination || router.currentRoute.value.fullPath === destination) {
      commit()

      return
    }

    const navigation = replace
      ? router.replace(destination)
      : router.push(destination)

    return navigation.then((failure) => {
      if (!failure && router.currentRoute.value.fullPath === destination)
        commit()

      return failure
    })
  }

  /**
   *
   * @returns 当前激活标签的索引；未找到时为 -1。
   */
  const getCurrentTagIndex = () => {
    return getMenuTagOptions.value.findIndex(
      (curr) => curr.fullPath === getCurrentMenuOption.value?.fullPath,
    )
  }

  /**
   *
   * @param target 标签对象、索引或路径
   *
   * @returns 目标右侧是否还有标签；目标无效时返回 false。
   */
  const checkCloseRight = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'checkCloseRight')

    return (
      !!normal &&
      getMenuTagOptions.value.some(
        (tag, index) => index > normal.index && canClose(tag),
      )
    )
  }

  /**
   *
   * @param target 标签对象、索引或路径
   *
   * @returns 目标左侧是否还有标签；目标无效时返回 false。
   */
  const checkCloseLeft = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'checkCloseLeft')

    return (
      !!normal &&
      getMenuTagOptions.value.some(
        (tag, index) => index < normal.index && canClose(tag),
      )
    )
  }

  /**
   *
   * @param target 要关闭的标签对象、索引或路径
   *
   * @description
   * 固定的标签会保留；关闭最后一项进入空工作区，关闭激活项时切换到相邻标签。
   *
   * @returns 需要跳转时返回 Router 导航结果。
   */
  const close = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'close')

    if (normal && canClose(normal.option)) {
      const { index, option } = normal
      const active = option.fullPath === getCurrentMenuOption.value?.fullPath

      const tags = getMenuTagOptions.value

      if (tags.length === 1)
        return closeTags([option], WELCOME_ROUTE_PATH, true)

      return closeTags(
        [option],
        active ? (tags[index - 1] ?? tags[index + 1]).fullPath : void 0,
      )
    }
  }

  /**
   *
   * @description
   * 关闭未固定的标签；优先保留当前页面，再尝试第一个固定标签或空工作区。
   *
   * @returns Router 导航结果。
   */
  const closeAll = () => {
    const current = getCurrentMenuOption.value?.fullPath
    const tags = getMenuTagOptions.value
    const fixed = tags.filter(isMenuTagFixed)

    return closeTags(
      tags,
      fixed.some((tag) => tag.fullPath === current)
        ? void 0
        : (fixed[0]?.fullPath ?? WELCOME_ROUTE_PATH),
      true,
    )
  }

  const closeForbiddenPage = () => {
    if (router.currentRoute.value.path !== FORBIDDEN_ROUTE_PATH) return

    const previous = resolveLandingPath(
      router,
      router.options.history.state.back,
    )
    const target =
      previous === WELCOME_ROUTE_PATH
        ? resolveLandingPath(router, getMenuTagOptions.value.at(-1)?.fullPath)
        : previous

    return router.replace(target)
  }

  /**
   *
   * @param target 要保留的边界标签对象、索引或路径
   *
   * @description
   * 关闭右侧未固定的标签；激活项被移除时切换到边界标签。
   */
  const closeRight = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'closeRight')

    if (normal) {
      const { option, index } = normal
      const currentIndex = getCurrentTagIndex()
      const current = getMenuTagOptions.value[currentIndex]

      return closeTags(
        getMenuTagOptions.value.slice(index + 1),
        current && currentIndex > index && canClose(current)
          ? option.fullPath
          : void 0,
      )
    }
  }

  /**
   *
   * @param target 要保留的边界标签对象、索引或路径
   *
   * @description
   * 关闭左侧未固定的标签；激活项被移除时切换到边界标签。
   */
  const closeLeft = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'closeLeft')

    if (normal) {
      const { option, index } = normal
      const currentIndex = getCurrentTagIndex()
      const current = getMenuTagOptions.value[currentIndex]

      return closeTags(
        getMenuTagOptions.value.slice(0, index),
        current && currentIndex < index && canClose(current)
          ? option.fullPath
          : void 0,
      )
    }
  }

  /**
   *
   * @param target 要保留的标签对象、索引或路径
   *
   * @description
   * 保留目标与所有固定标签，并激活目标。
   */
  const closeOther = (target: CloseMenuTag) => {
    const normal = normalMenuTagOption(target, 'closeOther')

    if (normal) {
      const { option } = normal

      return closeTags(
        getMenuTagOptions.value.filter((tag) => tag !== option),
        getCurrentMenuOption.value?.fullPath === option.fullPath
          ? void 0
          : option.fullPath,
      )
    }
  }

  return {
    close,
    closeAll,
    closeForbiddenPage,
    closeRight,
    closeLeft,
    closeOther,
    getCurrentTagIndex,
    checkCloseRight,
    checkCloseLeft,
  }
}

export type UseSiderBarReturnType = ReturnType<typeof useSiderBar>
