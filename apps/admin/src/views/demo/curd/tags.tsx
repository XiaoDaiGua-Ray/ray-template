import { useI18n } from '@/hooks/template/useI18n'
import { RTablePro } from '@ray-template/ui/table-pro'
import {
  NButton,
  NDescriptions,
  NDescriptionsItem,
  NDrawer,
  NDrawerContent,
  NFlex,
  useMessage,
} from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import DemoPage from '../components/DemoPage'
import { useCurdConfirmation } from './interactions'
import { useTags } from './records'
import type { Tag } from './records'
import TagEditorModal from './TagEditorModal'
import type { TagAction } from './TagEditorModal'

export default defineComponent({
  name: 'CurdTags',
  setup() {
    const { t } = useI18n('curd')
    const message = useMessage()
    const tags = useTags()
    const confirm = useCurdConfirmation()
    const action = shallowRef<TagAction>()
    const detail = shallowRef<Tag>()
    const drawerOpen = ref(false)
    const createButtonId = useId()

    const openCreate = () => {
      action.value = {
        initial: { name: '', note: '' },
        title: 'createTag',
        submit: 'create',
        save: tags.create,
      }
    }
    const openEdit = ({ id, name, note }: Tag) => {
      action.value = {
        initial: { name, note },
        title: 'editTag',
        submit: 'saveChanges',
        save: (draft) => tags.update(id, draft),
      }
    }
    const openDetail = (tag: Tag) => {
      detail.value = tag
      drawerOpen.value = true
    }
    const remove = async (tag: Tag) => {
      const accepted = await confirm(
        t('deleteTitle'),
        t('deleteTag', { name: tag.name }),
        t('delete'),
        t('cancel'),
      )

      if (!accepted) return

      const error = tags.remove(tag.id)

      if (error) {
        message.error(t(error))

        return
      }

      message.success(t('deleted'))
      await nextTick()
      document.getElementById(createButtonId)?.focus()
    }
    const columns = computed<DataTableColumns<Tag>>(() => [
      {
        title: t('name'),
        key: 'name',
        minWidth: 112,
        render: (tag) => (
          <NButton text type="primary" onClick={() => openDetail(tag)}>
            {tag.name}
          </NButton>
        ),
      },
      {
        title: t('tagNote'),
        key: 'note',
        minWidth: 140,
        ellipsis: { tooltip: true },
        render: ({ note }) => note || '—',
      },
      {
        title: t('actions'),
        key: 'actions',
        width: 164,
        render: (tag) => (
          <NFlex size={12} wrap={false}>
            <NButton text onClick={() => openEdit(tag)}>
              {t('edit')}
            </NButton>
            <NButton text type="error" onClick={() => remove(tag)}>
              {t('delete')}
            </NButton>
          </NFlex>
        ),
      },
    ])

    return () => (
      <DemoPage title={t('tagsTitle')} description={t('tagsIntro')}>
        <RTablePro
          data={tags.rows.value}
          columns={columns.value}
          pagination={false}
          tool={false}
          scrollX={440}
        >
          {{
            toolbar: () => (
              <NButton
                {...{ id: createButtonId }}
                type="primary"
                onClick={openCreate}
              >
                {t('createTag')}
              </NButton>
            ),
            empty: () => t('noTags'),
          }}
        </RTablePro>
        {action.value && (
          <TagEditorModal
            action={action.value}
            onClosed={() => {
              action.value = void 0
            }}
          />
        )}
        <NDrawer
          v-model:show={drawerOpen.value}
          width="min(420px, 100vw)"
          aria-label={t('tagDetail')}
          onAfterLeave={() => {
            detail.value = void 0
          }}
        >
          {detail.value && (
            <NDrawerContent title={detail.value.name}>
              {{
                default: () => (
                  <NDescriptions column={1} labelPlacement="top">
                    <NDescriptionsItem label={t('tagNote')}>
                      {detail.value?.note || '—'}
                    </NDescriptionsItem>
                  </NDescriptions>
                ),
                footer: () => (
                  <NButton onClick={() => (drawerOpen.value = false)}>
                    {t('close')}
                  </NButton>
                ),
              }}
            </NDrawerContent>
          )}
        </NDrawer>
      </DemoPage>
    )
  },
})
