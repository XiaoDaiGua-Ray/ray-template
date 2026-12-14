import './index.scss'
import type { MaybeArray } from '@/types'
import { call, detectOperatingSystem } from '@/utils'
import { RIcon } from '@ray-template/ui/icon'
import { NButton, NFlex } from 'naive-ui'
import type { PropType } from 'vue'

export default defineComponent({
  name: 'GlobalSearchButton',
  props: {
    onClick: {
      type: [Function, Array] as PropType<MaybeArray<(e: MouseEvent) => void>>,
      default: null,
    },
  },
  setup(props) {
    const getShortcutKeyAboutSystem = () => {
      const operatingSystem = detectOperatingSystem()

      if (operatingSystem === 'MacOS') {
        return '⌘ K'
      }

      return 'Ctrl K'
    }

    const click = (e: MouseEvent) => {
      const { onClick } = props

      if (onClick) {
        call(onClick, e)
      }
    }

    return {
      getShortcutKeyAboutSystem,
      click,
    }
  },
  render() {
    const { getShortcutKeyAboutSystem, click, $t } = this

    return (
      <NButton
        bordered={false}
        onClick={click}
        class="global-search__btn-wrapper"
        aria-keyshortcuts="Control+K Meta+K"
        tertiary
      >
        {{
          icon: () => <RIcon name="action/search" />,
          default: () => (
            <NFlex align="center">
              {$t('headerTooltip.Search')}
              <kbd class="global-search-btn__label" aria-hidden="true">
                {getShortcutKeyAboutSystem()}
              </kbd>
            </NFlex>
          ),
        }}
      </NButton>
    )
  },
})
