import { useI18n } from '@/hooks/template/useI18n'
import { NButton, useMessage } from 'naive-ui'
import DemoPage from '../components/DemoPage'
import { useCurdConfirmation } from './interactions'
import {
  projectEdit,
  ProjectLink,
  projectList,
  useProjectReturn,
} from './project-navigation'
import ProjectDescription from './ProjectDescription'
import ProjectMissing from './ProjectMissing'
import { useProjects } from './records'
import type { Project } from './records'

export default defineComponent({
  name: 'CurdProjectDetail',
  props: { id: { type: String, required: true } },
  setup(props) {
    const { t } = useI18n('curd')
    const message = useMessage()
    const projects = useProjects()
    const { returnTo } = useProjectReturn()
    const confirm = useCurdConfirmation()
    const remove = async (project: Project) => {
      const accepted = await confirm(
        t('deleteTitle'),
        t('deleteProject', { name: project.name }),
        t('delete'),
        t('cancel'),
      )

      if (!accepted) return

      const error = projects.remove(project.id)

      if (error) {
        message.error(t(error))

        return
      }

      message.success(t('deleted'))
      returnTo(projectList)
    }

    return () => {
      const project = projects.find(props.id)

      if (!project) return <ProjectMissing />

      return (
        <DemoPage title={project.name} description={t('projectDetail')}>
          {{
            actions: () => (
              <>
                <NButton onClick={() => returnTo(projectList)}>
                  {t('backToProjects')}
                </NButton>
                <ProjectLink primary to={projectEdit(project.id)}>
                  {t('edit')}
                </ProjectLink>
                <NButton type="error" secondary onClick={() => remove(project)}>
                  {t('delete')}
                </NButton>
              </>
            ),
            default: () => <ProjectDescription project={project} />,
          }}
        </DemoPage>
      )
    }
  },
})
