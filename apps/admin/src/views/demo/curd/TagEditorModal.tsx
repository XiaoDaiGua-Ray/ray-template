import { useI18n } from '@/hooks/template/useI18n'
import { RForm } from '@ray-template/ui/form'
import { NButton, NFlex, NFormItem, NInput, NModal, useMessage } from 'naive-ui'
import type { InputInst } from 'naive-ui'
import type { PropType } from 'vue'
import { useCurdEditor } from './interactions'
import type { WriteResult } from './interactions'
import type { TagDraft } from './records'

export type TagAction = {
  initial: TagDraft
  title: 'createTag' | 'editTag'
  submit: 'create' | 'saveChanges'
  save: (draft: TagDraft) => WriteResult
}

export default defineComponent({
  name: 'TagEditorModal',
  props: {
    action: { type: Object as PropType<TagAction>, required: true },
    onClosed: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const { t } = useI18n('curd')
    const message = useMessage()
    const show = ref(true)
    const firstInput = shallowRef<InputInst>()
    const nameId = useId()
    const noteId = useId()
    const editor = useCurdEditor(
      props.action.initial,
      props.action.save,
      () => {
        show.value = false
        message.success(t('saved'))
      },
    )
    const close = async () => {
      if (await editor.canLeave()) show.value = false
    }

    onBeforeRouteLeave(editor.canLeave)
    onBeforeRouteUpdate(editor.canLeave)

    return () => (
      <NModal
        show={show.value}
        preset="card"
        title={t(props.action.title)}
        aria-label={t(props.action.title)}
        style={{ width: 'min(460px, calc(100vw - 32px))' }}
        maskClosable={false}
        onUpdateShow={(open) => {
          if (!open) void close()
        }}
        onAfterEnter={() => firstInput.value?.focus()}
        onAfterLeave={props.onClosed}
      >
        <RForm
          {...editor.formProps}
          model={editor.draft.value}
          labelPlacement="top"
        >
          {editor.errorNotice()}
          <NFormItem
            label={t('name')}
            labelProps={{ for: nameId }}
            path="name"
            rule={{
              required: true,
              whitespace: true,
              trigger: 'blur',
              message: t('nameRequired'),
            }}
          >
            <NInput
              ref={firstInput}
              v-model:value={editor.draft.value.name}
              inputProps={{ id: nameId, required: true }}
              maxlength={60}
            />
          </NFormItem>
          <NFormItem label={t('tagNote')} labelProps={{ for: noteId }}>
            <NInput
              v-model:value={editor.draft.value.note}
              inputProps={{ id: noteId }}
              type="textarea"
              maxlength={200}
              autosize={{ minRows: 2, maxRows: 4 }}
            />
          </NFormItem>
          <NFlex justify="end">
            <NButton disabled={editor.saving.value} onClick={close}>
              {t('cancel')}
            </NButton>
            <NButton
              type="primary"
              attrType="submit"
              loading={editor.saving.value}
            >
              {t(props.action.submit)}
            </NButton>
          </NFlex>
        </RForm>
      </NModal>
    )
  },
})
