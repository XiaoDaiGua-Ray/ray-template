/**
 *
 * @param primary 用户选择的主色
 * @param hover 悬停与聚焦状态的主色
 * @param surface 当前风格和明暗模式的卡片底色
 * @param mode 当前明暗模式
 * @param secondary 深色模式下主色过暗时使用的文本色
 *
 * @description
 * 在主题底色上解析自定义主色。浅色实心按钮沿用白字，需要时加深填充色；
 * 深色按钮按实际填充色选取对比度更高的文字色。
 */
export function primaryButtonColors(
  primary: string,
  hover: string,
  surface: string,
  mode: 'light' | 'dark',
  secondary: string,
) {
  const canvas = document.createElement('canvas')

  canvas.width = 2
  canvas.height = 1
  const context = canvas.getContext('2d')

  if (!context) return

  context.fillStyle = surface
  context.fillRect(0, 0, 2, 1)

  for (const [index, color] of [primary, hover].entries()) {
    context.fillStyle = color
    context.fillRect(index, 0, 1, 1)
  }

  const pixels = context.getImageData(0, 0, 2, 1).data
  const colors = (index: number, whiteTextContrast?: number) => {
    const rgb = Array.from(pixels.slice(index, index + 3))
    const channels = rgb.map((byte) => {
      const channel = byte / 255

      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4
    })
    const [r, g, b] = channels
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const blackContrast = (luminance + 0.05) / 0.05
    const whiteContrast = 1.05 / (luminance + 0.05)
    let fill = rgb

    if (whiteTextContrast !== void 0 && whiteContrast < whiteTextContrast) {
      const scale = (1.05 / whiteTextContrast - 0.05) / luminance

      fill = channels.map((channel) => {
        const linear = channel * scale
        const srgb =
          linear <= 0.0031308
            ? linear * 12.92
            : 1.055 * linear ** (1 / 2.4) - 0.055

        return Math.floor(srgb * 255)
      })
    }

    return {
      luminance,
      fill: `rgb(${fill.join(', ')})`,
      text:
        whiteTextContrast !== void 0 || whiteContrast > blackContrast
          ? '#fff'
          : '#000',
    }
  }
  // 默认态预留对比度余量，让悬停提亮后仍满足白字可读性。
  const light = mode === 'light'
  const normal = colors(0, light ? 5 : void 0)
  const active = colors(4, light ? 4.5 : void 0)
  const pressed = light ? colors(0, 5.5) : normal
  // 深色页面上的主色文字也会出现在带底色的选中项上，需留出对比度余量。
  const textAccent = !light && normal.luminance < 0.45 ? secondary : normal.fill

  return {
    colorPrimary: normal.fill,
    colorPressedPrimary: pressed.fill,
    colorHoverPrimary: active.fill,
    colorFocusPrimary: active.fill,
    textColorPrimary: normal.text,
    textColorPressedPrimary: pressed.text,
    textColorHoverPrimary: active.text,
    textColorFocusPrimary: active.text,
    textColorTextPrimary: textAccent,
    ...(light && {
      borderPrimary: `1px solid ${normal.fill}`,
      borderHoverPrimary: `1px solid ${active.fill}`,
      borderPressedPrimary: `1px solid ${pressed.fill}`,
      borderFocusPrimary: `1px solid ${active.fill}`,
      textColorGhostPrimary: normal.fill,
      textColorGhostHoverPrimary: active.fill,
      textColorGhostPressedPrimary: pressed.fill,
      textColorGhostFocusPrimary: active.fill,
      textColorTextHoverPrimary: active.fill,
      textColorTextPressedPrimary: pressed.fill,
      textColorTextFocusPrimary: active.fill,
    }),
  }
}
