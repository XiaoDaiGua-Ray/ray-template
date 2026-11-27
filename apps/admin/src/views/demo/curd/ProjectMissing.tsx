import { useI18n } from '@/hooks/template/useI18n'
import { NResult } from 'naive-ui'
import DemoPage from '../components/DemoPage'
import { ProjectLink, projectList } from './project-navigation'

export default defineComponent({
  name: 'ProjectMissing',
  setup() {
    const { t } = useI18n('curd')

    return () => (
      <DemoPage title={t('projectDetail')}>
        <NResult
          status="warning"
          title={t('missingRecord')}
          description={t('missingHelp')}
        >
          {{
            footer: () => (
              <ProjectLink to={projectList}>{t('backToProjects')}</ProjectLink>
            ),
          }}
        </NResult>
      </DemoPage>
    )
  },
})
