import { useI18n } from '@/hooks/template/useI18n'
import { projectList, useProjectReturn } from './project-navigation'
import ProjectEditor from './ProjectEditor'
import { createProjectDraft, useProjects } from './records'

export default defineComponent({
  name: 'CurdProjectCreate',
  setup() {
    const { t } = useI18n('curd')
    const { create } = useProjects()
    const { returnTo } = useProjectReturn()
    const initial = createProjectDraft()

    return () => (
      <ProjectEditor
        title={t('createProject')}
        submitLabel={t('create')}
        initial={initial}
        save={create}
        onReturn={() => returnTo(projectList)}
      />
    )
  },
})
