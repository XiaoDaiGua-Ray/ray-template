import './index.scss'
import { AdminApiError } from '@/api/admin/client'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import { useI18n } from '@/hooks'
import { getStaticAppRoutes } from '@/router/app-route-modules'
import { exportRouteConfig, parseRouteConfig } from '@/router/config/contract'
import type { RouteConfig } from '@/router/config/schema'
import {
  activateRemoteRouteSource,
  readRouteEditorSnapshot,
  remoteRoutesReadOnly,
  remoteRouteUrl,
  routeSourceStatus,
  saveRemoteRouteConfig,
  saveRouteSource,
  serverRoutesRequired,
} from '@/router/config/source'
import type { RouteSource } from '@/router/config/source'
import { routeViewCatalog } from '@/router/config/views'
import { joinRoutePath } from '@/router/utils/join-route-path'
import {
  NAlert,
  NButton,
  NCard,
  NFlex,
  NFormItem,
  NInput,
  NRadio,
  NRadioGroup,
  NSelect,
  NTag,
} from 'naive-ui'
import { downloadJson } from './download-json'
import { useRouteDraftGuard } from './use-draft-guard'

export default defineComponent({
  name: 'RouteManagement',
  setup() {
    const { t } = useI18n('routeManagement')
    let revision: string | undefined
    const remoteReady = ref(false)
    const source = ref<RouteSource>(routeSourceStatus.requested)
    const draft = ref('')
    const baseline = ref('')
    const checked = shallowRef<RouteConfig>()
    const error = ref('')
    const busy = ref(false)
    const saving = ref(false)
    const file = useTemplateRef<HTMLInputElement>('file')
    const editorId = useId()
    const resultId = useId()
    const pathId = useId()
    const titleId = useId()
    const viewId = useId()
    const newPage = reactive({ path: '', title: '', component: 'dashboard' })
    const confirmDiscard = useRouteDraftGuard(
      () => draft.value !== baseline.value || !!newPage.path || !!newPage.title,
      () => saving.value,
    )
    const viewOptions = routeViewCatalog.map(({ id }) => ({
      label: id,
      value: id,
    }))

    const report = (reason: unknown) => {
      checked.value = void 0

      if (reason instanceof SyntaxError) {
        const location = /\bline (\d+)\s*,?\s*column (\d+)\b/iu.exec(
          reason.message,
        )

        error.value = location
          ? t('jsonSyntaxAt', { line: location[1], column: location[2] })
          : t('jsonSyntax')

        return
      }

      error.value =
        reason instanceof AdminApiError && reason.key === 'editConflict'
          ? t('editConflict')
          : reason instanceof Error
            ? reason.message
            : String(reason)
    }
    const setDraft = (config: RouteConfig) => {
      draft.value = JSON.stringify(config, null, 2)
      checked.value = config
      error.value = ''
    }
    const replaceDraft = (config: RouteConfig) => {
      setDraft(config)
      baseline.value = draft.value
      Object.assign(newPage, { path: '', title: '', component: 'dashboard' })
    }
    const loadStatic = () => {
      try {
        replaceDraft(exportRouteConfig(getStaticAppRoutes()))
      } catch (reason) {
        report(reason)
      }
    }
    const replaceAfterConfirmation = async (
      load: () => void | Promise<void>,
    ) => {
      if (!busy.value && (await confirmDiscard()) && !busy.value) await load()
    }

    const validate = () => {
      try {
        const config = parseRouteConfig(draft.value)

        checked.value = config
        error.value = ''

        return config
      } catch (reason) {
        report(reason)
      }
    }
    const selectDraftSource = () => {
      if (remoteRoutesReadOnly && source.value !== 'local')
        source.value = 'local'
      else if (source.value === 'static') source.value = 'remote'
    }
    const addPage = (event: Event) => {
      event.preventDefault()

      if (busy.value) return

      const config = validate()

      if (!config) return

      const page = {
        path: newPage.path.trim(),
        component: newPage.component,
        meta: { noLocalTitle: newPage.title.trim() },
      }

      try {
        setDraft(
          parseRouteConfig(
            JSON.stringify({ ...config, routes: [...config.routes, page] }),
          ),
        )
        newPage.path = ''
        newPage.title = ''

        selectDraftSource()
      } catch (reason) {
        report(reason)
      }
    }

    const readFile = async (event: Event) => {
      const input = event.currentTarget as HTMLInputElement
      const selected = input.files?.[0]

      input.value = ''

      if (!selected || busy.value) return

      busy.value = true

      try {
        if (selected.size > 256 * 1024) throw new Error(t('fileLimit'))

        const imported = await selected.text()

        if (!(await confirmDiscard())) return

        draft.value = imported
        Object.assign(newPage, { path: '', title: '', component: 'dashboard' })

        selectDraftSource()

        validate()
      } catch (reason) {
        report(reason)
      } finally {
        busy.value = false
      }
    }
    const loadRemote = async (useDraft = true) => {
      remoteReady.value = false
      busy.value = true

      try {
        const snapshot = await readRouteEditorSnapshot()

        revision = snapshot.revision
        remoteReady.value = true

        if (useDraft) replaceDraft(snapshot.config)
      } catch (reason) {
        report(reason)
      } finally {
        busy.value = false
      }
    }

    if (routeSourceStatus.active === 'remote') void loadRemote()
    else {
      if (routeSourceStatus.config) replaceDraft(routeSourceStatus.config)
      else loadStatic()

      if (!remoteRoutesReadOnly) void loadRemote(false)
    }

    const apply = async () => {
      if (busy.value) return

      const selectedSource = source.value
      const readOnly = selectedSource === 'remote' && remoteRoutesReadOnly
      const usesDraft = selectedSource !== 'static' && !readOnly

      if (!usesDraft && !(await confirmDiscard())) return

      if (busy.value || source.value !== selectedSource) return

      const config = usesDraft ? validate() : void 0

      if (usesDraft && !config) return

      try {
        busy.value = true
        saving.value = true

        if (readOnly) await activateRemoteRouteSource()
        else if (selectedSource === 'remote' && config)
          await saveRemoteRouteConfig(config, revision)
        else saveRouteSource(selectedSource, config)
      } catch (reason) {
        report(reason)
      } finally {
        busy.value = false
        saving.value = false
      }
    }

    const summary = computed(() => {
      const entries: { path: string; component: string; depth: number }[] = []
      const visit = (
        records: RouteConfig['routes'],
        parent = '',
        depth = 0,
      ) => {
        for (const route of records) {
          const path = joinRoutePath(parent, route.path)

          entries.push({
            path,
            component:
              route.component ??
              route.redirect ??
              (route.children ? t('group') : t('external')),
            depth,
          })

          if (route.children) visit(route.children, path, depth + 1)
        }
      }

      if (checked.value) visit(checked.value.routes)

      return entries
    })

    return () => (
      <section class="route-management">
        <AppPageHeader
          eyebrow={t('eyebrow')}
          title={t('title')}
          description={t('description')}
        >
          <NTag
            type={routeSourceStatus.error ? 'warning' : 'info'}
            bordered={false}
            themeOverrides={{
              textColorInfo: 'var(--r-text)',
              textColorWarning: 'var(--r-text)',
            }}
          >
            {t('active', { source: t(routeSourceStatus.active) })}
          </NTag>
        </AppPageHeader>

        {routeSourceStatus.error && (
          <NAlert type="warning" title={t('fallback')}>
            {routeSourceStatus.error}
          </NAlert>
        )}

        <NCard title={t('source')}>
          <NFlex align="center" justify="space-between">
            <NRadioGroup
              class="route-management__source-options"
              v-model:value={source.value}
              disabled={busy.value}
              aria-label={t('source')}
            >
              <NFlex size={[12, 8]}>
                {!serverRoutesRequired && (
                  <>
                    <NRadio value="static">{t('static')}</NRadio>
                    <NRadio value="local">{t('local')}</NRadio>
                  </>
                )}
                <NRadio value="remote" disabled={!remoteRouteUrl}>
                  {t('remote')}
                </NRadio>
              </NFlex>
            </NRadioGroup>
            <NButton
              type="primary"
              onClick={apply}
              disabled={
                busy.value ||
                (source.value === 'remote' &&
                  (!remoteRouteUrl ||
                    (!remoteRoutesReadOnly && !remoteReady.value)))
              }
            >
              {t(
                source.value === 'remote' && remoteRoutesReadOnly
                  ? 'activateRemote'
                  : 'apply',
              )}
            </NButton>
          </NFlex>
          <p class="route-management__hint">
            {t(
              source.value === 'remote' && remoteRoutesReadOnly
                ? 'readOnlyHint'
                : `${source.value}Hint`,
            )}
          </p>
          {remoteRouteUrl && (
            <code class="route-management__endpoint">{remoteRouteUrl}</code>
          )}
        </NCard>

        <div class="route-management__workspace">
          <NCard title={t('manifest')}>
            <NFlex class="route-management__tools">
              <NButton
                size="small"
                disabled={busy.value}
                onClick={() => void replaceAfterConfirmation(loadStatic)}
              >
                {t('loadStatic')}
              </NButton>
              {remoteRouteUrl && (
                <NButton
                  size="small"
                  disabled={busy.value}
                  onClick={() => void replaceAfterConfirmation(loadRemote)}
                >
                  {t('loadRemote')}
                </NButton>
              )}
              <NButton
                size="small"
                disabled={busy.value}
                onClick={() => file.value?.click()}
              >
                {t('import')}
              </NButton>
              <input
                ref="file"
                type="file"
                accept=".json,application/json"
                hidden
                onChange={readFile}
              />
              <NButton
                size="small"
                onClick={() => {
                  const config = validate()

                  if (config) downloadJson('routes.json', config)
                }}
              >
                {t('export')}
              </NButton>
            </NFlex>
            <details class="route-management__add">
              <summary>{t('quickAdd')}</summary>
              <form onSubmit={addPage} autocomplete="off">
                <NFormItem
                  label={t('pagePath')}
                  labelProps={{ for: pathId }}
                  showFeedback={false}
                >
                  <NInput
                    v-model:value={newPage.path}
                    disabled={busy.value}
                    placeholder="/reports"
                    inputProps={{ id: pathId, required: true }}
                  />
                </NFormItem>
                <NFormItem
                  label={t('pageTitle')}
                  labelProps={{ for: titleId }}
                  showFeedback={false}
                >
                  <NInput
                    v-model:value={newPage.title}
                    disabled={busy.value}
                    inputProps={{ id: titleId, required: true }}
                  />
                </NFormItem>
                <NFormItem
                  label={t('pageView')}
                  labelProps={{ id: viewId }}
                  showFeedback={false}
                >
                  <NSelect
                    v-model:value={newPage.component}
                    disabled={busy.value}
                    options={viewOptions}
                    filterable
                    aria-labelledby={viewId}
                  />
                </NFormItem>
                <NButton
                  attrType="submit"
                  secondary
                  type="primary"
                  disabled={busy.value}
                >
                  {t('addPage')}
                </NButton>
              </form>
            </details>
            <NFormItem
              label={t('editor')}
              labelProps={{ for: editorId }}
              showFeedback={false}
            >
              <NInput
                class="route-management__editor"
                type="textarea"
                value={draft.value}
                disabled={busy.value}
                rows={19}
                inputProps={{
                  id: editorId,
                  spellcheck: false,
                  'aria-describedby': resultId,
                }}
                onUpdateValue={(value) => {
                  draft.value = value
                  selectDraftSource()
                  checked.value = void 0
                  error.value = ''
                }}
              />
            </NFormItem>
            <NFlex align="center" class="route-management__tools">
              <NButton type="primary" secondary onClick={validate}>
                {t('validate')}
              </NButton>
              <span id={resultId} role="status">
                {checked.value
                  ? t('valid', { count: summary.value.length })
                  : t('editHint')}
              </span>
            </NFlex>
            {error.value && (
              <NAlert type="error" title={t('invalid')} {...{ role: 'alert' }}>
                <pre class="route-management__error">{error.value}</pre>
              </NAlert>
            )}
          </NCard>

          <NCard title={t('contract')} class="route-management__contract">
            <p>{t('contractHint')}</p>
            <NFlex>
              <NButton
                size="small"
                onClick={async () => {
                  try {
                    const { getRouteJsonSchema } =
                      await import('@/router/config/json-schema')

                    downloadJson(
                      'route-config.schema.json',
                      getRouteJsonSchema(),
                    )
                  } catch (reason) {
                    report(reason)
                  }
                }}
              >
                JSON Schema
              </NButton>
              <NButton
                size="small"
                onClick={() =>
                  downloadJson('route-views.json', routeViewCatalog)
                }
              >
                {t('views')}
              </NButton>
            </NFlex>
            <h3>{t('preview')}</h3>
            {summary.value.length > 0 ? (
              <ul class="route-management__routes">
                {summary.value.map(({ path, component, depth }, index) => (
                  <li
                    key={index}
                    style={{
                      paddingInlineStart: `${Math.min(depth, 4) * 12 + 8}px`,
                    }}
                  >
                    <code>{path}</code>
                    <small>{component}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t('previewEmpty')}</p>
            )}
          </NCard>
        </div>
      </section>
    )
  },
})
