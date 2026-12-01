import './index.scss'
import { useDevice, useI18n } from '@/hooks'
import { useRuntimeActions, useRuntimeGetters } from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NFlex, NLayoutHeader } from 'naive-ui'
import type { PropType } from 'vue'
import LayoutBreadcrumb from '../../blocks/LayoutBreadcrumb'
import HeaderActions from './HeaderActions'

export default defineComponent({
  name: 'LayoutHeader',
  props: {
    onOpenSettings: { type: Function as PropType<() => void>, default: void 0 },
  },
  setup(props, { slots }) {
    const { t } = useI18n('layout')
    const { isTabletOrSmaller } = useDevice()
    const { globalDrawerValue } = useRuntimeGetters()
    const { setRuntimeState } = useRuntimeActions()

    return () => (
      <NLayoutHeader class="layout-header">
        <NFlex
          class="layout-header__method"
          align="center"
          justify="space-between"
          wrap={false}
        >
          <NFlex
            class="layout-header__navigation"
            align="center"
            size={isTabletOrSmaller.value ? 4 : 12}
            wrap={false}
          >
            {isTabletOrSmaller.value && (
              <NButton
                quaternary
                class="layout-header__menu-toggle"
                aria-label={t('toggleMenu')}
                onClick={() =>
                  setRuntimeState('globalDrawerValue', !globalDrawerValue.value)
                }
              >
                <RIcon name="navigation/menu" size={18} />
              </NButton>
            )}
            {slots.default ? slots.default() : <LayoutBreadcrumb />}
          </NFlex>
          {slots.actions ? (
            slots.actions()
          ) : (
            <HeaderActions onOpenSettings={props.onOpenSettings} />
          )}
        </NFlex>
      </NLayoutHeader>
    )
  },
})
