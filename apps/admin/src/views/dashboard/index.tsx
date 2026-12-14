import './index.scss'
import { getUsers } from '@/api/admin'
import AppPageHeader from '@/app-components/app/AppPageHeader'
import AppShareLink from '@/app-components/app/AppShareLink'
import { useAccess, useI18n } from '@/hooks'
import {
  ACCOUNT_PROFILE_NAME,
  ACCOUNT_PROFILE_PATH,
  ROUTE_MANAGEMENT_PATH,
} from '@/router/constant'
import { useMenuGetters } from '@/store'
import type { AppMenuOption } from '@/types'
import { RIcon } from '@ray-template/ui/icon'
import {
  NButton,
  NCard,
  NDescriptions,
  NDescriptionsItem,
  NSkeleton,
  NTag,
} from 'naive-ui'
import { RouterLink } from 'vue-router'

export default defineComponent({
  name: 'RDashboard',
  setup() {
    const { t } = useI18n('dashboard')
    const text = (key: string) => t<string>(key)
    const { getMenuOptions } = useMenuGetters()
    const { hasPermission } = useAccess()
    const { t: userText, te } = useI18n()
    const router = useRouter()
    const shortcutsTitle = useId()
    const workspaceTitle = useId()
    const workspace = [
      {
        path: '/system/users',
        icon: 'users/users',
        title: 'users',
        description: 'usersDescription',
      },
      {
        path: ROUTE_MANAGEMENT_PATH + '/visual',
        icon: 'navigation/layout',
        title: 'routes',
        description: 'routesDescription',
      },
      {
        path: ACCOUNT_PROFILE_PATH,
        icon: 'users/user-circle',
        title: 'profile',
        description: 'profileDescription',
      },
    ] as const
    const { dependencies, devDependencies } = __APP_CFG__.pkg
    const stack = [
      { name: 'Vue', version: dependencies.vue },
      { name: 'Vite', version: devDependencies.vite },
      { name: 'TypeScript', version: devDependencies.typescript },
      { name: 'Pinia', version: dependencies.pinia },
    ]
    const destinations = [
      {
        path: '/curd/projects',
        icon: 'navigation/form',
        title: 'projects',
        description: 'projectsDescription',
      },
      {
        path: '/tables/remote',
        icon: 'navigation/table',
        title: 'tables',
        description: 'tablesDescription',
      },
      {
        path: '/doc/doc-inside',
        icon: 'navigation/document',
        title: 'docs',
        description: 'docsDescription',
      },
      {
        path: '/template-hooks',
        icon: 'action/setting',
        title: 'hooks',
        description: 'hooksDescription',
      },
      {
        path: '/layout-demo',
        icon: 'navigation/layout',
        title: 'layout',
        description: 'layoutDescription',
      },
      {
        path: '/svg-icons',
        icon: 'navigation/icons',
        title: 'icons',
        description: 'iconsDescription',
      },
    ] as const
    const visible = computed(() => {
      const visiblePaths = new Set<string>()
      const collect = (menus: AppMenuOption[]) => {
        for (const menu of menus) {
          // 菜单树已经按角色过滤；隐藏任一祖先时，整条分支都不能成为快捷入口。
          if (menu.show === false || menu.meta.hidden || menu.meta.sameLevel)
            continue

          if (menu.children?.length) collect(menu.children)
          else if (!menu.meta.windowOpen) visiblePaths.add(menu.fullPath)
        }
      }

      collect(getMenuOptions.value)

      return visiblePaths
    })
    const shortcuts = computed(() =>
      destinations.filter(({ path }) => visible.value.has(path)),
    )
    const actions = computed(() => {
      return workspace.filter(({ path }) =>
        path === ACCOUNT_PROFILE_PATH
          ? router.hasRoute(ACCOUNT_PROFILE_NAME)
          : visible.value.has(path),
      )
    })

    const active = ref(true)

    onDeactivated(() => {
      active.value = false
    })
    onActivated(() => {
      active.value = true
    })
    const canReadMembers = computed(
      () =>
        active.value &&
        visible.value.has('/system/users') &&
        hasPermission('users:read'),
    )
    const members = shallowRef<Awaited<ReturnType<typeof getUsers>>>()
    const loadFailed = ref(false)
    const refresh = ref(0)

    watch(
      [canReadMembers, refresh],
      async ([allowed], _, onCleanup) => {
        members.value = void 0
        loadFailed.value = false

        if (!allowed) return

        const request = new AbortController()

        onCleanup(() => request.abort())

        try {
          const result = await getUsers(
            { page: 1, pageSize: 5 },
            request.signal,
          )

          if (!request.signal.aborted) members.value = result
        } catch {
          if (!request.signal.aborted) loadFailed.value = true
        }
      },
      { immediate: true },
    )

    const renderMembers = () => {
      const list = members.value

      return (
        <section class="r-dashboard-members">
          <header>
            <h2>{text('members')}</h2>
            {list && (
              <RouterLink to="/system/users">
                {t('allUsers', { count: list.total })}{' '}
                <RIcon
                  name="directional/right_arrow"
                  size={14}
                  aria-hidden="true"
                />
              </RouterLink>
            )}
          </header>
          {loadFailed.value ? (
            <div role="status">
              {text('loadFailed')}
              <NButton text type="primary" onClick={() => refresh.value++}>
                {userText('userManagement.retry')}
              </NButton>
            </div>
          ) : !list ? (
            <NSkeleton text repeat={4} />
          ) : list.data.length ? (
            <ul role="list">
              {list.data.map((user) => {
                const role = `userManagement.roles.${user.role}`
                const pending =
                  user.credentialPending &&
                  hasPermission('users:credentials') &&
                  user.status === 'enabled'

                return (
                  <li key={user.id}>
                    <strong class="r-dashboard-members__name">
                      <span
                        class="r-dashboard-members__avatar"
                        aria-hidden="true"
                      >
                        {Array.from(user.name.trim())[0]?.toLocaleUpperCase()}
                      </span>
                      <span>{user.name}</span>
                    </strong>
                    <span>{te?.(role) ? userText(role) : user.role}</span>
                    <NTag
                      size="small"
                      bordered={false}
                      type={
                        pending
                          ? 'warning'
                          : user.status === 'enabled'
                            ? 'success'
                            : 'default'
                      }
                    >
                      {userText(
                        `userManagement.${pending ? 'pending' : user.status}`,
                      )}
                    </NTag>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p>{text('noMembers')}</p>
          )}
        </section>
      )
    }

    const renderLinks = (
      id: string,
      title: string,
      items: typeof shortcuts.value | typeof actions.value,
    ) =>
      items.length ? (
        <nav aria-labelledby={id}>
          <h2 id={id} class="r-dashboard__section-title">
            {text(title)}
          </h2>
          <ul class="r-dashboard-shortcuts" role="list">
            {items.map((item) => (
              <li key={item.path}>
                <RouterLink to={item.path} class="r-dashboard-shortcut">
                  <span class="r-dashboard-shortcut__icon" aria-hidden="true">
                    <RIcon name={item.icon} size={20} />
                  </span>
                  <span class="r-dashboard-shortcut__copy">
                    <strong>{text(item.title)}</strong>
                    <small>{text(item.description)}</small>
                  </span>
                  <RIcon
                    class="r-dashboard-shortcut__arrow"
                    name="directional/right_arrow"
                    size={14}
                    aria-hidden="true"
                  />
                </RouterLink>
              </li>
            ))}
          </ul>
        </nav>
      ) : null

    return () => (
      <section class="r-dashboard">
        <AppPageHeader
          class="r-page-header--hero"
          title={text('title')}
          description={text(
            shortcuts.value.length ? 'description' : 'accountDescription',
          )}
          eyebrow={text('overview')}
        />
        <div
          class={[
            'r-dashboard__work',
            { 'r-dashboard__work--split': canReadMembers.value },
          ]}
        >
          {renderLinks(workspaceTitle, 'workspace', actions.value)}
          {canReadMembers.value && renderMembers()}
        </div>
        {renderLinks(shortcutsTitle, 'explore', shortcuts.value)}
        <details class="r-dashboard__resources">
          <summary>{text('resources')}</summary>
          <div class="r-dashboard__reference">
            <section>
              <h2 class="r-dashboard__section-title">{text('stack')}</h2>
              <dl class="r-dashboard-stack">
                {stack.map((item) => (
                  <div key={item.name} class="r-dashboard-stack__item">
                    <dt>{item.name}</dt>
                    <dd>{item.version}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <div class="r-dashboard-info">
              <NCard title={text('project')}>
                <p class="r-dashboard-info__intro">
                  {text('projectDescription')}
                </p>
                <div class="r-dashboard-features">
                  <span>Vue 3 + TSX</span>
                  <span>Naive UI</span>
                  <span>{text('routing')}</span>
                  <span>{text('themeAndLocale')}</span>
                </div>
                <p class="r-dashboard-info__feedback">
                  {text('feedbackBefore')}{' '}
                  <a
                    href="https://github.com/XiaoDaiGua-Ray/ray-template/issues"
                    target="_blank"
                    rel="noreferrer"
                  >
                    GitHub Issues{' '}
                    <RIcon name="action/external-link" size={12} />
                  </a>
                  {text('feedbackAfter')}
                </p>
              </NCard>
              <NCard title={text('author')}>
                <NDescriptions
                  column={1}
                  labelPlacement="left"
                  labelStyle={{ width: '92px' }}
                >
                  <NDescriptionsItem label={text('frameworks')}>
                    Vue3.x / React
                  </NDescriptionsItem>
                  <NDescriptionsItem label={text('experience')}>
                    {text('experienceValue')}
                  </NDescriptionsItem>
                  <NDescriptionsItem label={text('bio')}>
                    {text('bioValue')}
                  </NDescriptionsItem>
                </NDescriptions>
              </NCard>
            </div>
            <NCard title={text('linksTitle')}>
              <AppShareLink variant="cards" />
            </NCard>
          </div>
        </details>
      </section>
    )
  },
})
