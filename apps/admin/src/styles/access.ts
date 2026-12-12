import './access.scss'

export const accessInputTheme = {
  heightLarge: 'var(--access-control-height)',
  fontSizeLarge: 'var(--access-input-size)',
  paddingLarge: '0 12px',
  textColor: 'var(--access-ink)',
  color: 'var(--r-surface)',
  colorFocus: 'var(--r-surface)',
  border: '1px solid var(--r-control-border)',
  borderHover: '1px solid var(--access-focus)',
  borderFocus: '1px solid var(--access-focus)',
  boxShadowFocus:
    '0 0 0 3px color-mix(in srgb, var(--access-focus) 18%, transparent)',
}

export const accessFieldTheme = {
  labelHeightMedium: '28px',
  labelPaddingVertical: '0 0 10px',
  labelFontWeight: '500',
  labelTextColor: 'var(--access-ink)',
  feedbackHeightMedium: '30px',
  feedbackFontSizeMedium: '13px',
  feedbackPadding: '5px 0 7px',
}
