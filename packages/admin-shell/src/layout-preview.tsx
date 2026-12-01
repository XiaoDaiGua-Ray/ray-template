import type { LayoutMode } from './AdminShell'

export type LayoutPreviewBlock =
  'breadcrumb' | 'actions' | 'tabs' | 'navigation'

type PreviewRows = readonly (readonly LayoutPreviewBlock[])[]

export interface LayoutPreview {
  readonly rows: PreviewRows
  readonly bottomRows?: PreviewRows
  readonly sidebar: 'none' | 'left' | 'right'
  readonly footer?: boolean
  readonly wideHeaderRows?: number
}

const sideRows: PreviewRows = [['breadcrumb', 'actions'], ['tabs']]
const navigationRows: PreviewRows = [
  ['breadcrumb', 'actions'],
  ['navigation'],
  ['tabs'],
]

export const builtinLayoutPreviews: Readonly<
  Record<LayoutMode, LayoutPreview>
> = {
  side: { rows: sideRows, sidebar: 'left', footer: true },
  top: { rows: navigationRows, sidebar: 'none', footer: true },
  mixed: { rows: navigationRows, sidebar: 'left', footer: true },
  right: { rows: sideRows, sidebar: 'right', footer: true },
  split: {
    rows: navigationRows,
    sidebar: 'left',
    footer: true,
    wideHeaderRows: 2,
  },
}

function renderRows(rows: PreviewRows) {
  return rows.map((row, index) => (
    <span class="r-layout-preview__row" key={index}>
      {row.map((block) => (
        <span class={`r-layout-preview__${block}`} key={block} />
      ))}
    </span>
  ))
}

export function renderLayoutPreview(preview: LayoutMode | LayoutPreview) {
  const diagram =
    typeof preview === 'string' ? builtinLayoutPreviews[preview] : preview
  const wideHeaderRows = diagram.wideHeaderRows ?? 0
  const sidebar = <span class="r-layout-preview__aside" />

  return (
    <span class="r-layout-preview" aria-hidden="true">
      {renderRows(diagram.rows.slice(0, wideHeaderRows))}
      <span class="r-layout-preview__frame">
        {diagram.sidebar === 'left' && sidebar}
        <span class="r-layout-preview__main">
          {renderRows(diagram.rows.slice(wideHeaderRows))}
          <span class="r-layout-preview__body" />
          {diagram.bottomRows && renderRows(diagram.bottomRows)}
          {diagram.footer && <span class="r-layout-preview__footer" />}
        </span>
        {diagram.sidebar === 'right' && sidebar}
      </span>
    </span>
  )
}
