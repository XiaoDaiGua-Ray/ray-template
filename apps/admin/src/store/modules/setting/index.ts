import { APP_CATCH_KEY, APP_THEME } from '@/app-config'
import { useDayjs, useI18n } from '@/hooks'
import type { LocalKey } from '@/hooks'
import { resolveIconName } from '@/icons'
import { isLayoutId } from '@/layout/id'
import { getAppDefaultLanguage } from '@/locales/utils'
import { WELCOME_ROUTE_PATH } from '@/router/constant'
import type { LayoutConfig, SettingState } from '@/store/modules/setting/types'
import type { AnyFn } from '@/types'
import { setStorage } from '@/utils/cache'
import { deferredBrowserStorage } from '@/utils/cache-backend'
import { colorToRgba, setStyle } from '@/utils/element'
import { updateObjectValue } from '@/utils/update-object-value'
import {
  normalizeThemeStyle,
  themeStyleOverrides,
} from '@ray-template/ui/theme-presets'
import { usePreferredDark } from '@vueuse/core'
import { cloneDeep } from 'lodash-es'
import { darkTheme, lightTheme } from 'naive-ui'
import { getDefaultSettingConfig, normalizeLayoutConfig } from './constant'
import { createPreferenceFile, parsePreferenceFile } from './preference-file'
import { primaryButtonColors } from './primary-button-colors'

export const piniaSettingStore = defineStore(
  'setting',
  () => {
    const { locale } = useI18n()
    const { locale: dayjsLocal } = useDayjs()
    const preferredDark = usePreferredDark()

    const settingState = reactive<SettingState>({
      primaryColorOverride: {},
      // 内部使用，用于判断是否为黑夜主题（为了兼容历史遗留版本）；true 为黑夜主题，false 为明亮主题
      _appTheme: false,
      // 当前主题样式
      appTheme: 'light',
      // 默认国际化语言
      localeLanguage: getAppDefaultLanguage(),
      // 锁屏开关
      lockScreenSwitch: false,
      // 仅供旧版 useAppRoot 调用方读取；不再控制路由跳转或标签保护。
      appRootRoute: {
        name: 'RWelcome',
        path: WELCOME_ROUTE_PATH,
      },
      // 侧边栏设置
      sideBarLogo: {
        icon: 'logo/ray',
        title: 'Ray Admin',
        url: WELCOME_ROUTE_PATH,
        jumpType: 'station',
      },
      ...cloneDeep(getDefaultSettingConfig()),
    })

    // 内置模式沿用历史字段；自定义布局另存 ID，偏好文件 v1 导出其内置回退模式。
    const customLayoutId = ref<string | null>(null)
    const selectLayout = (id: string, fallbackMode: LayoutConfig['mode']) => {
      // 先写决定当前选项的字段，避免同步订阅读到自定义布局的回退模式。
      if (id !== fallbackMode) customLayoutId.value = id

      settingState.layoutConfig.mode = fallbackMode

      if (id === fallbackMode) customLayoutId.value = null
    }

    // 修改当前语言
    const updateLocale = (key: string) => {
      locale(key)
      dayjsLocal(key as LocalKey)
      setStorage(APP_CATCH_KEY.localeLanguage, key, 'localStorage')

      settingState.localeLanguage = key
    }

    /**
     *
     * @description
     * 切换主题色，传递对应颜色即可更新 naive-ui 的主题色。
     */
    const changePrimaryColor = (value?: string, alpha = 0.85) => {
      if (!value) {
        settingState.primaryColorOverride = {}

        return
      }

      const hover = colorToRgba(value, alpha) || value

      settingState.primaryColorOverride = {
        common: {
          primaryColor: value,
          primaryColorHover: hover,
          primaryColorPressed: value,
          primaryColorSuppl: hover,
        },
      }
    }

    const themeOverrides = computed(() => {
      const mode = settingState._appTheme ? 'dark' : 'light'
      const style = normalizeThemeStyle(settingState.themeStyle)
      const preset =
        style === 'modern'
          ? APP_THEME.appNaiveUIThemeOverrides[mode]
          : themeStyleOverrides[style][mode]
      const accent = settingState.primaryColorOverride.common
      const base = (mode === 'dark' ? darkTheme : lightTheme).common
      const button = accent?.primaryColor
        ? primaryButtonColors(
            accent.primaryColor,
            accent.primaryColorHover ?? accent.primaryColor,
            preset.common?.cardColor ?? base.cardColor,
            mode,
            preset.common?.textColor2 ?? base.textColor2,
          )
        : void 0
      // 菜单和标签在浅色底上叠加选中色，沿用按下态较深的文字色。渐变仍使用原始主色。
      const foreground =
        button?.textColorTextPressedPrimary ?? button?.textColorTextPrimary

      return {
        ...preset,
        ...(foreground && {
          Button: { ...preset.Button, ...button },
          Menu: {
            ...preset.Menu,
            common: {
              ...preset.Menu?.common,
              primaryColor: foreground,
              primaryColorHover: foreground,
            },
          },
          Tag: {
            ...preset.Tag,
            common: { ...preset.Tag?.common, primaryColor: foreground },
          },
        }),
        common: {
          ...preset.common,
          ...accent,
        },
      }
    })

    const syncAppTheme = () => {
      settingState._appTheme =
        settingState.appTheme === 'auto'
          ? preferredDark.value
          : settingState.appTheme === 'dark'
    }

    /**
     *
     * @param key settingState 的 key
     * @param value settingState 的 value
     * @param cb 回调函数
     *
     * @description
     * 更新 settingState 的值，如果 key 不存在与 settingState 中，则不会更新。
     *
     * @example
     * updateSettingState('drawerPlacement', 'left')
     * updateSettingState('appTheme', 'dark')
     */
    const updateSettingState = <
      T extends keyof SettingState,
      V extends typeof settingState,
      C extends AnyFn,
    >(
      key: T,
      value: Partial<V[T]>,
      cb?: C,
    ) => {
      if (key === 'layoutConfig') {
        settingState.layoutConfig = normalizeLayoutConfig({
          ...settingState.layoutConfig,
          ...(value as object),
        })

        if (value && typeof value === 'object' && Object.hasOwn(value, 'mode'))
          customLayoutId.value = null

        cb?.()

        return
      }

      if (key === 'themeStyle') {
        settingState.themeStyle = normalizeThemeStyle(value)
        cb?.()

        return
      }

      updateObjectValue(settingState, key, value as V[T], cb)
    }

    const toggleColorWeakness = (bool: boolean) => {
      updateSettingState('colorWeakness', bool)
    }

    const exportPreferences = () => createPreferenceFile(settingState)

    const importPreferences = (text: string) => {
      const { primaryColor, ...preferences } = parsePreferenceFile(text)

      Object.assign(settingState, preferences)
      customLayoutId.value = null
      changePrimaryColor(primaryColor)
    }

    watch(
      () =>
        settingState.appTheme === 'auto'
          ? preferredDark.value
          : settingState.appTheme,
      syncAppTheme,
      { flush: 'sync' },
    )

    watch(
      () => settingState.colorWeakness,
      (enabled) =>
        setStyle(document.documentElement, {
          filter: enabled ? 'invert(100%)' : '',
        }),
      { immediate: true },
    )

    watch(
      () =>
        settingState.dynamicDocumentTitle
          ? void 0
          : settingState.sideBarLogo?.title || 'Ray Template',
      (title) => {
        if (title) document.title = title
      },
      { immediate: true },
    )

    return {
      ...toRefs(settingState),
      customLayoutId,
      selectLayout,
      themeOverrides,
      syncAppTheme,
      updateLocale,
      changePrimaryColor,
      updateSettingState,
      toggleColorWeakness,
      exportPreferences,
      importPreferences,
    }
  },
  {
    persist: {
      key: APP_CATCH_KEY.appPiniaSettingStore,
      omit: ['lockScreenSwitch'],
      storage: deferredBrowserStorage('localStorage'),
      serializer: {
        serialize: (state) =>
          JSON.stringify({
            ...state,
            menuIconSizesUpdated: true,
            workspaceLandingMigrated: true,
          }),
        deserialize: (json) => {
          const { menuIconSizesUpdated, workspaceLandingMigrated, ...state } =
            JSON.parse(json) as Partial<SettingState> & {
              menuIconSizesUpdated?: boolean
              workspaceLandingMigrated?: boolean
            }
          const { menuConfig } = state

          // 只迁移旧版整套默认 Logo；自定义目标保持显式导航语义。
          if (
            !workspaceLandingMigrated &&
            state.sideBarLogo?.url === '/dashboard' &&
            state.sideBarLogo.title === 'Ray Admin' &&
            typeof state.sideBarLogo.icon === 'string' &&
            resolveIconName(state.sideBarLogo.icon) === 'logo/ray' &&
            state.sideBarLogo.jumpType === 'station'
          ) {
            state.sideBarLogo.url = WELCOME_ROUTE_PATH
          }

          // 旧缓存写入了整组默认值。仅升级旧的尺寸组合，保留此后保存的自定义值。
          if (
            !menuIconSizesUpdated &&
            menuConfig?.iconSize === 16 &&
            menuConfig.collapsedIconSize === 16
          ) {
            const defaults = getDefaultSettingConfig().menuConfig

            menuConfig.iconSize = defaults.iconSize
            menuConfig.collapsedIconSize = defaults.collapsedIconSize
          }

          return state
        },
      },
      afterHydrate: ({ store }) => {
        store.layoutConfig = normalizeLayoutConfig(store.layoutConfig)

        if (!isLayoutId(store.customLayoutId)) store.customLayoutId = null

        store.themeStyle = normalizeThemeStyle(store.themeStyle)
        store.syncAppTheme()

        // 旧缓存混有整套主题 token；只保留用户设置的主色，避免污染其它风格。
        const common = store.primaryColorOverride?.common
        const { primaryColor, primaryFadeColor } = APP_THEME.appPrimaryColor
        const wasDefault =
          common?.bodyColor &&
          ((common.primaryColor === primaryColor &&
            common.primaryColorHover === primaryFadeColor) ||
            (common.primaryColor === '#3b63d9' &&
              common.primaryColorHover === 'rgba(59, 99, 217, 0.85)') ||
            (common.primaryColor === '#21664e' &&
              common.primaryColorHover === '#28735a'))
        const accent = common?.primaryColor

        store.changePrimaryColor(
          !wasDefault && typeof accent === 'string' ? accent : void 0,
        )

        if (typeof store.sideBarLogo?.icon === 'string') {
          store.sideBarLogo.icon = resolveIconName(store.sideBarLogo.icon)
        }
      },
    },
  },
)
