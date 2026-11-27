import { useI18n } from '@/hooks/template/useI18n'
import {
  projectDetail,
  projectList,
  useProjectReturn,
} from './project-navigation'
import ProjectEditor from './ProjectEditor'
import ProjectMissing from './ProjectMissing'
import { useProjects } from './records'

export default defineComponent({
  name: 'CurdProjectEdit',
  props: { id: { type: String, required: true } },
  setup(props) {
    const { t } = useI18n('curd')
    const projects = useProjects()
    const { cameFrom, returnTo } = useProjectReturn()

    return () => {
      const project = projects.find(props.id)

      if (!project) return <ProjectMissing />

      const { id, ...initial } = project
      const origin = cameFrom(projectList) ? projectList : projectDetail(id)

      return (
        <ProjectEditor
          key={id}
          title={t('editProject', { name: project.name })}
          submitLabel={t('saveChanges')}
          initial={initial}
          save={(draft) => projects.update(id, draft)}
          onReturn={() => returnTo(origin)}
        />
      )
    }
  },
})
