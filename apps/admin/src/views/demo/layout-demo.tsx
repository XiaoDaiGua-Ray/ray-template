import './hooks/index.scss'
import { useDevice, useI18n } from '@/hooks'
import LayoutSettings from '@/layout/components/LayoutSettings'
import { useLayout } from '@/layout/useLayout'
import { useSettingGetters } from '@/store/hooks/useSettingStore'
import { NButton, NCard } from 'naive-ui'
import DemoPage from './components/DemoPage'
import LayoutDesigner from './layout-lab/LayoutDesigner'

export default defineComponent({
  name: 'LayoutDemo',
  setup() {
    const { t } = useI18n('layout')
    const { t: showcaseT } = useI18n('showcase')

    const { getLayoutConfig } = useSettingGetters()
    const { updateLayout, activeLayoutId, layouts } = useLayout()
    const { isTabletOrSmaller } = useDevice()
    const embeddedExample =
      window.self !== window.top && location.pathname.endsWith('/example.html')

    const exampleAction = () => {
      if (isTabletOrSmaller.value) {
        return embeddedExample ? (
          <NButton
            tag="a"
            {...{ href: location.href, target: '_blank', rel: 'noopener' }}
          >
            {t('designer.openExample')}
          </NButton>
        ) : null
      }

      return (
        <NButton
          disabled={
            activeLayoutId.value === 'custom-top' ||
            !layouts.value.some(
              (item) => item.id === 'custom-top' && item.selectable !== false,
            )
          }
          onClick={() => updateLayout('custom-top')}
        >
          {t('designer.tryExample')}
        </NButton>
      )
    }

    return () => (
      <DemoPage
        title={t<string>('title')}
        eyebrow={showcaseT<string>('layoutEyebrow')}
        description={
          isTabletOrSmaller.value ? t('designer.desktopExample') : ''
        }
      >
        {{
          actions: exampleAction,
          default: () => (
            <>
              <LayoutDesigner />
              <NCard title={t('designer.layoutOptions')}>
                <LayoutSettings showDescription />
                <details>
                  <summary>{t('current')}</summary>
                  <pre class="r-demo-code">
                    <code>
                      {JSON.stringify(
                        {
                          layoutId: activeLayoutId.value,
                          ...getLayoutConfig.value,
                        },
                        null,
                        2,
                      )}
                    </code>
                  </pre>
                </details>
              </NCard>
            </>
          ),
        }}
      </DemoPage>
    )
  },
})
