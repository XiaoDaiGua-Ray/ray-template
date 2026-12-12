import { apiMockEnabled, apiUrl } from '@/api/admin/client'
import { userListQuerySchema } from '@/api/admin/contracts'
import type { UserOptions } from '@/api/admin/contracts'
import { APP_CATCH_KEY_PREFIX } from '@/app-config'
import { useI18n } from '@/hooks'
import { useSigningGetters } from '@/store'
import { getStorageInstance } from '@/utils/cache-backend'
import { RIcon } from '@ray-template/ui/icon'
import type { TableProSearchValues } from '@ray-template/ui/table-pro'
import { NAlert, NButton, NFlex, NInput, NModal } from 'naive-ui'
import type { InputInst } from 'naive-ui'
import * as v from 'valibot'
import type { PropType } from 'vue'

const nameLimit = 40
const filterSchema = v.strictObject({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(nameLimit)),
  criteria: v.pipe(
    v.strictObject(
      v.pick(userListQuerySchema, [
        'departmentId',
        'name',
        'username',
        'status',
        'role',
        'email',
      ]).entries,
    ),
    v.check(
      (item) =>
        Object.keys(item).length > 0 && Object.values(item).every(Boolean),
    ),
  ),
})

type SavedFilter = v.InferOutput<typeof filterSchema>

export default defineComponent({
  name: 'SavedFilters',
  props: {
    current: { type: Object as PropType<TableProSearchValues>, required: true },
    options: { type: Object as PropType<UserOptions>, required: true },
    describe: {
      type: Function as PropType<(filters: TableProSearchValues) => string>,
      required: true,
    },
    disabled: Boolean,
  },
  emits: { apply: (_filters: TableProSearchValues) => true },
  setup(props, { emit }) {
    const { t } = useI18n('userManagement')
    const { getSigningCallback } = useSigningGetters()
    const { origin, pathname } = new URL(apiUrl('admin/users'))
    const source = apiMockEnabled ? 'mock' : 'api'
    const key = computed(() => {
      const id = getSigningCallback.value.id

      return id
        ? `${APP_CATCH_KEY_PREFIX}rayUserFilters:v1:${source}:${origin}${pathname}:${encodeURIComponent(id)}`
        : ''
    })
    const id = useId()
    const input = shallowRef<InputInst>()
    const show = ref(false)
    const name = ref('')
    const error = ref('')
    const items = shallowRef<SavedFilter[]>([])
    const deleting = shallowRef<SavedFilter>()
    let snapshot: string | null
    const duplicate = computed(() =>
      items.value.some(
        (item) => item.name.toLowerCase() === name.value.trim().toLowerCase(),
      ),
    )

    watch(
      key,
      () => {
        show.value = false
        deleting.value = void 0
        items.value = []
        name.value = ''
      },
      { flush: 'sync' },
    )

    const open = () => {
      name.value = ''
      error.value = ''
      items.value = []
      show.value = true

      try {
        snapshot = getStorageInstance('localStorage').getItem(key.value)
        const stored: unknown = JSON.parse(snapshot ?? '[]')

        if (!Array.isArray(stored)) {
          error.value = t('filtersStorageError')

          return
        }

        // 拒绝整条损坏的记录，不能在丢掉某个限制后查询更多用户。
        items.value = stored.flatMap((item) => {
          const result = v.safeParse(filterSchema, item)

          return result.success ? [result.output] : []
        })
      } catch {
        error.value = t('filtersStorageError')
      }
    }
    const persist = (next: SavedFilter[]) => {
      if (!key.value || props.disabled || error.value) return false

      try {
        const storage = getStorageInstance('localStorage')

        if (storage.getItem(key.value) !== snapshot) {
          error.value = t('filtersChanged')

          return false
        }

        if (next.length) storage.setItem(key.value, JSON.stringify(next))
        else storage.removeItem(key.value)

        snapshot = storage.getItem(key.value)
        items.value = next

        return true
      } catch {
        error.value = t('filtersStorageError')

        return false
      }
    }
    const available = ({ departmentId, role }: SavedFilter['criteria']) =>
      (!departmentId ||
        props.options.departments.some((item) => item.id === departmentId)) &&
      (!role || props.options.roles.some((item) => item.value === role))
    const save = (event: Event) => {
      event.preventDefault()

      if (!name.value.trim() || duplicate.value) return

      const result = v.safeParse(filterSchema, {
        name: name.value,
        criteria: props.current,
      })

      if (!result.success || !available(result.output.criteria)) {
        error.value = t('filterUnavailable')

        return
      }

      if (persist([result.output, ...items.value])) {
        name.value = ''
        show.value = false
        window.$message.success(t('filterSaved'))
      }
    }
    const renderItem = (item: SavedFilter) => {
      const active = available(item.criteria)

      return (
        <li key={item.name} class="user-management__filter-row">
          <div>
            <strong>{item.name}</strong>
            <p>
              {active ? props.describe(item.criteria) : t('filterUnavailable')}
            </p>
          </div>
          <NFlex align="center" wrap={false} size={8}>
            <NButton
              size="small"
              aria-label={t('applyFilterNamed', { name: item.name })}
              disabled={!active || props.disabled}
              onClick={() => {
                if (!available(item.criteria) || props.disabled) return

                show.value = false
                emit('apply', item.criteria)
              }}
            >
              {t('applyFilter')}
            </NButton>
            <NButton
              quaternary
              size="small"
              aria-label={t('deleteFilterNamed', { name: item.name })}
              disabled={!!error.value || props.disabled}
              onClick={() => {
                deleting.value = item
              }}
            >
              <RIcon name="action/delete" size={16} aria-hidden="true" />
            </NButton>
          </NFlex>
        </li>
      )
    }

    return () => {
      const target =
        document.fullscreenElement instanceof HTMLElement
          ? document.fullscreenElement
          : void 0
      const hasFilters = Object.keys(props.current).length > 0

      return (
        <>
          <NButton
            class="user-management__open-filters"
            secondary
            size="small"
            aria-haspopup="dialog"
            renderIcon={() => (
              <RIcon name="action/bookmark" size={15} aria-hidden="true" />
            )}
            disabled={props.disabled || !key.value}
            onClick={open}
          >
            {t('savedFilters')}
          </NButton>
          <NModal
            v-model:show={show.value}
            to={target}
            preset="card"
            class="user-management__modal user-management__modal--details"
            title={t('savedFilters')}
            aria-label={t('savedFilters')}
            maskClosable={false}
            closeFocusable
            onAfterEnter={() => input.value?.focus()}
          >
            <NFlex vertical size={16} class="user-management__saved-filters">
              {error.value && (
                <NAlert type="warning" {...{ role: 'alert' }}>
                  {error.value}
                </NAlert>
              )}
              {hasFilters ? (
                <form onSubmit={save}>
                  <strong>{t('appliedFilters')}</strong>
                  <p>{props.describe(props.current)}</p>
                  <label for={id}>{t('filterName')}</label>
                  <div class="user-management__filter-row">
                    <NInput
                      ref={input}
                      v-model:value={name.value}
                      maxlength={nameLimit}
                      inputProps={{
                        id,
                        name: 'filterName',
                        'aria-invalid': duplicate.value,
                        'aria-describedby': `${id}-hint`,
                      }}
                      placeholder={t('filterNameHint')}
                      status={duplicate.value ? 'error' : void 0}
                    />
                    <NButton
                      attrType="submit"
                      type="primary"
                      disabled={
                        !name.value.trim() ||
                        duplicate.value ||
                        !!error.value ||
                        props.disabled
                      }
                    >
                      {t('saveFilter')}
                    </NButton>
                  </div>
                  <p id={`${id}-hint`} aria-live="polite">
                    {t(
                      duplicate.value ? 'filterDuplicate' : 'filterStorageHint',
                    )}
                  </p>
                </form>
              ) : (
                <p>{t('filterEmpty')}</p>
              )}
              {items.value.length > 0 && (
                <ul aria-label={t('savedFilters')}>
                  {items.value.map(renderItem)}
                </ul>
              )}
            </NFlex>
          </NModal>
          {deleting.value && (
            <NModal
              show
              to={target}
              preset="dialog"
              type="warning"
              title={t('deleteFilterNamed', { name: deleting.value.name })}
              style={{ overflowWrap: 'anywhere' }}
              content={t('deleteFilterConfirm')}
              positiveText={t('delete')}
              negativeText={t('cancel')}
              positiveButtonProps={{ type: 'error' }}
              maskClosable={false}
              onUpdateShow={() => {
                deleting.value = void 0
              }}
              onPositiveClick={() => {
                persist(items.value.filter((item) => item !== deleting.value))
                deleting.value = void 0
              }}
            />
          )}
        </>
      )
    }
  },
})
