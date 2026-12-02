import { useI18n } from '@/hooks/template/useI18n'
import { layoutBlocks } from '@/layout/designer'
import type { LayoutBlock, LayoutDesign } from '@/layout/designer'
import { NButton, NSelect } from 'naive-ui'
import type { SelectGroupOption } from 'naive-ui'
import type { PropType } from 'vue'
import { useLayoutDraftPreview } from './useLayoutDraftPreview'

type Brick = LayoutBlock | 'sidebar' | 'footer'
type Region = 'rows' | 'bottomRows'

const bricks: readonly Brick[] = [...layoutBlocks, 'sidebar', 'footer']
const regions: Region[] = ['rows', 'bottomRows']
const isRowBrick = (brick: Brick | undefined): brick is LayoutBlock =>
  !!brick && brick !== 'sidebar' && brick !== 'footer'

type Arrangement = Pick<
  LayoutDesign,
  'rows' | 'bottomRows' | 'sidebar' | 'footer'
>

function withoutBrick(rows: LayoutBlock[][], brick: LayoutBlock) {
  return rows
    .map((row) => row.filter((item) => item !== brick))
    .filter((row) => row.length)
}

export default defineComponent({
  name: 'LayoutCanvas',
  props: {
    design: { type: Object as PropType<LayoutDesign>, required: true },
    onArrange: {
      type: Function as PropType<(patch: Partial<Arrangement>) => void>,
      required: true,
    },
  },
  setup(props) {
    const { t } = useI18n('layout.designer')
    const design = props.design
    const { canPreview, previewing, togglePreview } =
      useLayoutDraftPreview(design)
    const selected = ref<Brick>()
    const dragging = ref<Brick>()
    const dropHint = ref('')
    const dropAfter = ref(false)
    const announcement = ref('')
    const editor = useTemplateRef<HTMLElement>('editor')
    const positionLabelId = useId()
    const rowsOf = (region: Region) => design[region] ?? []
    const positionOf = (brick: LayoutBlock) => {
      for (const region of regions) {
        const row = rowsOf(region).findIndex((items) => items.includes(brick))

        if (row >= 0)
          return { region, row, column: rowsOf(region)[row].indexOf(brick) }
      }
    }
    const position = computed(() =>
      isRowBrick(selected.value) ? positionOf(selected.value) : void 0,
    )
    const isPlaced = (brick: Brick) => {
      if (brick === 'sidebar') return design.sidebar !== 'none'

      if (brick === 'footer') return !!design.footer

      return !!positionOf(brick)
    }
    const rowName = (region: Region, row: number) =>
      t(region === 'rows' ? 'topRow' : 'bottomRow', { row: row + 1 })

    function place(
      brick: LayoutBlock,
      region: Region,
      row: number,
      before?: LayoutBlock,
    ) {
      if (brick === before) return

      const rows = rowsOf(region).map((items) =>
        items.filter((b) => b !== brick),
      )
      const target = rows[row] ?? (rows[row] = [])
      const index = before ? target.indexOf(before) : -1

      target.splice(index < 0 ? target.length : index, 0, brick)
      const other = region === 'rows' ? 'bottomRows' : 'rows'

      props.onArrange({
        [other]: withoutBrick(rowsOf(other), brick),
        [region]: rows.filter((items) => items.length),
      })
      selected.value = brick
      announcePosition(brick)
    }

    function announcePosition(brick: LayoutBlock) {
      const pos = positionOf(brick)

      if (pos)
        announcement.value = t('placed', {
          block: t(brick),
          row: rowName(pos.region, pos.row),
          position: pos.column + 1,
        })

      const control = document.activeElement

      if (
        control instanceof HTMLButtonElement &&
        control.closest('.layout-designer__inspector')
      ) {
        void nextTick(() => {
          if (control.disabled)
            editor.value
              ?.querySelector<HTMLElement>(`[data-tile="${brick}"]`)
              ?.focus()
        })
      }
    }

    function setSide(side: 'left' | 'right') {
      props.onArrange({ sidebar: side })
      selected.value = 'sidebar'
      announcement.value = t(side === 'left' ? 'sidebarLeft' : 'sidebarRight')
    }

    function add(brick: Brick) {
      selected.value = brick

      if (isPlaced(brick)) return

      if (brick === 'sidebar') setSide('left')
      else if (brick === 'footer') {
        props.onArrange({ footer: true })
        announcement.value = t('added', { block: t(brick) })
      } else place(brick, 'rows', design.rows.length)
    }

    function remove(brick: Brick) {
      if (brick === 'sidebar') props.onArrange({ sidebar: 'none' })
      else if (brick === 'footer') props.onArrange({ footer: false })
      else {
        const pos = positionOf(brick)

        if (pos)
          props.onArrange({
            [pos.region]: withoutBrick(rowsOf(pos.region), brick),
          })
      }

      selected.value = void 0
      announcement.value = t('removed', { block: t(brick) })
      void nextTick(() =>
        editor.value
          ?.querySelector<HTMLElement>(`[data-palette="${brick}"]`)
          ?.focus(),
      )
    }

    function shiftRow(offset: number) {
      const pos = position.value

      if (!pos || !isRowBrick(selected.value)) return

      // 内容区占据一个固定位置；整行可以在移动时越过它。
      const outlet = Symbol('outlet')
      const sequence = [...design.rows, outlet, ...rowsOf('bottomRows')]
      const index =
        pos.region === 'rows' ? pos.row : design.rows.length + pos.row + 1
      const next = index + offset

      if (next < 0 || next >= sequence.length) return

      sequence.splice(next, 0, ...sequence.splice(index, 1))
      const divider = sequence.indexOf(outlet)
      const rows = sequence.filter((item): item is LayoutBlock[] =>
        Array.isArray(item),
      )

      props.onArrange({
        rows: rows.slice(0, divider),
        bottomRows: rows.slice(divider),
      })
      announcePosition(selected.value)
    }

    function shiftBrick(offset: number) {
      const pos = position.value

      if (!pos || !isRowBrick(selected.value)) return

      const rows = [...rowsOf(pos.region)]
      const row = [...rows[pos.row]]
      const next = pos.column + offset

      if (next < 0 || next >= row.length) return

      row.splice(next, 0, ...row.splice(pos.column, 1))
      rows[pos.row] = row
      props.onArrange({ [pos.region]: rows })
      announcePosition(selected.value)
    }

    function clearDrag() {
      dragging.value = void 0
      dropHint.value = ''
      dropAfter.value = false
    }

    function dragStart(event: DragEvent, brick: Brick) {
      if (!event.dataTransfer) return

      event.dataTransfer.setData('text/plain', t(brick))
      event.dataTransfer.effectAllowed = 'move'
      dragging.value = brick
    }

    function dropEvents(
      id: string,
      accepts: boolean,
      apply: (brick: Brick, after: boolean) => void,
      splitAtMiddle = false,
    ) {
      const onTrailingHalf = (event: DragEvent) => {
        if (!splitAtMiddle) return false

        const bounds = (
          event.currentTarget as HTMLElement
        ).getBoundingClientRect()

        return event.clientX > bounds.left + bounds.width / 2
      }

      return {
        'data-drop-after':
          (splitAtMiddle && dropHint.value === id && dropAfter.value) || void 0,
        'data-drop-active':
          (dropHint.value === id && dragging.value !== id) || void 0,
        onDragover(event: DragEvent) {
          if (!dragging.value || !accepts) return

          event.preventDefault()
          event.stopPropagation()
          dropHint.value = id
          dropAfter.value = onTrailingHalf(event)
        },
        onDragleave() {
          if (dropHint.value === id) dropHint.value = ''
        },
        onDrop(event: DragEvent) {
          const brick = dragging.value

          if (!brick || !accepts) return

          event.preventDefault()
          event.stopPropagation()
          clearDrag()
          apply(brick, onTrailingHalf(event))
        },
      }
    }

    function tile(brick: Brick, region?: Region, row = 0) {
      return (
        <button
          type="button"
          key={brick}
          class={['layout-designer__tile', `layout-designer__tile--${brick}`]}
          data-tile={brick}
          aria-pressed={selected.value === brick}
          draggable="true"
          onDragstart={(event) => dragStart(event, brick)}
          onDragend={clearDrag}
          onClick={() => {
            selected.value = brick
          }}
          {...(region && isRowBrick(brick)
            ? dropEvents(
                brick,
                isRowBrick(dragging.value),
                (item, after) => {
                  if (!isRowBrick(item) || item === brick) return

                  const items = rowsOf(region)[row]
                  const before = after ? items[items.indexOf(brick) + 1] : brick

                  place(item, region, row, before)
                },
                true,
              )
            : {})}
        >
          {t(brick)}
        </button>
      )
    }

    function renderRows(region: Region) {
      const rows = rowsOf(region)

      return (
        <div class="layout-designer__rows" data-region={region}>
          {rows.map((row, index) => (
            <div
              key={[...row].sort().join('-')}
              class="layout-designer__row"
              aria-label={rowName(region, index)}
              role="group"
              {...dropEvents(
                `${region}-${index}`,
                isRowBrick(dragging.value),
                (item) => {
                  if (isRowBrick(item)) place(item, region, index)
                },
              )}
            >
              {row.map((brick) => tile(brick, region, index))}
            </div>
          ))}
          <button
            type="button"
            class="layout-designer__drop layout-designer__new-row"
            aria-disabled={!isRowBrick(selected.value)}
            tabindex={isRowBrick(selected.value) ? 0 : -1}
            onClick={() => {
              if (isRowBrick(selected.value))
                place(selected.value, region, rows.length)
            }}
            {...dropEvents(region, isRowBrick(dragging.value), (item) => {
              if (isRowBrick(item)) place(item, region, rows.length)
            })}
          >
            {t(region === 'rows' ? 'newTop' : 'newBottom')}
          </button>
        </div>
      )
    }

    function sideZone(side: 'left' | 'right') {
      if (dragging.value === 'sidebar' && design.sidebar !== side)
        return (
          <div
            class="layout-designer__drop layout-designer__rail"
            data-side={side}
            {...dropEvents(side, true, () => setSide(side))}
          >
            {t(side === 'left' ? 'sidebarLeft' : 'sidebarRight')}
          </div>
        )

      if (design.sidebar === side) return tile('sidebar')
    }

    function placementControls(brick: LayoutBlock) {
      const pos = positionOf(brick)

      if (!pos) return

      const rows = rowsOf(pos.region)
      const currentRow = `${pos.region}:${pos.row}`
      const options: SelectGroupOption[] = regions.map((region) => {
        const regionRows = rowsOf(region)

        return {
          type: 'group',
          key: region,
          label: t(region === 'rows' ? 'aboveContent' : 'belowContent'),
          children: [
            ...regionRows.map((_, index) => ({
              label: rowName(region, index),
              value: `${region}:${index}`,
            })),
            {
              label: t(region === 'rows' ? 'newTop' : 'newBottom'),
              value: `${region}:${regionRows.length}`,
            },
          ],
        }
      })

      return (
        <>
          <div
            class="layout-designer__placement"
            role="group"
            aria-labelledby={positionLabelId}
          >
            <span id={positionLabelId}>{t('position')}</span>
            <NSelect
              value={currentRow}
              options={options}
              virtualScroll={false}
              onUpdateValue={(value: string) => {
                if (value === currentRow) return

                const [region, index] = value.split(':')

                if (region === 'rows' || region === 'bottomRows')
                  place(brick, region, Number(index))
              }}
            />
          </div>
          <div class="layout-designer__buttons">
            <NButton
              size="small"
              disabled={pos.column === 0}
              onClick={() => shiftBrick(-1)}
            >
              {t('left')}
            </NButton>
            <NButton
              size="small"
              disabled={pos.column === rows[pos.row].length - 1}
              onClick={() => shiftBrick(1)}
            >
              {t('right')}
            </NButton>
            <NButton
              size="small"
              disabled={pos.region === 'rows' && pos.row === 0}
              onClick={() => shiftRow(-1)}
            >
              {t('rowUp')}
            </NButton>
            <NButton
              size="small"
              disabled={
                pos.region === 'bottomRows' && pos.row === rows.length - 1
              }
              onClick={() => shiftRow(1)}
            >
              {t('rowDown')}
            </NButton>
          </div>
        </>
      )
    }

    return () => (
      <section ref="editor" class="layout-designer__grid">
        <div class="layout-designer__palette">
          <h3>{t('library')}</h3>
          <p>{t('libraryHint')}</p>
          <div class="layout-designer__bricks">
            {bricks.map((brick) => (
              <button
                key={brick}
                type="button"
                draggable="true"
                data-palette={brick}
                class="layout-designer__brick"
                title={t(isPlaced(brick) ? 'selectBlock' : 'addBlock', {
                  block: t(brick),
                })}
                aria-label={t(isPlaced(brick) ? 'selectBlock' : 'addBlock', {
                  block: t(brick),
                })}
                onDragstart={(event) => dragStart(event, brick)}
                onDragend={clearDrag}
                onClick={() => add(brick)}
              >
                <span>{t(brick)}</span>
                <span aria-hidden="true">{isPlaced(brick) ? '✓' : '+'}</span>
              </button>
            ))}
          </div>
        </div>
        <div class="layout-designer__workspace">
          <div class="layout-designer__canvas-title">
            <h3>{t('preview')}</h3>
            {canPreview.value && (
              <NButton
                size="small"
                aria-pressed={previewing.value}
                onClick={togglePreview}
              >
                {t(previewing.value ? 'endPreview' : 'tryPreview')}
              </NButton>
            )}
          </div>
          <div class="layout-designer__canvas" data-sidebar={design.sidebar}>
            {sideZone('left')}
            <div class="layout-designer__viewer">
              {renderRows('rows')}
              <div class="layout-designer__outlet">
                <strong>{t('content')}</strong>
                <small>{t('contentHint')}</small>
              </div>
              {renderRows('bottomRows')}
              {design.footer
                ? tile('footer')
                : dragging.value === 'footer' && (
                    <div
                      class="layout-designer__drop layout-designer__footer-drop"
                      {...dropEvents('footer', true, () => add('footer'))}
                    >
                      {t('footer')}
                    </div>
                  )}
            </div>
            {sideZone('right')}
          </div>
          {selected.value && (
            <div class="layout-designer__inspector">
              <div class="layout-designer__selection">
                <strong>{t(selected.value)}</strong>
                <NButton
                  size="small"
                  onClick={() => {
                    if (selected.value) remove(selected.value)
                  }}
                >
                  {t('remove')}
                </NButton>
              </div>
              {isRowBrick(selected.value) && placementControls(selected.value)}
              {selected.value === 'sidebar' && (
                <div class="layout-designer__buttons">
                  {(['left', 'right'] as const).map((side) => (
                    <NButton
                      key={side}
                      size="small"
                      type={design.sidebar === side ? 'primary' : 'default'}
                      aria-pressed={design.sidebar === side}
                      onClick={() => setSide(side)}
                    >
                      {t(side === 'left' ? 'sidebarLeft' : 'sidebarRight')}
                    </NButton>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <p class="layout-designer__sr" role="status">
          {announcement.value}
        </p>
      </section>
    )
  },
})
