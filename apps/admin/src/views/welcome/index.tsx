import './index.scss'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import { useI18n } from '@/hooks'
import { ACCOUNT_PROFILE_NAME, ACCOUNT_PROFILE_PATH } from '@/router/constant'
import {
  useMenuGetters,
  useNavigationHistoryActions,
  useNavigationHistoryGetters,
  useSigningGetters,
} from '@/store'
import type { AppMenuOption } from '@/types'
import { RIcon } from '@ray-template/ui/icon'
import { NButton } from 'naive-ui'
import { RouterLink } from 'vue-router'

export default defineComponent({
  name: 'RWelcome',
  setup() {
    const { t } = useI18n('workspaceStates')
    const { t: translate } = useI18n()
    const { getMenuOptions } = useMenuGetters()
    const { recentPaths, favoritePaths, storageUnavailable } =
      useNavigationHistoryGetters()
    const { getSigningCallback } = useSigningGetters()
    const { toggleFavorite } = useNavigationHistoryActions()
    const expanded = ref(false)
    const router = useRouter()
    const shortcutsTitle = useId()
    const label = (option: AppMenuOption) =>
      option.meta.i18nKey
        ? translate(option.meta.i18nKey)
        : String(
            option.meta.noLocalTitle ?? option.breadcrumbLabel ?? option.name,
          )
    const shortcuts = computed(() => {
      const leaves: {
        option: AppMenuOption
        parent?: AppMenuOption
        group: string
      }[] = []
      const collect = (
        items: AppMenuOption[],
        parent?: AppMenuOption,
        group?: string,
      ) => {
        for (const option of items) {
          if (
            option.show === false ||
            option.meta.hidden ||
            option.meta.sameLevel
          )
            continue

          const root = group ?? option.fullPath

          if (option.children?.length) collect(option.children, option, root)
          else if (!option.meta.windowOpen && !option.fullPath.includes(':'))
            leaves.push({ option, parent, group: root })
        }
      }

      collect(getMenuOptions.value)
      const byPath = new Map(
        leaves.map((entry) => [entry.option.fullPath, entry]),
      )
      // 历史记录只用于排序；可见入口始终来自当前账号、当前路由源的菜单树。
      const favoriteSet = new Set(favoritePaths.value)
      const recentSet = new Set(recentPaths.value)
      const preferred = [...new Set([...favoriteSet, ...recentSet])].flatMap(
        (path) => {
          const entry = byPath.get(path)

          return entry ? [entry] : []
        },
      )
      const groups = new Set(preferred.map(({ group }) => group))
      const firstInGroup: typeof leaves = []
      const remaining: typeof leaves = []

      for (const entry of leaves) {
        if (
          favoriteSet.has(entry.option.fullPath) ||
          recentSet.has(entry.option.fullPath)
        )
          continue

        if (groups.has(entry.group)) {
          remaining.push(entry)
        } else {
          groups.add(entry.group)
          firstInGroup.push(entry)
        }
      }

      return [...preferred, ...firstInGroup, ...remaining].map((entry) => ({
        ...entry,
        favorite: favoriteSet.has(entry.option.fullPath),
        recent: recentSet.has(entry.option.fullPath),
      }))
    })

    const visible = computed(() =>
      expanded.value ? shortcuts.value : shortcuts.value.slice(0, 6),
    )

    return () => (
      <section class="r-welcome">
        <AppPageHeader
          class="r-page-header--hero"
          eyebrow={t('welcome.eyebrow')}
          title={
            getSigningCallback.value.name
              ? t('welcome.greeting', { name: getSigningCallback.value.name })
              : t('welcome.title')
          }
          description={
            shortcuts.value.length ? t('welcome.navigationHint') : ''
          }
        >
          {router.hasRoute(ACCOUNT_PROFILE_NAME) && (
            <RouterLink class="r-welcome__profile" to={ACCOUNT_PROFILE_PATH}>
              <RIcon name="users/user-circle" size={18} aria-hidden="true" />
              {translate('account.profile')}
              <RIcon
                name="directional/right_arrow"
                size={14}
                aria-hidden="true"
              />
            </RouterLink>
          )}
        </AppPageHeader>
        {shortcuts.value.length ? (
          <nav class="r-welcome__destinations" aria-labelledby={shortcutsTitle}>
            <div class="r-welcome__toolbar">
              <h2 id={shortcutsTitle}>{t('welcome.shortcuts')}</h2>
              {shortcuts.value.length > 6 && (
                <NButton
                  quaternary
                  size="small"
                  aria-expanded={expanded.value}
                  onClick={() => (expanded.value = !expanded.value)}
                >
                  {expanded.value
                    ? t('welcome.collapse')
                    : t('welcome.all', { count: shortcuts.value.length })}
                  <RIcon
                    name="directional/expanded"
                    size={14}
                    aria-hidden="true"
                  />
                </NButton>
              )}
            </div>
            <ul class="r-welcome__grid" role="list">
              {visible.value.map(({ option, parent, recent, favorite }) => {
                const icon = option.meta.icon ?? parent?.meta.icon
                const context = favorite
                  ? translate('navigationSearch.favorites')
                  : recent
                    ? t('welcome.recent')
                    : parent && label(parent)
                const title = label(option)

                return (
                  <li key={option.fullPath}>
                    <RouterLink to={option.fullPath} class="r-welcome__link">
                      <span class="r-welcome__icon" aria-hidden="true">
                        <RIcon
                          name={
                            typeof icon === 'string'
                              ? icon
                              : 'navigation/window'
                          }
                          size={22}
                        />
                      </span>
                      <span class="r-welcome__link-copy">
                        <strong>{title}</strong>
                        {context ? <span>{context}</span> : null}
                      </span>
                    </RouterLink>
                    <NButton
                      quaternary
                      class="r-welcome__pin"
                      aria-pressed={favorite}
                      aria-label={translate(
                        favorite
                          ? 'navigationSearch.removeFavorite'
                          : 'navigationSearch.addFavorite',
                        { title },
                      )}
                      onClick={() => toggleFavorite(option.fullPath)}
                    >
                      <RIcon
                        name={favorite ? 'action/star-filled' : 'action/star'}
                        size={18}
                        aria-hidden="true"
                      />
                    </NButton>
                  </li>
                )
              })}
            </ul>
            {storageUnavailable.value && (
              <p role="status">
                {translate('navigationSearch.storageUnavailable')}
              </p>
            )}
          </nav>
        ) : (
          <div class="r-welcome__empty">
            <h2>{t('welcome.noPagesTitle')}</h2>
            <p>{t('welcome.noPagesDescription')}</p>
          </div>
        )}
      </section>
    )
  },
})
