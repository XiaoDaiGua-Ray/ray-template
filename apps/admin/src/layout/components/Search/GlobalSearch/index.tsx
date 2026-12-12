import './index.scss'
import { useI18n } from '@/hooks'
import { positionSelectedMenuItem } from '@/layout/utils/position-selected-menu-item'
import { useMenuActions, useNavigationHistoryActions } from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { useEventListener } from '@vueuse/core'
import { NButton, NCard, NInput, NModal, NScrollbar } from 'naive-ui'
import type { InputInst, ScrollbarInst } from 'naive-ui'
import type { PropType } from 'vue'
import { useSearchResults } from './useSearchResults'
import type { SearchResult } from './useSearchResults'

const describe = (option: SearchResult) =>
  'trail' in option && option.trail
    ? `${option.trail} / ${option.label}`
    : option.label

export default defineComponent({
  name: 'GlobalSearch',
  props: {
    show: { type: Boolean, default: false },
    onOpenSettings: { type: Function as PropType<() => void>, default: void 0 },
  },
  emits: ['update:show'],
  setup(props, { emit }) {
    const { t } = useI18n('navigationSearch')
    const { changeMenuModelValue } = useMenuActions()
    const {
      searchValue,
      actionsOnly,
      toggleActions,
      groups,
      options,
      recentPaths,
      favoritePaths,
      storageUnavailable,
    } = useSearchResults(props)
    const { recordVisit, toggleFavorite, clearRecent } =
      useNavigationHistoryActions()
    const input = shallowRef<InputInst>()
    const scrollbar = shallowRef<ScrollbarInst>()
    const inputId = useId()
    const enterHintId = useId()
    const inputFocused = ref(false)
    const activeIndex = ref(0)
    const rowButtons = new Map<string, HTMLButtonElement>()
    const resetSearch = () => {
      searchValue.value = ''
      activeIndex.value = 0
    }
    const modelShow = computed({
      get: () => props.show,
      set: (value) => {
        emit('update:show', value)

        if (!value) resetSearch()
      },
    })

    const enterTarget = computed(() =>
      inputFocused.value ? options.value[activeIndex.value] : void 0,
    )
    const enterHint = computed(() => {
      const target = enterTarget.value

      return target
        ? t('run' in target ? 'enterAction' : 'enterTarget', {
            title: describe(target),
          })
        : ''
    })

    watch(options, () => {
      activeIndex.value = 0
      scrollbar.value?.scrollTo({ top: 0 })
    })
    watch(
      () => props.show,
      (show) => {
        if (show) resetSearch()
      },
    )
    watch(
      [() => props.show, input],
      ([show, field]) => {
        if (show) field?.focus()
      },
      { flush: 'post' },
    )

    // 权限、路由来源或可用操作可能已变化，执行或收藏前重新匹配当前结果。
    const resolveResult = (key: string) =>
      props.show ? options.value.find((item) => item.key === key) : void 0
    const activate = async (key: string) => {
      const current = resolveResult(key)

      if (!current) return

      if ('run' in current) {
        modelShow.value = false
        // 等搜索弹窗释放焦点后再交给抽屉或最大化内容区。
        await nextTick()
        current.run()

        return
      }

      await changeMenuModelValue(current.key, current.page)

      if (current.page.meta.windowOpen) recordVisit(current.key)
      else {
        modelShow.value = false
        positionSelectedMenuItem()
      }
    }
    const moveResult = (event: KeyboardEvent, fromInput = false) => {
      if (event.isComposing || !options.value.length) return

      if (fromInput && event.key === 'Enter') {
        event.preventDefault()
        const target = options.value[activeIndex.value]

        if (target) void activate(target.key)

        return
      }

      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return

      event.preventDefault()
      const count = options.value.length

      activeIndex.value = fromInput
        ? event.key === 'ArrowDown'
          ? 0
          : count - 1
        : (activeIndex.value + (event.key === 'ArrowDown' ? 1 : -1) + count) %
          count
      const button = rowButtons.get(options.value[activeIndex.value]!.key)

      button?.focus({ preventScroll: true })
      button?.scrollIntoView?.({ block: 'nearest' })
    }
    const toggle = (path: string) => {
      if (!resolveResult(path)) return

      toggleFavorite(path)

      if (!searchValue.value.trim()) void nextTick(() => input.value?.focus())
    }

    const renderResult = (option: SearchResult) => {
      const { key, label, icon } = option
      const isPage = 'page' in option
      const favorite = isPage && favoritePaths.value.includes(key)

      return (
        <li
          key={key}
          class="global-search__item"
          data-enter-target={enterTarget.value === option ? '' : void 0}
        >
          <button
            type="button"
            class={[
              'global-search__result',
              isPage ? 'global-search__destination' : 'global-search__command',
            ]}
            ref={(element) => {
              if (element instanceof HTMLButtonElement)
                rowButtons.set(key, element)
              else rowButtons.delete(key)
            }}
            onFocus={() => {
              activeIndex.value = options.value.indexOf(option)
            }}
            onKeydown={(event) => moveResult(event)}
            onClick={() => void activate(key)}
          >
            <span class="global-search__page-icon" aria-hidden="true">
              <RIcon name={icon} size={18} />
            </span>
            <span class="global-search__copy">
              <span class="global-search__page-label">{label}</span>
              {isPage && option.trail && <small>{option.trail}</small>}
            </span>
            {isPage && option.page.meta.windowOpen && (
              <RIcon
                class="global-search__external"
                name="action/external-link"
                size={14}
              />
            )}
          </button>
          {isPage && (
            <NButton
              quaternary
              circle
              size="small"
              class="global-search__favorite"
              type={favorite ? 'primary' : 'default'}
              aria-pressed={favorite}
              aria-label={t(favorite ? 'removeFavorite' : 'addFavorite', {
                title: describe(option),
              })}
              onClick={() => toggle(key)}
            >
              <RIcon
                name={favorite ? 'action/star-filled' : 'action/star'}
                size={18}
              />
            </NButton>
          )}
        </li>
      )
    }

    useEventListener(document, 'keydown', (event: KeyboardEvent) => {
      // Esc 由弹窗处理，避免同时退出内容最大化。
      if (props.show && event.key === 'Escape') event.preventDefault()
    })
    useEventListener(window, 'keydown', (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || modelShow.value) return

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (document.querySelector('[aria-modal="true"]')) return

        event.preventDefault()
        resetSearch()
        modelShow.value = true
      }
    })

    return () => (
      <NModal
        show={modelShow.value}
        onUpdateShow={(value) => {
          modelShow.value = value
        }}
        autoFocus={false}
        transformOrigin="center"
        displayDirective="if"
      >
        <NCard
          class="global-search"
          role="dialog"
          aria-modal="true"
          aria-label={t('title')}
        >
          {{
            header: () => (
              <label class="global-search__title" for={inputId}>
                {t('title')}
              </label>
            ),
            'header-extra': () => (
              <div class="global-search__tools">
                <NButton
                  size="small"
                  class="global-search__filter"
                  type={actionsOnly.value ? 'primary' : 'default'}
                  secondary={actionsOnly.value}
                  aria-pressed={actionsOnly.value}
                  onClick={() => {
                    toggleActions()
                    void nextTick(() => input.value?.focus())
                  }}
                >
                  <span class="global-search__prefix" aria-hidden="true">
                    &gt;
                  </span>
                  {t('actionsOnly')}
                </NButton>
                <NButton
                  quaternary
                  circle
                  size="small"
                  class="global-search__close"
                  aria-label={t('close')}
                  onClick={() => {
                    modelShow.value = false
                  }}
                >
                  <RIcon name="action/close" size={16} />
                </NButton>
              </div>
            ),
            default: () => (
              <>
                <NInput
                  ref={input}
                  class="global-search__input"
                  size="large"
                  themeOverrides={{
                    color: 'var(--r-surface-muted)',
                    colorFocus: 'var(--r-surface)',
                  }}
                  value={searchValue.value}
                  onUpdateValue={(value) => {
                    searchValue.value = value
                  }}
                  placeholder={t('placeholder')}
                  inputProps={{
                    id: inputId,
                    name: 'page-search',
                    'aria-describedby': enterHintId,
                    autocapitalize: 'off',
                    spellcheck: false,
                  }}
                  onFocus={() => {
                    inputFocused.value = true
                  }}
                  onBlur={() => {
                    inputFocused.value = false
                  }}
                  onKeydown={(event) => moveResult(event, true)}
                  clearable
                >
                  {{ prefix: () => <RIcon name="action/search" size={18} /> }}
                </NInput>
                <span
                  id={enterHintId}
                  class="global-search__enter-hint"
                  role="status"
                >
                  {enterHint.value}
                </span>
                {storageUnavailable.value && (
                  <p class="global-search__hint" role="status">
                    {t('storageUnavailable')}
                  </p>
                )}
                <NScrollbar
                  ref={scrollbar}
                  class="global-search__results"
                  contentClass="global-search__results-content"
                >
                  {options.value.length ? (
                    groups.value.map((group) => (
                      <section class="global-search__group" key={group.key}>
                        <h2 class="global-search__group-heading">
                          {t(group.key)}
                        </h2>
                        <ul class="global-search__list" role="list">
                          {group.options.map(renderResult)}
                        </ul>
                      </section>
                    ))
                  ) : (
                    <p class="global-search__empty" role="status">
                      <RIcon name="action/search" size={24} />
                      <span>
                        {t(actionsOnly.value ? 'noActions' : 'noResults')}
                      </span>
                    </p>
                  )}
                </NScrollbar>
              </>
            ),
            action: () => (
              <div class="global-search__help">
                <span class="global-search__shortcut">
                  <kbd>↑</kbd> <kbd>↓</kbd> {t('move')}
                </span>
                <span class="global-search__shortcut">
                  <kbd>↵</kbd> {t('open')}
                </span>
                <span class="global-search__shortcut">
                  <kbd>Esc</kbd> {t('close')}
                </span>
                {!actionsOnly.value && recentPaths.value.length > 0 && (
                  <NButton
                    class="global-search__clear"
                    quaternary
                    size="small"
                    onClick={() => {
                      clearRecent()
                      input.value?.focus()
                    }}
                  >
                    {t('clearRecent')}
                  </NButton>
                )}
              </div>
            ),
          }}
        </NCard>
      </NModal>
    )
  },
})
