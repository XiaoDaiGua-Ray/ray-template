import { defineBuiltinLayout } from '../define-builtin-layout'

export default defineBuiltinLayout(
  'split',
  { 'zh-CN': '通栏分组', 'en-US': 'Wide top' },
  {
    topNavigation: 'groups',
    sidebar: 'children',
    wideHeader: true,
  },
)
