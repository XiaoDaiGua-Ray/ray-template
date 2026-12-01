import { builtinLayoutPreviews } from '@ray-template/admin-shell'
import type { LayoutMode } from '@ray-template/admin-shell'
import { createBuiltinLayout } from './renderers/BuiltinLayout'
import type { LayoutDefinition } from './types'

export function defineBuiltinLayout(
  id: LayoutMode,
  label: LayoutDefinition['label'],
  regions: Parameters<typeof createBuiltinLayout>[0],
): LayoutDefinition {
  return {
    id,
    label,
    component: createBuiltinLayout(regions),
    sharedFrame: true,
    preview: builtinLayoutPreviews[id],
    fallbackMode: id,
  }
}
