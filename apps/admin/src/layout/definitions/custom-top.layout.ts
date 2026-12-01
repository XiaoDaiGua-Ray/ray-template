import CustomTopLayout from '../renderers/CustomTopLayout'
import type { LayoutDefinition } from '../types'

export default {
  id: 'custom-top',
  label: { 'zh-CN': '双行顶部', 'en-US': 'Two-row top' },
  component: CustomTopLayout,
  sharedFrame: true,
  preview: {
    rows: [['tabs', 'actions'], ['navigation']],
    sidebar: 'none',
    footer: true,
  },
  fallbackMode: 'top',
} satisfies LayoutDefinition
