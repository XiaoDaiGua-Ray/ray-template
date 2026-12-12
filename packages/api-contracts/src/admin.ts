import * as v from 'valibot'

const text = (max: number) => v.pipe(v.string(), v.trim(), v.maxLength(max))

export const userInputSchema = v.object({
  username: v.pipe(text(32), v.minLength(2), v.regex(/^\S+$/u)),
  name: v.pipe(text(60), v.minLength(1)),
  email: v.pipe(text(120), v.email()),
  phone: v.pipe(text(24), v.regex(/^[+\d ()-]*$/u)),
  departmentId: v.pipe(text(80), v.minLength(1)),
  role: v.pipe(text(80), v.minLength(1)),
  status: v.picklist(['enabled', 'disabled']),
  remark: text(300),
})
export type UserInput = v.InferOutput<typeof userInputSchema>
export const userSchema = v.object({
  ...userInputSchema.entries,
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  createdAt: v.pipe(v.string(), v.isoTimestamp()),
})
export type AdminUser = v.InferOutput<typeof userSchema>
export type UserStatus = AdminUser['status']

export const departmentSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  parentId: v.nullable(v.string()),
  name: v.string(),
  labelKey: v.optional(v.string()),
})
export type Department = v.InferOutput<typeof departmentSchema>
export const roleOptionSchema = v.object({
  value: v.string(),
  label: v.string(),
  labelKey: v.optional(v.string()),
  disabled: v.optional(v.boolean()),
})
export const userOptionsSchema = v.pipe(
  v.object({
    departments: v.array(departmentSchema),
    roles: v.array(roleOptionSchema),
  }),
  v.check(({ departments, roles }) => {
    const byId = new Map(departments.map((item) => [item.id, item]))

    if (
      byId.size !== departments.length ||
      new Set(roles.map((item) => item.value)).size !== roles.length
    )
      return false

    const connected = new Set<string>()

    return departments.every((item) => {
      const seen = new Set<string>()
      let current: Department | undefined = item

      while (current && !connected.has(current.id)) {
        if (seen.has(current.id)) return false

        seen.add(current.id)

        if (current.parentId === null) break

        current = byId.get(current.parentId)
      }

      if (!current) return false

      for (const id of seen) connected.add(id)

      return true
    })
  }, 'Departments must form a tree with unique identifiers.'),
)
export type UserOptions = v.InferOutput<typeof userOptionsSchema>

export const profileSchema = v.object({
  id: v.string(),
  username: v.string(),
  name: v.string(),
  role: v.string(),
  avatar: v.optional(v.string()),
})
export const sessionSchema = v.object({
  user: profileSchema,
  permissions: v.array(v.string()),
  expiresAt: v.optional(v.pipe(v.string(), v.isoTimestamp())),
})
export type SessionInfo = v.InferOutput<typeof sessionSchema>

const sessionTimesSchema = v.strictObject({
  createdAt: v.pipe(v.string(), v.isoTimestamp()),
  expiresAt: v.pipe(v.string(), v.isoTimestamp()),
})

export const accountSessionsSchema = v.strictObject({
  current: sessionTimesSchema,
  others: v.array(sessionTimesSchema),
})
export type AccountSessions = v.InferOutput<typeof accountSessionsSchema>
export const loginInputSchema = v.object({
  username: v.pipe(text(80), v.minLength(1)),
  password: v.pipe(v.string(), v.minLength(1), v.maxLength(128)),
})
export type LoginInput = v.InferInput<typeof loginInputSchema>
export const browserLoginResultSchema = v.object({
  ...sessionSchema.entries,
  expiresAt: v.pipe(v.string(), v.isoTimestamp()),
})
export const loginResultSchema = v.object({
  ...browserLoginResultSchema.entries,
  accessToken: v.pipe(v.string(), v.minLength(1)),
})
export type LoginResult = v.InferOutput<typeof loginResultSchema>

export const profileInputSchema = v.strictObject({
  name: userInputSchema.entries.name,
  phone: userInputSchema.entries.phone,
})
export const accountProfileSchema = v.object({
  ...profileSchema.entries,
  ...profileInputSchema.entries,
  email: userInputSchema.entries.email,
  department: departmentSchema,
})
export type ProfileInput = v.InferInput<typeof profileInputSchema>
export type AccountProfile = v.InferOutput<typeof accountProfileSchema>

const newPasswordSchema = v.pipe(v.string(), v.minLength(12), v.maxLength(128))

export const credentialInputSchema = v.strictObject({
  newPassword: newPasswordSchema,
})
export const changePasswordSchema = v.strictObject({
  currentPassword: loginInputSchema.entries.password,
  newPassword: newPasswordSchema,
})
export type CredentialInput = v.InferInput<typeof credentialInputSchema>
export type ChangePasswordInput = v.InferInput<typeof changePasswordSchema>

export interface ApiResponse<T> {
  code: number
  msg: string
  data: T
  revision?: string
  error?: { key: string; fields?: Record<string, string> }
}
export const envelopeSchema = v.object({
  code: v.number(),
  msg: v.string(),
  data: v.unknown(),
  revision: v.optional(v.string()),
  error: v.optional(
    v.object({
      key: v.string(),
      fields: v.optional(v.record(v.string(), v.string())),
    }),
  ),
})
/**
 *
 * @param value 编辑接口返回的资源快照
 *
 * @returns 快照内容的 SHA-256 摘要，供条件写入核对版本。
 */
export async function editRevision(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  const digest = await crypto.subtle.digest('SHA-256', bytes)

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export const userListSchema = v.object({
  items: v.array(
    v.object({
      ...userSchema.entries,
      credentialPending: v.optional(
        v.pipe(
          v.boolean(),
          v.description(
            'True when no password is configured. Only returned for other accounts whose credentials the caller can manage.',
          ),
        ),
      ),
    }),
  ),
  total: v.pipe(v.number(), v.integer(), v.minValue(0)),
})
export type UserList = v.InferOutput<typeof userListSchema>
export const userListQuerySchema = v.object({
  page: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
  pageSize: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100)),
  ),
  name: v.optional(text(60)),
  username: v.optional(text(32)),
  email: v.optional(text(120)),
  departmentId: v.optional(text(80)),
  status: v.optional(v.picklist(['enabled', 'disabled'])),
  role: v.optional(text(80)),
})
export type UserListParams = v.InferOutput<typeof userListQuerySchema>
export const idsSchema = v.object({
  ids: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1))),
    v.minLength(1),
    v.maxLength(500),
  ),
})
export type IdsInput = v.InferInput<typeof idsSchema>
export const statusInputSchema = v.object({
  ...idsSchema.entries,
  status: v.picklist(['enabled', 'disabled']),
})
export type StatusInput = v.InferInput<typeof statusInputSchema>
export const changedSchema = v.object({
  affected: v.pipe(v.number(), v.integer(), v.minValue(0)),
})
export type Changed = v.InferOutput<typeof changedSchema>

export const permissionCodes = [
  'users:read',
  'users:create',
  'users:update',
  'users:delete',
  'users:status',
  'users:credentials',
  'users:reset',
  'routes:read',
  'routes:write',
] as const
export type PermissionCode = (typeof permissionCodes)[number]
