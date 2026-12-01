export const layoutIdPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const layoutIdMaxLength = 64

export function isLayoutId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= layoutIdMaxLength &&
    layoutIdPattern.test(value)
  )
}
