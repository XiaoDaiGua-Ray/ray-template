import './index.scss'
import { useDevice } from '@/hooks'
import { useMenuActions, useMenuGetters, useSettingGetters } from '@/store'
import type { AppMenuOption } from '@/types'
import { RIcon } from '@ray-template/ui/icon'
import { NBreadcrumb, NBreadcrumbItem, NDropdown } from 'naive-ui'
import type { DropdownOption } from 'naive-ui'
import { TransitionGroup } from 'vue'

export default defineComponent({
  name: 'SiderBarBreadcrumb',
  setup() {
    const { changeMenuModelValue } = useMenuActions()
    const { getBreadcrumbOptions } = useMenuGetters()
    const { getBreadcrumbIcon, getBreadcrumbIconFallback } = useSettingGetters()
    const { isTabletOrSmaller } = useDevice()

    const expanded = ref<string>()
    const setExpanded = (path: string, open: boolean) => {
      if (open) expanded.value = path
      else if (expanded.value === path) expanded.value = void 0
    }
    const dropdownSelect = (key: string | number, option: DropdownOption) => {
      expanded.value = void 0
      changeMenuModelValue(key, option as unknown as AppMenuOption)
    }

    const renderIcon = (option: Pick<AppMenuOption, 'icon'>) => {
      if (!getBreadcrumbIcon.value) return null

      const icon =
        option.icon?.() ??
        (getBreadcrumbIconFallback.value ? (
          <RIcon name="navigation/window" size="1em" />
        ) : null)

      return (
        icon && (
          <span class="layout-breadcrumb__icon" aria-hidden="true">
            {icon}
          </span>
        )
      )
    }

    const renderLabel = (
      option: AppMenuOption,
      current: boolean,
      compact = false,
    ) => (
      <span
        class={[
          'layout-breadcrumb__item',
          { 'layout-breadcrumb__current': compact },
        ]}
        aria-current={current ? 'page' : void 0}
      >
        {renderIcon(option)}
        <span class="layout-breadcrumb__label">
          {!compact && typeof option.label === 'function'
            ? option.label()
            : option.breadcrumbLabel}
        </span>
      </span>
    )

    return () => {
      const trail = getBreadcrumbOptions.value
      const current = trail.at(-1)

      if (isTabletOrSmaller.value)
        return current && renderLabel(current, true, true)

      return (
        <NBreadcrumb class="layout-breadcrumb">
          <TransitionGroup name="breadcrumb" appear>
            {trail.map((option) => (
              <NBreadcrumbItem key={option.fullPath} clickable={false}>
                {option.children && option.children.length > 1 ? (
                  <NDropdown
                    trigger="hover"
                    show={expanded.value === option.fullPath}
                    onUpdateShow={(show) => setExpanded(option.fullPath, show)}
                    labelField="breadcrumbLabel"
                    keyField="fullPath"
                    options={option.children}
                    renderIcon={renderIcon}
                    onSelect={dropdownSelect}
                  >
                    <button
                      type="button"
                      class="layout-breadcrumb__trigger"
                      aria-haspopup="menu"
                      aria-expanded={expanded.value === option.fullPath}
                      onClick={() =>
                        setExpanded(
                          option.fullPath,
                          expanded.value !== option.fullPath,
                        )
                      }
                      onKeydown={(event) => {
                        if (event.key === 'Tab')
                          setExpanded(option.fullPath, false)

                        if (
                          event.key === 'ArrowDown' &&
                          expanded.value !== option.fullPath
                        ) {
                          event.preventDefault()
                          event.stopPropagation()
                          setExpanded(option.fullPath, true)
                        }
                      }}
                    >
                      {renderLabel(option, option === current)}
                      <RIcon name="directional/expanded" size="0.85em" />
                    </button>
                  </NDropdown>
                ) : option !== current &&
                  !option.children?.length &&
                  !option.meta.sameLevel ? (
                  <button
                    type="button"
                    class="layout-breadcrumb__trigger"
                    onClick={() =>
                      changeMenuModelValue(option.fullPath, option)
                    }
                  >
                    {renderLabel(option, false)}
                  </button>
                ) : (
                  renderLabel(option, option === current)
                )}
              </NBreadcrumbItem>
            ))}
          </TransitionGroup>
        </NBreadcrumb>
      )
    }
  },
})
