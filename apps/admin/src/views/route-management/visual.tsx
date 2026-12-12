import './index.scss'
import { getUserOptions } from '@/api/admin'
import { AdminApiError } from '@/api/admin/client'
import type { UserOptions } from '@/api/admin/contracts'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import { useAccess, useI18n } from '@/hooks'
import { getStaticAppRoutes } from '@/router/app-route-modules'
import { exportRouteConfig, parseRouteConfig } from '@/router/config/contract'
import type { RouteConfigRecord } from '@/router/config/schema'
import {
  readRouteEditorSnapshot,
  remoteRoutesReadOnly,
  routeSourceStatus,
  saveRemoteRouteConfig,
} from '@/router/config/source'
import { findRouteView, routeViewCatalog } from '@/router/config/views'
import { joinRoutePath } from '@/router/utils/join-route-path'
import { orderRoutes } from '@/router/utils/order-routes'
import {
  NAlert,
  NButton,
  NCard,
  NDropdown,
  NFlex,
  NFormItem,
  NInput,
  NPopconfirm,
  NSelect,
  NSwitch,
  NTag,
  NTree,
} from 'naive-ui'
import type { TreeOption } from 'naive-ui'
import { downloadJson } from './download-json'
import { useRouteDraftGuard } from './use-draft-guard'

type Kind = 'page' | 'group' | 'redirect' | 'external'

const kinds: Kind[] = ['page', 'group', 'redirect', 'external']
const viewOptions = routeViewCatalog.map(({ id }) => ({ label: id, value: id }))
const getKind = (record: RouteConfigRecord): Kind =>
  record.children
    ? 'group'
    : record.component
      ? 'page'
      : record.redirect !== void 0
        ? 'redirect'
        : 'external'

export default defineComponent({
  name: 'RouteManagementVisual',
  setup() {
    const { t } = useI18n('routeManagement')
    const { hasPermission } = useAccess()
    const saving = ref(false)
    const loading = ref(false)
    let revision: string | undefined
    const remoteReady = ref(false)
    const loaded = ref(false)
    const text = (key: string) => t<string>(key)
    const { t: translate, te } = useI18n()
    const records = ref<RouteConfigRecord[]>([])
    const baseline = ref('[]')
    const confirmDiscard = useRouteDraftGuard(
      () => JSON.stringify(records.value) !== baseline.value,
      () => saving.value,
    )
    const selected = ref<number>()
    const expanded = ref<(string | number)[]>([])
    const error = ref('')
    const valid = ref(false)
    const ids = new WeakMap<RouteConfigRecord, number>()
    let sequence = 0
    const id = useId()
    const keyFor = (record: RouteConfigRecord) => {
      const key = ids.get(record) ?? ++sequence

      ids.set(record, key)

      return key
    }
    const tree = computed(() => {
      const entries = new Map<
        number,
        {
          record: RouteConfigRecord
          siblings: RouteConfigRecord[]
          index: number
          path: string
        }
      >()
      const visit = (list: RouteConfigRecord[], parent = ''): TreeOption[] =>
        list.map((record, index) => {
          const key = keyFor(record)
          const path = joinRoutePath(parent, record.path)
          const { i18nKey, noLocalTitle } = record.meta
          const label = i18nKey ? translate(i18nKey) : noLocalTitle

          entries.set(key, { record, siblings: list, index, path })

          return {
            key,
            label: `${label || text(`kind.${getKind(record)}`)} · ${path}`,
            children: record.children && visit(record.children, path),
          }
        })
      const options = visit(records.value)

      return { entries, options }
    })
    const current = computed(() => tree.value.entries.get(selected.value ?? 0))
    const availableRoles = shallowRef<UserOptions['roles']>()
    const loadingRoles = ref(false)
    let roleRequest: AbortController | undefined

    const loadRoles = async () => {
      roleRequest?.abort()
      availableRoles.value = void 0
      loadingRoles.value = hasPermission('users:read')

      if (!loadingRoles.value) return

      const request = new AbortController()

      roleRequest = request

      try {
        const { roles } = await getUserOptions(request.signal)

        if (!request.signal.aborted) availableRoles.value = roles
      } catch {
        // 角色仅用于输入提示，读取失败时仍可编辑原有标识或手动添加。
      } finally {
        if (!request.signal.aborted) loadingRoles.value = false
      }
    }

    onScopeDispose(() => roleRequest?.abort())
    const roleOptions = computed(() => {
      const labels = new Map<string | number, string>()

      if (!availableRoles.value) labels.set('admin', 'admin')

      for (const { value, label, labelKey } of availableRoles.value ?? []) {
        const name = labelKey && te?.(labelKey) ? translate(labelKey) : label

        // 分配账号时的 disabled 不影响路由可见性，角色值按原类型保存。
        labels.set(value, name && name !== value ? `${name} · ${value}` : value)
      }

      for (const value of current.value?.record.meta.role ?? []) {
        if (!labels.has(value)) labels.set(value, String(value))
      }

      return Array.from(labels, ([value, label]) => ({ value, label }))
    })
    const clearResult = () => {
      error.value = ''
      valid.value = false
    }
    const report = (reason: unknown) => {
      error.value =
        reason instanceof AdminApiError && reason.key === 'editConflict'
          ? text('editConflict')
          : reason instanceof Error
            ? reason.message
            : String(reason)
      valid.value = false
    }
    const load = async () => {
      if (loading.value || saving.value) return

      loading.value = true
      void loadRoles()

      try {
        remoteReady.value = false
        const activeRemote = routeSourceStatus.active === 'remote'
        const snapshot = activeRemote ? await readRouteEditorSnapshot() : void 0
        const config =
          snapshot?.config ??
          routeSourceStatus.config ??
          exportRouteConfig(getStaticAppRoutes())

        records.value = orderRoutes(structuredClone(config.routes))
        baseline.value = JSON.stringify(records.value)
        selected.value = tree.value.options[0]?.key as number | undefined
        expanded.value = []
        clearResult()
        loaded.value = true

        if (!remoteRoutesReadOnly) {
          revision = (snapshot ?? (await readRouteEditorSnapshot())).revision
          remoteReady.value = true
        }
      } catch (reason) {
        report(reason)
      } finally {
        loading.value = false
      }
    }

    watch(records, clearResult, { deep: true })
    void load()

    const validate = () => {
      try {
        const config = parseRouteConfig(
          JSON.stringify({ version: 1, routes: records.value }),
        )

        valid.value = true
        error.value = ''

        return config
      } catch (reason) {
        report(reason)
      }
    }
    const apply = async () => {
      if (
        !remoteReady.value ||
        !loaded.value ||
        loading.value ||
        saving.value ||
        !hasPermission('routes:write')
      )
        return

      const config = validate()

      if (!config) return

      try {
        saving.value = true
        await saveRemoteRouteConfig(config, revision)
      } catch (reason) {
        report(reason)
      } finally {
        saving.value = false
      }
    }
    const add = (kind: Kind, parent?: RouteConfigRecord) => {
      const list = parent?.children ?? records.value
      const record: RouteConfigRecord = {
        path: '',
        meta: {},
      }

      if (kind === 'page') record.component = 'dashboard'

      if (kind === 'group') {
        record.component = 'layout'
        record.children = []
      }

      if (kind === 'redirect') record.redirect = ''

      if (kind === 'external') record.meta.windowOpen = ''

      if (!parent && list.length)
        record.meta.order = (list.at(-1)?.meta.order ?? 0) + 1

      list.push(record)
      selected.value = keyFor(list[list.length - 1])

      if (parent && !expanded.value.includes(keyFor(parent)))
        expanded.value.push(keyFor(parent))
    }
    const move = (offset: number) => {
      if (!current.value) return

      const { record, siblings, index } = current.value
      const next = index + offset

      if (next < 0 || next >= siblings.length) return

      siblings.splice(index, 1)
      siblings.splice(next, 0, record)

      // 顶级菜单运行时按 order 排序，移动后让顺序与树一致。
      if (siblings === records.value)
        siblings.forEach((item, index) => (item.meta.order = index))
    }
    const remove = () => {
      if (!current.value) return

      const { siblings, index } = current.value

      siblings.splice(index, 1)
      const next = siblings[Math.min(index, siblings.length - 1)]

      selected.value = next ? keyFor(next) : void 0
    }
    const input = (
      field: string,
      value: string,
      update: (value: string) => void,
    ) => (
      <NFormItem
        label={text(field)}
        labelProps={{ for: `${id}-${field}` }}
        showFeedback={false}
      >
        <NInput
          value={value}
          inputProps={{ id: `${id}-${field}` }}
          onUpdateValue={update}
        />
      </NFormItem>
    )
    const addMenu = (label: string, parent?: RouteConfigRecord) => (
      <NDropdown
        trigger="click"
        options={kinds.map((key) => ({ key, label: text(`kind.${key}`) }))}
        onSelect={(key: Kind) => add(key, parent)}
      >
        <NButton size="small" secondary type="primary" aria-haspopup="menu">
          {text(label)}
        </NButton>
      </NDropdown>
    )
    const edit = (record: RouteConfigRecord) => {
      const kind = getKind(record)
      const meta = record.meta
      const roles = meta.role ?? []

      return (
        <div class="route-management__fields">
          {input('pagePath', record.path, (value) => (record.path = value))}
          {input(
            'literalTitle',
            String(meta.noLocalTitle ?? ''),
            (value) => (meta.noLocalTitle = value || void 0),
          )}
          {input(
            'i18nKey',
            meta.i18nKey ?? '',
            (value) => (meta.i18nKey = value || void 0),
          )}
          {input(
            'routeName',
            record.name ?? '',
            (value) => (record.name = value || void 0),
          )}
          {kind === 'page' && (
            <NFormItem
              label={text('pageView')}
              showFeedback={false}
              labelProps={{ id: `${id}-view` }}
            >
              <NSelect
                value={record.component}
                options={viewOptions}
                aria-labelledby={`${id}-view`}
                filterable
                onUpdateValue={(value: string) => {
                  record.component = value

                  if (meta.keepAlive) record.name = findRouteView(value)?.name
                }}
              />
            </NFormItem>
          )}
          {kind === 'redirect' &&
            input(
              'redirectTarget',
              record.redirect ?? '',
              (value) => (record.redirect = value),
            )}
          {kind === 'external' &&
            input(
              'externalUrl',
              meta.windowOpen ?? '',
              (value) => (meta.windowOpen = value),
            )}
          {input(
            'routeIcon',
            meta.icon ?? '',
            (value) => (meta.icon = value || void 0),
          )}
          <NFormItem
            class="route-management__roles"
            label={text('roles')}
            labelProps={{ id: `${id}-roles` }}
            showFeedback={!loadingRoles.value && !availableRoles.value}
            feedback={text('manualRoles')}
          >
            <NSelect
              multiple
              filterable
              tag
              value={roles}
              options={roleOptions.value}
              loading={loadingRoles.value}
              aria-labelledby={`${id}-roles`}
              placeholder={text('rolesHint')}
              onUpdateValue={(value: (string | number)[]) =>
                (meta.role = value)
              }
            />
          </NFormItem>
          <NFormItem label={text('hidden')} showFeedback={false}>
            <NSwitch
              value={!!meta.hidden}
              aria-label={text('hidden')}
              onUpdateValue={(value) => (meta.hidden = value)}
            />
          </NFormItem>
          {kind === 'page' && (
            <NFormItem label={text('keepAlive')} showFeedback={false}>
              <NSwitch
                value={!!meta.keepAlive}
                aria-label={text('keepAlive')}
                onUpdateValue={(value) => {
                  meta.keepAlive = value

                  if (value && record.component)
                    record.name = findRouteView(record.component)?.name
                }}
              />
            </NFormItem>
          )}
        </div>
      )
    }

    return () => (
      <section class="route-management route-management--visual">
        <AppPageHeader
          eyebrow={text('eyebrow')}
          title={text('visualTitle')}
          description={text(
            remoteRoutesReadOnly ? 'readOnlyHint' : 'visualHint',
          )}
        >
          <NTag
            type="info"
            bordered={false}
            themeOverrides={{ textColorInfo: 'var(--r-text)' }}
          >
            {t('active', { source: text(routeSourceStatus.active) })}
          </NTag>
        </AppPageHeader>
        {routeSourceStatus.error && (
          <NAlert type="warning" title={text('fallback')}>
            {routeSourceStatus.error}
          </NAlert>
        )}
        <div class="route-management__draft">
          <div
            class="route-management__draft-actions"
            role="group"
            aria-label={text('visualDraft')}
          >
            <NButton
              type="primary"
              onClick={apply}
              loading={saving.value}
              disabled={
                !remoteReady.value ||
                !loaded.value ||
                loading.value ||
                !hasPermission('routes:write')
              }
            >
              {text('apply')}
            </NButton>
            <NButton
              secondary
              onClick={validate}
              disabled={!loaded.value || loading.value || saving.value}
            >
              {text('validateDraft')}
            </NButton>
            <NButton
              disabled={!loaded.value || loading.value || saving.value}
              onClick={() => {
                const config = validate()

                if (config) downloadJson('routes.json', config)
              }}
            >
              {text('export')}
            </NButton>
            <NButton
              disabled={loading.value || saving.value}
              onClick={async () => {
                if (await confirmDiscard()) await load()
              }}
            >
              {text('resetDraft')}
            </NButton>
          </div>
          <span role="status">{valid.value ? text('draftValid') : ''}</span>
        </div>
        {error.value && (
          <NAlert type="error" title={text('invalid')} {...{ role: 'alert' }}>
            <pre class="route-management__error">{error.value}</pre>
          </NAlert>
        )}
        <div
          class="route-management__workspace route-management__workspace--visual"
          inert={loading.value || saving.value}
          aria-busy={loading.value || saving.value}
        >
          <NCard
            size="small"
            title={text('preview')}
            headerExtra={() => addMenu('addRoot')}
          >
            <NTree
              class="route-management__tree"
              blockLine
              blockNode
              indent={14}
              data={tree.value.options}
              selectedKeys={selected.value === void 0 ? [] : [selected.value]}
              v-model:expandedKeys={expanded.value}
              onUpdateSelectedKeys={(keys) =>
                (selected.value = keys[0] as number | undefined)
              }
            />
          </NCard>
          <NCard size="small" title={text('editNode')}>
            {current.value ? (
              <>
                <NFlex
                  size={8}
                  align="center"
                  class="route-management__node-actions"
                >
                  <NTag bordered={false}>
                    {text(`kind.${getKind(current.value.record)}`)}
                  </NTag>
                  {current.value.record.children &&
                    addMenu('addChild', current.value.record)}
                  <NButton
                    size="small"
                    disabled={current.value.index === 0}
                    onClick={() => move(-1)}
                  >
                    {text('moveUp')}
                  </NButton>
                  <NButton
                    size="small"
                    disabled={
                      current.value.index === current.value.siblings.length - 1
                    }
                    onClick={() => move(1)}
                  >
                    {text('moveDown')}
                  </NButton>
                  <NPopconfirm onPositiveClick={remove}>
                    {{
                      trigger: () => (
                        <NButton size="small" type="error" quaternary>
                          {text('deleteNode')}
                        </NButton>
                      ),
                      default: () => text('deleteConfirm'),
                    }}
                  </NPopconfirm>
                </NFlex>
                <p class="route-management__hint">
                  <code>{current.value.path}</code>
                </p>
                {edit(current.value.record)}
              </>
            ) : (
              <p>{text('selectNode')}</p>
            )}
          </NCard>
        </div>
      </section>
    )
  },
})
