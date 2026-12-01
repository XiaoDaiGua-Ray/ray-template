import { parseIconAsset } from './parse-asset'
import type { IconName } from './manifest'

const sources = import.meta.glob<string>('./**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export function getIconAsset(name: IconName) {
  return parseIconAsset(sources[`./${name}.svg`])
}
