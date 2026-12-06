<template>
  <DemoFrame :dark="dark" :locale="locale">
    <div
      class="shell-demo"
      :class="{ 'r-template--dark': dark }"
      :lang="locale"
    >
      <AdminShell
        :layout="layout"
        :groupedSidebar="sidebarMenu.length > 0"
        showTabs
        showFooter
      >
        <template #header>
          <div class="shell-bar">
            <strong>Ray Admin</strong>
            <NButton size="small" @click="dark = !dark">{{
              dark ? copy.light : copy.dark
            }}</NButton>
          </div>
          <ShellTopNavigation
            v-if="['top', 'mixed', 'split'].includes(layout.mode)"
            :items="menu"
            :active="active"
            :grouped="grouped"
            :label="copy.navigation"
            :select="(item) => navigate(item.fullPath)"
          />
        </template>
        <template #sidebar>
          <NLayoutSider :width="132" bordered>
            <nav
              class="r-shell-menu"
              :aria-label="copy.navigation"
              @keydown="keyboard.onKeydown"
            >
              <NMenu
                :options="sidebarMenu"
                :value="active"
                :nodeProps="keyboard.nodeProps"
                :dropdownProps="keyboard.dropdownProps"
                @update:value="navigate"
              />
            </nav>
          </NLayoutSider>
        </template>
        <template #tabs>
          <div class="shell-bar">
            <ShellTab
              v-for="item in pages"
              :key="item.path"
              :label="item.label"
              :active="active === item.path"
              :select="() => navigate(item.path)"
            />
          </div>
        </template>
        <h2>{{ title }}</h2>
        <LayoutSettings
          :layout="layout"
          :defaults="defaults"
          :translate="translate"
          :update="updateLayout"
        />
        <template #footer>
          <div class="shell-bar">{{ copy.footer }}</div>
        </template>
      </AdminShell>
    </div>
  </DemoFrame>
</template>

<script setup lang="ts">
import {
  AdminShell,
  LayoutSettings,
  ShellTab,
  ShellTopNavigation,
  useMenuKeyboard,
} from '@ray-template/admin-shell'
import type { LayoutConfig } from '@ray-template/admin-shell'
import { findMenuRoot } from '@ray-template/routing/navigation'
import { NButton, NLayoutSider, NMenu } from 'naive-ui'
import { computed, onMounted, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import DemoFrame from './DemoFrame.vue'

const keyboard = useMenuKeyboard(false)
const props = withDefaults(defineProps<{ locale?: 'zh-CN' | 'en' }>(), {
  locale: 'zh-CN',
})
const copy = computed(() =>
  props.locale === 'en'
    ? {
        dashboard: 'Dashboard',
        reports: 'Reports',
        overview: 'Overview',
        trends: 'Trends',
        navigation: 'Navigation',
        light: 'Light theme',
        dark: 'Dark theme',
        footer: 'Layout preview',
        settings: 'Layout',
        side: 'Left',
        top: 'Top',
        mixed: 'Mixed',
        right: 'Right',
        split: 'Split',
        contentWidth: 'Content width',
        fluid: 'Fluid',
        fixed: 'Fixed',
        maxWidth: 'Maximum width',
        padding: 'Padding',
        fixedHeader: 'Fixed header',
        fixedFooter: 'Fixed footer',
        reset: 'Reset layout',
      }
    : {
        dashboard: '工作台',
        reports: '报表',
        overview: '概览',
        trends: '趋势',
        navigation: '导航',
        light: '浅色主题',
        dark: '深色主题',
        footer: '布局预览',
        settings: '布局',
        side: '侧边导航',
        top: '顶部导航',
        mixed: '混合导航',
        right: '右侧导航',
        split: '通栏分组',
        contentWidth: '内容宽度',
        fluid: '流式铺满',
        fixed: '定宽居中',
        maxWidth: '最大宽度',
        padding: '内容间距',
        fixedHeader: '固定顶栏',
        fixedFooter: '固定页脚',
        reset: '恢复默认布局',
      },
)
const translate = (key: string) =>
  copy.value[(key === 'tab' ? 'settings' : key) as keyof typeof copy.value] ??
  key
const defaults: LayoutConfig = {
  mode: 'side',
  contentWidth: 'fluid',
  contentMaxWidth: 1200,
  contentPadding: 16,
  fixedHeader: true,
  fixedFooter: true,
}
const layout = ref({ ...defaults })
const updateLayout = (patch: Partial<LayoutConfig>) => {
  layout.value = { ...layout.value, ...patch }
}
const dark = ref(false)
const menuItem = (path: string, label: string) => ({
  key: path,
  label,
  path,
  fullPath: path,
  name: path,
  meta: {},
  children: void 0,
})
const pages = computed(() => [
  menuItem('/', copy.value.dashboard),
  menuItem('/reports/overview', copy.value.overview),
  menuItem('/reports/trends', copy.value.trends),
])
const router = createRouter({
  history: createMemoryHistory(),
  routes: pages.value.map(({ path }) => ({
    path,
    component: { render: () => null },
  })),
})
const active = computed(() => router.currentRoute.value.path)
const title = computed(
  () => pages.value.find(({ path }) => path === active.value)?.label,
)
const menu = computed(() => [
  pages.value[0],
  {
    ...menuItem('/reports', copy.value.reports),
    children: pages.value.slice(1),
  },
])
const grouped = computed(
  () => layout.value.mode === 'mixed' || layout.value.mode === 'split',
)
const sidebarMenu = computed(() =>
  grouped.value
    ? (findMenuRoot(menu.value, active.value)?.children ?? [])
    : menu.value,
)
const navigate = (path: string) => {
  void router.push(path)
}

onMounted(() => navigate('/'))
</script>

<style scoped>
.shell-demo {
  --html-height: 100dvh;
  --html-width: 100vw;
  --r-theme-primary-color: #3b63d9;
  color: var(--r-text);
}

.shell-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--r-surface);
  border-block-end: 1px solid var(--r-line);
}
</style>
