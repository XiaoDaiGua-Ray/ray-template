import { LOCAL_OPTIONS } from '@/app-config/local-config'
import { useI18n, useMaximize, useTheme } from '@/hooks'
import type { IconName } from '@/icons'
import {
  useMenuGetters,
  useNavigationHistoryGetters,
  useSettingActions,
  useSettingGetters,
} from '@/store'
import type { AppMenuOption } from '@/types'

interface Result {
  key: string
  label: string
  icon: IconName
  searchText: string
}

interface Page extends Result {
  page: AppMenuOption
  trail: string
}

interface Action extends Result {
  run: () => void
}

export type SearchResult = Page | Action

interface Group {
  key: 'favorites' | 'recent' | 'results' | 'actions'
  options: SearchResult[]
}

const normalize = (value: string) =>
  value.normalize('NFKC').trim().toLocaleLowerCase()

export function useSearchResults(props: { onOpenSettings?: () => void }) {
  const { t } = useI18n()
  const { getMenuOptions } = useMenuGetters()
  const history = useNavigationHistoryGetters()
  const { getAppTheme, getLocaleLanguage } = useSettingGetters()
  const { updateLocale } = useSettingActions()
  const { lightTheme, darkTheme } = useTheme()
  const { isLayoutContentMaximized, maximize } = useMaximize()
  const searchValue = ref('')
  const actionsOnly = computed(() =>
    /^[>＞]/u.test(searchValue.value.trimStart()),
  )
  const query = computed(() =>
    searchValue.value.trimStart().replace(/^[>＞]\s*/u, ''),
  )
  const toggleActions = () => {
    searchValue.value = actionsOnly.value ? query.value : `> ${query.value}`
  }

  const pages = computed(() => {
    const byPath = new Map<string, Page>()
    const visit = (
      items: AppMenuOption[],
      trail: string[],
      keywords: string,
    ) => {
      for (const item of items) {
        if (item.show === false || item.meta.hidden || item.meta.sameLevel)
          continue

        const badge = item.meta.extra
        const badgeText =
          badge?.show === false
            ? ''
            : badge?.i18nLabel
              ? t(badge.i18nLabel)
              : (badge?.label ?? '')
        const label = item.breadcrumbLabel ?? item.name
        const labels = `${keywords} ${label} ${badgeText}`

        if (item.children?.length)
          visit(item.children, [...trail, label], labels)
        else {
          const { icon } = item.meta

          byPath.set(item.fullPath, {
            key: item.fullPath,
            label,
            icon: typeof icon === 'string' && icon ? icon : 'navigation/menu',
            page: item,
            trail: trail.join(' / '),
            searchText: normalize(`${labels} ${item.fullPath}`),
          })
        }
      }
    }

    visit(getMenuOptions.value, [], '')

    return byPath
  })

  const actions = computed(() => {
    const entries: Action[] = []
    const add = (
      id: string,
      icon: IconName,
      run: () => void,
      language = '',
    ) => {
      const key = `navigationSearch.commands.${id}`
      // 命令支持跨语言检索，显示文本仍跟随当前界面。
      const labels = LOCAL_OPTIONS.flatMap(({ key: locale }) => [
        t(key, { language }, { locale }),
        t(`navigationSearch.keywords.${id}`, {}, { locale }),
      ])

      entries.push({
        key: `>${id}${language}`,
        label: t(key, { language }),
        icon,
        run,
        searchText: normalize(`${id} ${labels.join(' ')}`),
      })
    }

    if (props.onOpenSettings)
      add('settings', 'action/setting', props.onOpenSettings)

    if (getAppTheme.value) add('light', 'system/light', lightTheme)
    else add('dark', 'system/dark', darkTheme)

    for (const { key, label } of LOCAL_OPTIONS) {
      if (key !== getLocaleLanguage.value)
        add('language', 'system/language', () => updateLocale(key), label)
    }

    if (isLayoutContentMaximized.value)
      add('restore', 'action/restore-workspace', () => maximize(false))
    else add('maximize', 'action/maximize-workspace', () => maximize(true))

    return entries
  })

  const savedPages = (paths: readonly string[]) =>
    paths.flatMap((path) => {
      const page = pages.value.get(path)

      return page ? [page] : []
    })
  const groups = computed(() => {
    const words = normalize(query.value).split(/\s+/u).filter(Boolean)
    const matches = (entry: Result) =>
      words.every((word) => entry.searchText.includes(word))
    const results: Group[] = []

    if (!actionsOnly.value) {
      if (words.length) {
        results.push({
          key: 'results',
          options: [...pages.value.values()].filter(matches),
        })
      } else {
        const favorites = history.favoritePaths.value

        results.push(
          { key: 'favorites', options: savedPages(favorites) },
          {
            key: 'recent',
            options: savedPages(
              history.recentPaths.value.filter(
                (path) => !favorites.includes(path),
              ),
            ),
          },
        )
      }
    }

    results.push({ key: 'actions', options: actions.value.filter(matches) })

    return results.filter(({ options }) => options.length)
  })
  const options = computed(() => groups.value.flatMap((group) => group.options))

  return {
    ...history,
    searchValue,
    actionsOnly,
    toggleActions,
    groups,
    options,
  }
}
