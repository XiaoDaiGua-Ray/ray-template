import { useI18n } from '@/hooks/template/useI18n'
import {
  NCard,
  NDescriptions,
  NDescriptionsItem,
  NFlex,
  NList,
  NListItem,
  NText,
} from 'naive-ui'
import type { PropType } from 'vue'
import type { Project } from './records'

export default defineComponent({
  name: 'ProjectDescription',
  props: {
    project: { type: Object as PropType<Project>, required: true },
  },
  setup(props) {
    const { t } = useI18n('curd')

    return () => (
      <NFlex vertical size={20}>
        <NCard title={t('overview')}>
          <NDescriptions column={1} labelPlacement="left">
            <NDescriptionsItem label={t('owner')}>
              {props.project.owner}
            </NDescriptionsItem>
            <NDescriptionsItem label={t('status')}>
              {t(props.project.status)}
            </NDescriptionsItem>
            <NDescriptionsItem label={t('summary')}>
              {props.project.summary || '—'}
            </NDescriptionsItem>
          </NDescriptions>
        </NCard>
        <NCard title={t('milestones')}>
          {props.project.milestones.length ? (
            <NList>
              {props.project.milestones.map((milestone) => (
                <NListItem key={milestone.id}>
                  <NFlex vertical size={4} style={{ overflowWrap: 'anywhere' }}>
                    <strong>{milestone.name}</strong>
                    {milestone.outcome && (
                      <NText depth={2}>{milestone.outcome}</NText>
                    )}
                  </NFlex>
                </NListItem>
              ))}
            </NList>
          ) : (
            <NText depth={2}>{t('noMilestones')}</NText>
          )}
        </NCard>
      </NFlex>
    )
  },
})
