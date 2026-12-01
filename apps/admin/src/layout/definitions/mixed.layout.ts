import { defineBuiltinLayout } from '../define-builtin-layout'

export default defineBuiltinLayout(
  'mixed',
  { 'zh-CN': '混合导航', 'en-US': 'Mixed' },
  {
    topNavigation: 'groups',
    sidebar: 'children',
  },
)
