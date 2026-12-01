import { color } from 'echarts/core'

const composite = (foreground: number[], background: number[]) =>
  foreground
    .slice(0, 3)
    .map(
      (channel, index) =>
        channel * foreground[3] + background[index] * (1 - foreground[3]),
    )

const luminance = (rgb: number[]) =>
  rgb
    .map((channel) => {
      const value = channel / 255

      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    .reduce(
      (sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index],
      0,
    )

export const contrast = (
  foreground: string,
  background: string,
  surface = '#fff',
) => {
  // 暗色 Naive/Plain 文本和指示线含透明度；必须先与实际底色合成再计算对比度。
  const back = composite(color.parse(background), color.parse(surface))
  const front = composite(color.parse(foreground), back)
  const [lighter, darker] = [luminance(front), luminance(back)].sort(
    (a, b) => b - a,
  )

  return (lighter + 0.05) / (darker + 0.05)
}
