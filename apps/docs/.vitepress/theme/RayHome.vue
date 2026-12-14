<template>
  <main class="ray-home">
    <header class="ray-hero">
      <div class="ray-hero__copy">
        <a class="ray-home-version" :href="docsLink('/reference/source.html')">
          Ray Template <span>v{{ version }}</span>
        </a>
        <h1>
          {{ label('搭建管理后台，', 'Build your') }}
          <em>{{ label('轻松开工。', 'admin app.') }}</em>
        </h1>
        <p class="ray-lead">
          {{
            label(
              '一个基于 Vue 3、TSX 与 Naive UI 的中后台模板。从路由和布局到数据表格，开箱即可运行。',
              'A Vue 3, TSX, and Naive UI starter with a working layout, route permissions, and data tables ready to use.',
            )
          }}
        </p>
        <div class="ray-actions">
          <a class="ray-start" :href="docsLink('/guide/start.html')">
            {{ label('快速开始', 'Quick start') }}
            <svg class="ray-arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h13m-5-5 5 5-5 5" />
            </svg>
          </a>
          <a class="ray-secondary" :href="demo">
            {{ label('体验 Ray Admin', 'Try Ray Admin') }}
          </a>
        </div>
      </div>

      <figure class="ray-hero__visual">
        <div class="ray-window">
          <div class="ray-window__bar" aria-hidden="true">
            <div class="ray-window__lights"><span /><span /><span /></div>
            <span>Ray Admin</span>
          </div>
          <img
            :src="preview"
            width="1240"
            height="760"
            fetchpriority="high"
            :alt="
              label(
                'Ray Admin 工作台，展示侧边导航、快捷操作和成员概览',
                'Ray Admin workspace with sidebar navigation, shortcuts, and a member overview',
              )
            "
          />
        </div>
        <div class="ray-hero__icon" aria-hidden="true">
          <img :src="withBase('/ray-mark.svg')" width="46" height="46" alt="" />
        </div>
        <span class="ray-hero__cursor" aria-hidden="true" />
      </figure>
    </header>

    <nav class="ray-paths" aria-labelledby="ray-paths-title">
      <h2 id="ray-paths-title">{{ label('从这里开始', 'Start here') }}</h2>
      <ul role="list">
        <li v-for="card in cards" :key="card.href">
          <a class="ray-path" :href="docsLink(card.href)">
            <svg class="ray-path-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path :d="card.icon" />
            </svg>
            <span class="ray-path-copy">
              <strong>{{ card.title }}</strong>
              <span>{{ card.summary }}</span>
            </span>
            <svg class="ray-arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h13m-5-5 5 5-5 5" />
            </svg>
          </a>
        </li>
      </ul>
    </nav>

    <section
      class="ray-feature ray-feature--table"
      aria-labelledby="ray-table-title"
    >
      <div class="ray-feature__copy">
        <h2 id="ray-table-title">
          {{
            label(
              '数据多，表格也能收放自如。',
              'A table that fits its workspace.',
            )
          }}
        </h2>
        <p>
          {{
            label(
              'TablePro 可填满可用高度，表内滚动时分页留在底部。打开在线示例，试试虚拟滚动、远端查询和列设置。',
              'TablePro fills the available height and keeps pagination in place as rows scroll. Try virtual scrolling, remote queries, and column settings in the live examples.',
            )
          }}
        </p>
        <div class="ray-actions">
          <a class="ray-secondary" :href="docsLink(tableExample)">
            {{ label('运行 TablePro 示例', 'Try TablePro') }}
            <svg class="ray-arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h13m-5-5 5 5-5 5" />
            </svg>
          </a>
          <a
            class="ray-text-link"
            :href="docsLink('/reference/table-pro.html')"
          >
            {{ label('查看用法', 'Read the reference') }}
          </a>
        </div>
      </div>
      <div class="ray-feature__media">
        <img
          :src="withBase('/assets/tablepro-auto-height.png')"
          width="1440"
          height="820"
          loading="lazy"
          :alt="
            label(
              'TablePro 自适应高度示例，虚拟滚动已开启，分页位于表格底部',
              'TablePro with automatic height, virtual scrolling, and a paginator at the bottom',
            )
          "
        />
      </div>
    </section>

    <section
      class="ray-feature ray-feature--workspace"
      aria-labelledby="ray-workspace-title"
    >
      <div class="ray-feature__copy">
        <h2 id="ray-workspace-title">
          {{ label('在同一个仓库里开发。', 'Build in one repository.') }}
        </h2>
        <p>
          {{
            label(
              '在 Admin 搭业务页面，按需使用共享包，再在文档里查 API、运行示例。',
              'Build pages in Admin, reuse the shared packages, and look up APIs or run examples in the docs.',
            )
          }}
        </p>
        <a class="ray-text-link" :href="docsLink('/migration.html')">
          {{ label('从 v5 迁移到 v6', 'Moving from v5 to v6') }}
        </a>
      </div>
      <div class="ray-feature__media">
        <ul class="ray-workspaces" role="list">
          <li v-for="module in modules" :key="module.href">
            <a
              :href="docsLink(module.href)"
              :aria-label="module.title + ' (' + module.name + ')'"
            >
              <span>{{ module.title }}</span>
              <code>{{ module.name }}</code>
              <svg class="ray-arrow" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h13m-5-5 5 5-5 5" />
              </svg>
            </a>
          </li>
        </ul>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { computed } from 'vue'
import { demo, version } from '../source.mts'

const { isDark, localeIndex } = useData()
const english = computed(() => localeIndex.value === 'en')
const label = (zh: string, en: string) => (english.value ? en : zh)
const docsLink = (path: string) => withBase((english.value ? '/en' : '') + path)
const tableExample = '/reference/table-pro-examples.html#自适应高度与虚拟滚动'
const preview = computed(() => {
  const locale = english.value ? 'en' : 'zh'
  const mode = isDark.value ? 'dark' : 'light'

  return withBase('/assets/admin-preview-' + locale + '-' + mode + '.webp')
})

const modules = computed(() => [
  { title: 'Ray Admin', name: 'apps/admin', href: '/guide/layout.html' },
  {
    title: label('共享包', 'Shared packages'),
    name: 'packages',
    href: '/guide/architecture.html',
  },
  {
    title: label('开发者文档', 'Developer docs'),
    name: 'apps/docs',
    href: '/reference/',
  },
])

const cards = computed(() => [
  {
    title: label('第一个业务页面', 'Your first business page'),
    summary: label(
      '添加订单列表、路由和菜单。',
      'Add an order list, a route, and a menu entry.',
    ),
    href: '/guide/first-page.html',
    icon: 'M6 3.5h8l4 4v13H6z M14 3.5v4h4 M9 12h6 M9 16h6',
  },
  {
    title: label('组件与 Hooks', 'Components and hooks'),
    summary: label(
      '查阅表单、弹窗和组合式函数。',
      'Find forms, dialogs, and composables.',
    ),
    href: '/reference/',
    icon: 'M3.5 3.5h7v7h-7z M13.5 3.5h7v7h-7z M3.5 13.5h7v7h-7z M13.5 13.5h7v7h-7z',
  },
  {
    title: label('构建与部署', 'Build and deploy'),
    summary: label(
      '检查项目并部署到站点子路径。',
      'Check the project and deploy under a site subpath.',
    ),
    href: '/guide/tooling.html',
    icon: 'M4 8.5h16v11H4z M4 8.5l3-4h10l3 4 M12 16v-4 M10 14l2-2 2 2',
  },
])
</script>
