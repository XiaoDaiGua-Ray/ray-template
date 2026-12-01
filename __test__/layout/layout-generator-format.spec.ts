// @vitest-environment node
import { generateLayoutSource } from '@/layout/designer'
import type { LayoutDesign } from '@/layout/designer'
import * as prettier from 'prettier'
import ts from 'typescript'

it('keeps generated definitions formatted and preserves display names as literal text', async () => {
  const path = 'apps/admin/src/layout/definitions/demo.layout.tsx'
  const config = await prettier.resolveConfig(path)
  const labels = [
    'My workspace',
    'A'.repeat(80),
    '中文布局'.repeat(20),
    'Dana\'s "Design" \\ `label` ${name} 👩‍💻',
    'Left\u2028right\u00a0edge\u0085end',
    'Direction\u2066A\u2069, control\u007f and C1\u009bend',
    ['Backslashes', '\\'.repeat(3), '`', '${name}', '"', '\ud800'].join(''),
  ]
  const arrangements: LayoutDesign['rows'][] = [
    [['tabs']],
    [['navigation']],
    [['breadcrumb'], ['actions']],
    [['actions', 'tabs'], ['navigation']],
    [['breadcrumb'], ['actions'], ['tabs'], ['navigation']],
  ]

  for (const [index, label] of labels.entries()) {
    const design = {
      id: 'a'.repeat(64),
      label,
      rows: arrangements[index % arrangements.length],
      selectable: true,
    }
    const source = generateLayoutSource(design)

    expect(await prettier.format(source, { ...config, filepath: path })).toBe(
      source,
    )
    const file = ts.createSourceFile(
      path,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    )
    const readLabel = (node: ts.Node): ts.StringLiteralLike | undefined => {
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText(file) === 'label' &&
        ts.isStringLiteralLike(node.initializer)
      ) {
        return node.initializer
      }

      return node.forEachChild(readLabel)
    }

    const literal = readLabel(file)

    expect.assert(literal)
    expect(literal.text).toBe(label)
    const normalized =
      source.slice(0, literal.getStart(file)) +
      '`Baseline`' +
      source.slice(literal.end)

    expect(normalized).toBe(
      generateLayoutSource({ ...design, label: 'Baseline' }),
    )
    expect(source).not.toMatch(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u)
  }
})

it.each(['none', 'left', 'right'] as const)(
  'renders only the requested sidebar and footer for %s placement',
  async (sidebar) => {
    const path = 'apps/admin/src/layout/definitions/demo.layout.tsx'
    const config = await prettier.resolveConfig(path)

    for (const footer of [false, true]) {
      for (const rows of [[], [['tabs']]]) {
        const design = {
          id: 'layout-demo',
          label: 'Layout',
          selectable: true,
          rows,
          sidebar,
          footer,
        }

        const source = generateLayoutSource(design)

        expect(
          await prettier.format(source, { ...config, filepath: path }),
        ).toBe(source)
        expect(source.includes('header: () =>')).toBe(rows.length > 0)
        expect(source.includes('footer: () => <LayoutFooter />')).toBe(footer)

        if (sidebar === 'none') {
          expect(source).not.toContain('LayoutNavigation')
          expect(source).not.toContain('sidebarPlacement')
        } else {
          expect(source).toContain(`sidebarPlacement="${sidebar}"`)
          expect(source).toContain(
            sidebar === 'right'
              ? '<LayoutNavigation end />'
              : '<LayoutNavigation />',
          )
        }
      }
    }
  },
)

it('preserves top and bottom row order in the preview and renderer', async () => {
  const path = 'apps/admin/src/layout/definitions/demo.layout.tsx'
  const config = await prettier.resolveConfig(path)
  const source = generateLayoutSource({
    id: 'bottom-layout',
    label: 'Bottom',
    selectable: true,
    rows: [['breadcrumb']],
    bottomRows: [['navigation'], ['actions', 'tabs']],
    sidebar: 'right',
    footer: true,
  })

  expect(await prettier.format(source, { ...config, filepath: path })).toBe(
    source,
  )
  expect(source).toContain("rows: [['breadcrumb']]")
  expect(source).toContain("bottomRows: [['navigation'], ['actions', 'tabs']]")
  expect(source).toContain("sidebar: 'right'")
  expect(source).toContain('footer: true')
  expect(source).toMatch(
    /bottom: \(\) => \([\s\S]*<LayoutTopNavigation \/>[\s\S]*<LayoutHeaderActions \/>\s+<LayoutTabs \/>/,
  )
})
