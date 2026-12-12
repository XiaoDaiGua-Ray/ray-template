import './index.scss'
import { useI18n } from '@/hooks'
import { positionSelectedMenuItem } from '@/layout/utils/position-selected-menu-item'
import {
  useMenuActions,
  useMenuGetters,
  useNavigationHistoryActions,
  useNavigationHistoryGetters,
} from '@/store'
import type { AppMenuOption } from '@/types'
import { RIcon } from '@ray-template/ui/icon'
import { useEventListener } from '@vueuse/core'
import { NButton, NCard, NInput, NModal, NScrollbar } from 'naive-ui'
import type { InputInst } from 'naive-ui'

export default defineComponent({
  name: 'GlobalSearch',
  props: { show: { type: Boolean, default: false } },
  emits: ['update:show'],
  setup(props, { emit }) {
    const { t } = useI18n('navigationSearch')
    const { t: translate } = useI18n()
    const { changeMenuModelValue } = useMenuActions()
    const { getMenuOptions } = useMenuGetters()
    const { recentPaths, favoritePaths, storageUnavailable } =
      useNavigationHistoryGetters()
    const { recordVisit, toggleFavorite, clearRecent } =
      useNavigationHistoryActions()
    const input = shallowRef<InputInst>()
    const inputId = useId()
    const enterHintId = useId()
    const inputFocused = ref(false)
    const searchValue = ref('')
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
    const visibleLeaves = computed(() => {
      const leaves: { option: AppMenuOption; searchText: string }[] = []
      const visit = (items: AppMenuOption[], trail = '') => {
        for (const item of items) {
          if (item.show === false) continue

          const badge = item.meta.extra
          const badgeText =
            badge?.show === false
              ? ''
              : badge?.i18nLabel
                ? translate(badge.i18nLabel)
                : (badge?.label ?? '')
          const labels =
            `${trail} ${item.breadcrumbLabel ?? ''} ${badgeText}`.trim()

          if (item.children?.length) visit(item.children, labels)
          else
            leaves.push({
              option: item,
              searchText: labels.toLocaleLowerCase(),
            })
        }
      }

      visit(getMenuOptions.value)

      return leaves
    })
    const menuByPath = computed(
      () =>
        new Map(
          visibleLeaves.value.map(({ option }) => [option.fullPath, option]),
        ),
    )
    const savedOptions = (paths: readonly string[]) =>
      paths.flatMap((path) => {
        const option = menuByPath.value.get(path)

        return option ? [option] : []
      })
    const groups = computed(() => {
      const term = searchValue.value.trim().toLocaleLowerCase()

      if (term)
        return [
          {
            key: 'results',
            options: visibleLeaves.value
              .filter(({ searchText }) => searchText.includes(term))
              .map(({ option }) => option),
          },
        ]

      return [
        { key: 'favorites', options: savedOptions(favoritePaths.value) },
        {
          key: 'recent',
          options: savedOptions(
            recentPaths.value.filter(
              (path) => !favoritePaths.value.includes(path),
            ),
          ),
        },
      ].filter(({ options }) => options.length)
    })
    const options = computed(() =>
      groups.value.flatMap((group) => group.options),
    )

    const enterTarget = computed(() =>
      inputFocused.value ? options.value[activeIndex.value] : void 0,
    )

    watch(options, () => {
      activeIndex.value = 0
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

    const openPage = async (option: AppMenuOption) => {
      // 从当前菜单重新解析，缓存里的旧路径不能绕过权限或路由来源变化。
      const current = menuByPath.value.get(option.fullPath)

      if (!current) return

      await changeMenuModelValue(current.fullPath, current)

      if (current.meta.windowOpen) recordVisit(current.fullPath)
      else {
        modelShow.value = false
        positionSelectedMenuItem()
      }
    }
    const moveResult = (event: KeyboardEvent, fromInput = false) => {
      if (event.isComposing || !options.value.length) return

      if (fromInput && event.key === 'Enter') {
        event.preventDefault()
        void openPage(options.value[activeIndex.value]!)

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
      const button = rowButtons.get(options.value[activeIndex.value]!.fullPath)

      button?.focus({ preventScroll: true })
      button?.scrollIntoView?.({ block: 'nearest' })
    }
    const toggle = (path: string) => {
      toggleFavorite(path)

      if (!searchValue.value.trim()) void nextTick(() => input.value?.focus())
    }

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
                  {enterTarget.value
                    ? t('enterTarget', {
                        title: enterTarget.value.breadcrumbLabel,
                      })
                    : ''}
                </span>
                {storageUnavailable.value && (
                  <p class="global-search__hint" role="status">
                    {t('storageUnavailable')}
                  </p>
                )}
                <NScrollbar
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
                          {group.options.map((option) => {
                            const favorite = favoritePaths.value.includes(
                              option.fullPath,
                            )

                            return (
                              <li
                                key={option.fullPath}
                                class="global-search__item"
                                data-enter-target={
                                  enterTarget.value === option ? '' : void 0
                                }
                              >
                                <button
                                  type="button"
                                  class="global-search__destination"
                                  ref={(element) => {
                                    if (element instanceof HTMLButtonElement)
                                      rowButtons.set(option.fullPath, element)
                                    else rowButtons.delete(option.fullPath)
                                  }}
                                  onFocus={() => {
                                    activeIndex.value =
                                      options.value.indexOf(option)
                                  }}
                                  onKeydown={(event) => moveResult(event)}
                                  onClick={() => void openPage(option)}
                                >
                                  <span class="global-search__page-icon">
                                    <RIcon
                                      name={
                                        typeof option.meta.icon === 'string' &&
                                        option.meta.icon
                                          ? option.meta.icon
                                          : 'navigation/menu'
                                      }
                                      size={18}
                                    />
                                  </span>
                                  <span class="global-search__page-label">
                                    {option.breadcrumbLabel}
                                  </span>
                                  {option.meta.windowOpen && (
                                    <RIcon
                                      class="global-search__external"
                                      name="action/external-link"
                                      size={14}
                                    />
                                  )}
                                </button>
                                <NButton
                                  quaternary
                                  circle
                                  size="small"
                                  class="global-search__favorite"
                                  type={favorite ? 'primary' : 'default'}
                                  aria-pressed={favorite}
                                  aria-label={t(
                                    favorite ? 'removeFavorite' : 'addFavorite',
                                    { title: option.breadcrumbLabel },
                                  )}
                                  onClick={() => toggle(option.fullPath)}
                                >
                                  <RIcon
                                    name={
                                      favorite
                                        ? 'action/star-filled'
                                        : 'action/star'
                                    }
                                    size={18}
                                  />
                                </NButton>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    ))
                  ) : (
                    <p class="global-search__empty" role="status">
                      <RIcon name="action/search" size={24} />
                      <span>
                        {t(searchValue.value.trim() ? 'noResults' : 'empty')}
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
                {recentPaths.value.length > 0 && (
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
