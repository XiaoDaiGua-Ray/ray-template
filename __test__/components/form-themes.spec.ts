import { darkTheme, lightTheme } from 'naive-ui'
import {
  createRayThemeStyle,
  themeStyleOverrides,
  themeStyles,
} from '../../packages/ui/src/theme-presets'
import { contrast } from '../utils/color-contrast'

it('keeps the chosen gradient color separate from the readable text accent', () => {
  const common = { ...lightTheme.common, primaryColor: '#dbcb02' }
  const Button = { textColorTextPrimary: 'rgb(121, 112, 0)' }
  const style = createRayThemeStyle(common, { Button })

  expect(style['--r-token-primary']).toBe(common.primaryColor)
  expect(style['--r-token-primary-text']).toBe(Button.textColorTextPrimary)
  expect(createRayThemeStyle(common, {})['--r-token-primary-text']).toBe(
    common.primaryColor,
  )
})

it.each(themeStyles)(
  '%s keeps editable fields and primary buttons legible in both modes',
  (style) => {
    for (const mode of ['light', 'dark'] as const) {
      const base = mode === 'light' ? lightTheme : darkTheme
      const overrides = themeStyleOverrides[style][mode]
      const common = { ...base.common, ...overrides.common }
      const input = { ...base.Input.self!(common), ...overrides.Input }
      const selection = {
        ...base.Select.peers!.InternalSelection.self!(common),
        ...overrides.InternalSelection,
      }
      const button = { ...base.Button.self!(common), ...overrides.Button }

      for (const field of [input, selection]) {
        expect(
          contrast(field.placeholderColor, field.color, common.cardColor),
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrast(field.border.replace(/^1px solid /, ''), common.cardColor),
        ).toBeGreaterThanOrEqual(3)
      }

      for (const [text, fill] of [
        [button.textColorPrimary, button.colorPrimary],
        [button.textColorHoverPrimary, button.colorHoverPrimary],
        [button.textColorPressedPrimary, button.colorPressedPrimary],
        [button.textColorFocusPrimary, button.colorFocusPrimary],
      ]) {
        expect(contrast(text, fill, common.cardColor)).toBeGreaterThanOrEqual(
          4.5,
        )
      }
    }
  },
)
