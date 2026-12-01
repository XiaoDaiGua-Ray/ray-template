import './project-editor.scss'
import { useI18n } from '@/hooks/template/useI18n'
import { useRuntimeGetters } from '@/store/hooks/useRuntimeStore'
import { RForm } from '@ray-template/ui/form'
import { uuid } from '@ray-template/utils/core'
import { cloneDeep } from 'lodash-es'
import {
  NButton,
  NCard,
  NFlex,
  NFormItem,
  NFormItemGi,
  NGrid,
  NInput,
  NList,
  NListItem,
  NRadio,
  NRadioGroup,
  NText,
  useMessage,
} from 'naive-ui'
import type { PropType } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import DemoPage from '../components/DemoPage'
import { useCurdEditor } from './interactions'
import type { WriteResult } from './interactions'
import { projectStatuses } from './records'
import type { ProjectDraft } from './records'

let reloadingDraft:
  | {
      route: RouteLocationNormalizedLoaded
      draft: ProjectDraft
    }
  | undefined

export default defineComponent({
  name: 'ProjectEditor',
  props: {
    title: { type: String, required: true },
    submitLabel: { type: String, required: true },
    initial: { type: Object as PropType<ProjectDraft>, required: true },
    save: {
      type: Function as PropType<(draft: ProjectDraft) => WriteResult>,
      required: true,
    },
    onReturn: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const { t } = useI18n('curd')
    const message = useMessage()
    const router = useRouter()
    const mountedRoute = router.currentRoute.value
    const { globalMainLayoutLoad } = useRuntimeGetters()
    const id = useId()
    const field = (name: string) => `${id}-${name}`
    const editor = useCurdEditor(props.initial, props.save, () => {
      message.success(t('saved'))
      props.onReturn()
    })
    const { draft } = editor

    if (reloadingDraft?.route === mountedRoute)
      draft.value = reloadingDraft.draft

    reloadingDraft = void 0

    onBeforeRouteLeave(editor.canLeave)
    onBeforeRouteUpdate(editor.canLeave)
    onBeforeUnmount(() => {
      // 工作区刷新会重挂载当前路由；仅同一次路由访问可接回草稿。
      if (
        !globalMainLayoutLoad.value &&
        router.currentRoute.value === mountedRoute &&
        editor.dirty.value
      )
        reloadingDraft = { route: mountedRoute, draft: cloneDeep(draft.value) }
    })

    const required = (key: string) => ({
      required: true,
      whitespace: true,
      trigger: 'blur',
      message: t(key),
    })
    const focusMilestone = (milestoneId?: string) => {
      void nextTick(() => {
        const target = milestoneId ? field(milestoneId) : field('add-milestone')

        document.getElementById(target)?.focus()
      })
    }
    const addMilestone = () => {
      const id = uuid()

      draft.value.milestones.push({ id, name: '', outcome: '' })
      focusMilestone(id)
    }
    const removeMilestone = (index: number) => {
      draft.value.milestones.splice(index, 1)
      focusMilestone(
        draft.value.milestones[index]?.id ?? draft.value.milestones.at(-1)?.id,
      )
    }

    return () => (
      <DemoPage title={props.title} description={t('editorIntro')}>
        <RForm {...editor.formProps} model={draft.value} labelPlacement="top">
          <NFlex vertical size={20}>
            {editor.errorNotice()}
            <NCard title={t('overview')}>
              <NGrid cols="1 560:2" responsive="self" xGap={16}>
                <NFormItemGi
                  label={t('projectName')}
                  labelProps={{ for: field('name') }}
                  path="name"
                  rule={required('nameRequired')}
                >
                  <NInput
                    v-model:value={draft.value.name}
                    inputProps={{ id: field('name'), required: true }}
                    maxlength={80}
                  />
                </NFormItemGi>
                <NFormItemGi
                  label={t('owner')}
                  labelProps={{ for: field('owner') }}
                  path="owner"
                  rule={required('ownerRequired')}
                >
                  <NInput
                    v-model:value={draft.value.owner}
                    inputProps={{ id: field('owner'), required: true }}
                    maxlength={60}
                  />
                </NFormItemGi>
              </NGrid>
              <NFormItem
                label={t('status')}
                labelProps={{ id: field('status') }}
              >
                <NRadioGroup
                  v-model:value={draft.value.status}
                  {...{
                    role: 'radiogroup',
                    'aria-labelledby': field('status'),
                  }}
                >
                  <NFlex>
                    {projectStatuses.map((status) => (
                      <NRadio key={status} value={status}>
                        {t(status)}
                      </NRadio>
                    ))}
                  </NFlex>
                </NRadioGroup>
              </NFormItem>
              <NFormItem
                label={t('summary')}
                labelProps={{ for: field('summary') }}
              >
                <NInput
                  class="curd-project-editor__summary"
                  v-model:value={draft.value.summary}
                  inputProps={{ id: field('summary') }}
                  type="textarea"
                  maxlength={500}
                  autosize
                />
              </NFormItem>
            </NCard>
            <NCard title={t('milestones')}>
              {{
                'header-extra': () => (
                  <NButton
                    {...{ id: field('add-milestone') }}
                    size="small"
                    onClick={addMilestone}
                  >
                    {t('addMilestone')}
                  </NButton>
                ),
                default: () =>
                  draft.value.milestones.length ? (
                    <NList>
                      {draft.value.milestones.map((milestone, index) => (
                        <NListItem key={milestone.id}>
                          <NFlex justify="space-between" align="center">
                            <strong>
                              {t('milestoneNumber', { number: index + 1 })}
                            </strong>
                            <NButton
                              text
                              aria-label={t('removeMilestoneNumber', {
                                number: index + 1,
                              })}
                              onClick={() => removeMilestone(index)}
                            >
                              {t('removeMilestone')}
                            </NButton>
                          </NFlex>
                          <NGrid cols="1 560:2" responsive="self" xGap={16}>
                            <NFormItemGi
                              label={t('milestoneName')}
                              labelProps={{ for: field(milestone.id) }}
                              path={`milestones.${index}.name`}
                              rule={required('milestoneRequired')}
                            >
                              <NInput
                                v-model:value={milestone.name}
                                inputProps={{
                                  id: field(milestone.id),
                                  required: true,
                                }}
                                maxlength={80}
                              />
                            </NFormItemGi>
                            <NFormItemGi
                              label={t('milestoneOutcome')}
                              labelProps={{
                                for: field(`${milestone.id}-outcome`),
                              }}
                            >
                              <NInput
                                v-model:value={milestone.outcome}
                                inputProps={{
                                  id: field(`${milestone.id}-outcome`),
                                }}
                                maxlength={120}
                              />
                            </NFormItemGi>
                          </NGrid>
                        </NListItem>
                      ))}
                    </NList>
                  ) : (
                    <NText depth={2}>{t('noMilestones')}</NText>
                  ),
              }}
            </NCard>
            <NFlex justify="end">
              <NButton disabled={editor.saving.value} onClick={props.onReturn}>
                {t('cancel')}
              </NButton>
              <NButton
                type="primary"
                attrType="submit"
                loading={editor.saving.value}
              >
                {props.submitLabel}
              </NButton>
            </NFlex>
          </NFlex>
        </RForm>
      </DemoPage>
    )
  },
})
