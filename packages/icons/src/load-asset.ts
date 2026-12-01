import type { IconName } from './manifest'
import { parseIconAsset } from './parse-asset'

const sources = import.meta.glob<string>('./**/*.svg', {
  query: '?raw',
  import: 'default',
})
const cache = new Map<IconName, NonNullable<ReturnType<typeof parseIconAsset>>>()

export async function loadIconAsset(name: IconName) {
  const cached = cache.get(name)

  if (cached) return cached

  const load = sources[`./${name}.svg`]

  if (!load) return

  const asset = parseIconAsset(await load())

  if (asset) cache.set(name, asset)

  return asset
}
