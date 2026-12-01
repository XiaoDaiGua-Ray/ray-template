import * as v from 'valibot'

export const layoutBlocks = [
  'breadcrumb',
  'actions',
  'tabs',
  'navigation',
] as const

export const layoutRowsSchema = v.pipe(
  v.array(
    v.pipe(
      v.array(v.picklist(layoutBlocks)),
      v.minLength(1),
      v.maxLength(layoutBlocks.length),
    ),
  ),
  v.maxLength(layoutBlocks.length),
)
export const sidebarSchema = v.picklist(['none', 'left', 'right'])

const previewSchema = v.pipe(
  v.strictObject({
    rows: layoutRowsSchema,
    bottomRows: v.optional(layoutRowsSchema),
    sidebar: sidebarSchema,
    footer: v.optional(v.boolean()),
    wideHeaderRows: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  }),
  v.check(({ wideHeaderRows, rows }) => (wideHeaderRows ?? 0) <= rows.length),
)

const freezeRows = (rows: v.InferOutput<typeof layoutRowsSchema>) =>
  Object.freeze(rows.map((row) => Object.freeze(row)))

export function readLayoutPreview(value: unknown) {
  const preview = v.parse(previewSchema, value)

  return Object.freeze({
    ...preview,
    rows: freezeRows(preview.rows),
    bottomRows: preview.bottomRows && freezeRows(preview.bottomRows),
  })
}
