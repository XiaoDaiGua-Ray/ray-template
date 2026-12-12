import './index.scss'
import AppAvatar from '@/app-components/app/AppAvatar'
import { LOCAL_OPTIONS } from '@/app-config'
import { useDevice, useI18n } from '@/hooks'
import { useSettingActions, useSigningGetters } from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NDropdown, NFlex } from 'naive-ui'
import type { PropType } from 'vue'
import { useFullscreen } from 'vue-hooks-plus'
import { layoutHostKey } from '../../host-context'
import GlobalSearch from '../Search/GlobalSearch'
import GlobalSearchButton from '../Search/GlobalSearchButton'
import {
  avatarDropdownClick,
  createAvatarOptions,
  createRightIconOptions,
} from './shared'
import type { IconEventMapOptions } from './type'

export default defineComponent({
  name: 'LayoutHeaderActions',
  props: {
    onOpenSettings: { type: Function as PropType<() => void>, default: void 0 },
  },
  setup(props) {
    // 获取 setting 相关值
    const { updateLocale, updateSettingState } = useSettingActions()
    const { t } = useI18n()
    // 获取全屏相关方法
    const [isFullscreen, { toggleFullscreen, isEnabled }] = useFullscreen(
      document.getElementsByTagName('html')[0],
    )
    const host = inject(layoutHostKey, null)
    let unregisterSettingsTrigger: (() => void) | undefined

    onMounted(() => {
      unregisterSettingsTrigger = host?.registerSettingsTrigger()
    })
    onBeforeUnmount(() => unregisterSettingsTrigger?.())

    const accountMenuShown = ref(false)
    const { getSigningCallback } = useSigningGetters()
    // 是否展示全局搜索
    const globalSearchShown = ref(false)
    // 当前是否为平板或者更小的设备
    const { isTabletOrSmaller } = useDevice()
    /**
     *
     * @description
     * 顶部右边提示框操作栏。
     */
    const rightTooltipIconOptions = computed(() =>
      createRightIconOptions({
        isFullscreen,
        isTabletOrSmaller,
      }),
    )
    const openSettings = computed(
      () => props.onOpenSettings ?? host?.openSettings,
    )
    const iconEventMap: IconEventMapOptions = {
      search: () => {
        globalSearchShown.value = true
      },
      setting: () => openSettings.value?.(),
      github: () => {
        window.open('https://github.com/XiaoDaiGua-Ray/ray-template')
      },
      fullscreen: () => {
        if (!isEnabled) {
          window.$message.warning(t('globalMessage.isEnabledFullscreen'))
        }

        toggleFullscreen()
      },
      lock: () => {
        updateSettingState('lockScreenSwitch', true)
      },
    }

    const toolIconClick = (key: keyof typeof iconEventMap) => {
      iconEventMap[key]?.()
    }

    return {
      t,
      isFullscreen,
      rightTooltipIconOptions,
      toolIconClick,
      updateLocale,
      openSettings,
      globalSearchShown,
      isTabletOrSmaller,
      accountMenuShown,
      getSigningCallback,
    }
  },
  render() {
    const { rightTooltipIconOptions, toolIconClick, updateLocale } = this

    return (
      <>
        <GlobalSearch
          v-model:show={this.globalSearchShown}
          onOpenSettings={this.openSettings}
        />
        <NFlex
          class="layout-header__actions"
          justify="end"
          align="center"
          size={[4, 0]}
          wrap={false}
        >
          {this.isTabletOrSmaller ? (
            <NButton
              quaternary
              class="override-button__layout"
              aria-label={this.t<string>('headerTooltip.Search')}
              onClick={() => {
                this.globalSearchShown = true
              }}
            >
              <RIcon name="action/search" size={20} />
            </NButton>
          ) : (
            <GlobalSearchButton
              onClick={(e) => {
                e.stopPropagation()

                this.globalSearchShown = true
              }}
            />
          )}
          {rightTooltipIconOptions.map((curr) => (
            <NButton
              class={[
                'override-button__layout',
                { 'layout-header__settings': curr.eventKey === 'setting' },
              ]}
              quaternary
              size="medium"
              key={curr.eventKey ?? curr.name}
              aria-label={this.t<string>(
                curr.eventKey === 'setting'
                  ? 'headerTooltip.Setting'
                  : curr.eventKey === 'github'
                    ? 'headerTooltip.Github'
                    : this.isFullscreen
                      ? 'headerTooltip.CancelFullScreen'
                      : 'headerTooltip.FullScreen',
              )}
              onClick={toolIconClick.bind(this, curr.eventKey ?? curr.name)}
            >
              <RIcon name={curr.name} size={20} />
            </NButton>
          ))}
          <NDropdown
            options={LOCAL_OPTIONS}
            onSelect={(key: string | number) => updateLocale(String(key))}
            trigger="click"
          >
            <NButton
              quaternary
              aria-label={this.t<string>('layout.language')}
              class="override-button__layout"
            >
              <RIcon name="system/language" size={20} />
            </NButton>
          </NDropdown>
          <NDropdown
            class="layout-account-menu"
            placement="bottom-end"
            show={this.accountMenuShown}
            onUpdateShow={(show) => {
              this.accountMenuShown = show
            }}
            options={[
              {
                key: 'identity',
                type: 'render',
                render: () => (
                  <div class="layout-account-menu__identity">
                    <span>{this.t('account.eyebrow')}</span>
                    <strong>{this.getSigningCallback.name}</strong>
                  </div>
                ),
              },
              { key: 'identity-divider', type: 'divider' },
              ...createAvatarOptions(this.t),
            ]}
            onSelect={(key) => void avatarDropdownClick(key)}
            trigger="click"
          >
            <AppAvatar
              avatarSize={30}
              cursor="pointer"
              aria-label={this.t<string>('account.menu', {
                name: this.getSigningCallback.name,
              })}
              aria-haspopup="menu"
              aria-expanded={this.accountMenuShown}
              spaceSize={[8, 0]}
              class={[
                'layout-header__account',
                { 'is-open': this.accountMenuShown },
              ]}
            >
              {{
                suffix: () => (
                  <RIcon
                    class="layout-header__account-chevron"
                    name="directional/expanded"
                    size={14}
                  />
                ),
              }}
            </AppAvatar>
          </NDropdown>
        </NFlex>
      </>
    )
  },
})
