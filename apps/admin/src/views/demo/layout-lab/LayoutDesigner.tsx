import './index.scss'
import { useI18n } from '@/hooks/template/useI18n'
import {
  generateLayoutSource,
  isReservedLayoutFileId,
  layoutDefinitionsDirectory,
  layoutFileName,
  layoutWriteEndpoint,
} from '@/layout/designer'
import type { LayoutDesign } from '@/layout/designer'
import { useLayout } from '@/layout/useLayout'
import { NButton, NCard, NCheckbox, NInput } from 'naive-ui'
import LayoutCanvas from './LayoutCanvas'

const localProject =
  import.meta.env.DEV &&
  __LAYOUT_PROJECT_WRITER__ &&
  window.self === window.top &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

export default defineComponent({
  name: 'LayoutDesigner',
  setup() {
    const { t } = useI18n('layout.designer')
    const design = reactive<LayoutDesign>({
      id: 'my-workspace',
      label: t('defaultName'),
      rows: [],
      bottomRows: [],
      selectable: true,
      sidebar: 'none',
      footer: false,
    })
    const { layouts } = useLayout()
    const registered = computed(() =>
      layouts.value.some((layout) => layout.id === design.id),
    )
    const busy = ref(false)
    const notice = ref('')
    const writtenId = ref('')
    const source = computed(() => {
      try {
        return generateLayoutSource(design)
      } catch {
        return ''
      }
    })

    async function generate() {
      if (busy.value || !source.value || registered.value) return

      busy.value = true
      notice.value = ''
      const snapshot: LayoutDesign = {
        ...design,
        rows: design.rows.map((row) => [...row]),
        bottomRows: (design.bottomRows ?? []).map((row) => [...row]),
      }

      try {
        if (localProject) {
          const response = await fetch(layoutWriteEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Ray-Layout-Write': '1',
            },
            body: JSON.stringify(snapshot),
          })

          if (!response.ok)
            throw new Error(response.status === 409 ? 'exists' : 'write')

          writtenId.value = snapshot.id
          notice.value = t('written', {
            path:
              layoutDefinitionsDirectory + '/' + layoutFileName(snapshot.id),
          })
        } else {
          const url = URL.createObjectURL(
            new Blob([generateLayoutSource(snapshot)], {
              type: 'text/plain;charset=utf-8',
            }),
          )
          const link = document.createElement('a')

          link.href = url
          link.download = layoutFileName(snapshot.id)
          link.click()
          setTimeout(() => URL.revokeObjectURL(url), 1000)
          notice.value = t('downloaded', { name: link.download })
        }
      } catch (error) {
        notice.value = t(
          error instanceof Error && error.message === 'exists'
            ? 'exists'
            : 'writeError',
        )
      } finally {
        busy.value = false
      }
    }

    return () => (
      <NCard title={t('title')} class="layout-designer">
        <LayoutCanvas
          design={design}
          onArrange={(patch) => Object.assign(design, patch)}
        />
        <div class="layout-designer__project">
          <div class="layout-designer__fields">
            <label>
              {t('id')}
              <NInput
                inputProps={{ 'aria-label': t('id') }}
                value={design.id}
                onUpdateValue={(value) => {
                  design.id = value
                  writtenId.value = ''
                  notice.value = ''
                }}
              />
            </label>
            <label>
              {t('name')}
              <NInput
                inputProps={{ 'aria-label': t('name') }}
                value={design.label}
                onUpdateValue={(value) => {
                  design.label = value
                }}
              />
            </label>
          </div>
          <div class="layout-designer__buttons">
            <NCheckbox
              checked={design.autoRegister ?? true}
              onUpdateChecked={(value) => {
                design.autoRegister = value
              }}
            >
              {t('autoRegister')}
            </NCheckbox>
            <NCheckbox
              checked={design.selectable}
              onUpdateChecked={(value) => {
                design.selectable = value
              }}
            >
              {t('selectable')}
            </NCheckbox>
          </div>
          <p>{t(localProject ? 'local' : 'downloadHint')}</p>
          <code>
            {layoutDefinitionsDirectory}/
            {source.value ? layoutFileName(design.id) : '…'}
          </code>
          <div class="layout-designer__buttons">
            <NButton
              type="primary"
              disabled={
                !source.value ||
                registered.value ||
                writtenId.value === design.id
              }
              loading={busy.value}
              onClick={generate}
            >
              {t(localProject ? 'generate' : 'download')}
            </NButton>
          </div>
          {registered.value && writtenId.value !== design.id && (
            <p>{t('duplicate')}</p>
          )}
          {!source.value && (
            <p>
              {t(isReservedLayoutFileId(design.id) ? 'reservedId' : 'invalid')}
            </p>
          )}
          <p role="status">{notice.value}</p>
        </div>
        {source.value && (
          <details>
            <summary>{t('source')}</summary>
            <pre class="r-demo-code">
              <code>{source.value}</code>
            </pre>
          </details>
        )}
      </NCard>
    )
  },
})
