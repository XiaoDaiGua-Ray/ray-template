import { useData, withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import { defineComponent, h } from 'vue'
import { version } from '../source.mts'
import './ray.css'
import './demo.css'

export default {
  extends: DefaultTheme,
  Layout: defineComponent({
    setup() {
      const { localeIndex, page } = useData()

      return () =>
        h(DefaultTheme.Layout, null, {
          'doc-before': () => {
            const english = localeIndex.value === 'en'
            const prefix = english ? '/en' : ''
            const path = page.value.relativePath.replace(/^en\//, '')
            const section = path.startsWith('guide/')
              ? {
                  title: english ? 'Guide' : '开发指南',
                  href: '/guide/start.html',
                  page: 'guide/start.md',
                }
              : path.startsWith('reference/')
                ? {
                    title: english ? 'Reference' : '参考',
                    href: '/reference/',
                    page: 'reference/index.md',
                  }
                : {
                    title: english ? 'Migration' : '版本迁移',
                    href: '/migration.html',
                    page: 'migration.md',
                  }

            return h('div', { class: 'ray-doc-meta' }, [
              h(
                'nav',
                { 'aria-label': english ? 'Documentation path' : '文档路径' },
                h('ol', { class: 'ray-doc-trail', role: 'list' }, [
                  h(
                    'li',
                    h(
                      'a',
                      { href: withBase(prefix + '/') },
                      english ? 'Docs' : '文档',
                    ),
                  ),
                  h(
                    'li',
                    path === section.page
                      ? h('span', { 'aria-current': 'page' }, section.title)
                      : h(
                          'a',
                          { href: withBase(prefix + section.href) },
                          section.title,
                        ),
                  ),
                ]),
              ),
              path !== 'reference/source.md'
                ? h(
                    'a',
                    { href: withBase(prefix + '/reference/source.html') },
                    [english ? 'Version ' : '版本 ', h('code', version)],
                  )
                : null,
            ])
          },
        })
    },
  }),
}
