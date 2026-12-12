import type { RouteConfig } from '@/router/config/schema'
import { routeConfigSchema } from '@ray-template/routing/schema'
import * as v from 'valibot'
import { adminRequest, browserSessionEnabled } from './client'
import {
  accountProfileSchema,
  accountSessionsSchema,
  browserLoginResultSchema,
  changedSchema,
  loginResultSchema,
  sessionSchema,
  userListSchema,
  userOptionsSchema,
  userSchema,
} from './contracts'
import type {
  ChangePasswordInput,
  ProfileInput,
  UserInput,
  UserListParams,
  UserStatus,
} from './contracts'

const revisionHeaders = (revision?: string) =>
  revision ? { 'If-Match': `"${revision}"` } : {}

export const loginAdmin = (username: string, password: string) => {
  const options = {
    method: 'post',
    data: { username, password },
  }

  return browserSessionEnabled
    ? adminRequest('auth/login', browserLoginResultSchema, options)
    : adminRequest('auth/login', loginResultSchema, options)
}
export const getAdminSession = () =>
  adminRequest('auth/session', sessionSchema, { method: 'get' })
export const getAccountSessions = async (signal?: AbortSignal) => {
  let revision: string | undefined
  const data = await adminRequest(
    'auth/sessions',
    accountSessionsSchema,
    { method: 'get', signal },
    (value) => {
      revision = value
    },
  )

  if (!revision) throw new Error('Missing account session revision.')

  return { ...data, revision }
}
export const revokeOtherSessions = (revision: string) =>
  adminRequest('auth/sessions/others', changedSchema, {
    method: 'delete',
    headers: revisionHeaders(revision),
  })
export const logoutAdmin = () =>
  adminRequest('auth/logout', v.null(), { method: 'post' })
export const getAccountProfile = (signal?: AbortSignal) =>
  adminRequest('auth/profile', accountProfileSchema, { method: 'get', signal })
export const updateAccountProfile = (data: ProfileInput) =>
  adminRequest('auth/profile', accountProfileSchema, { method: 'patch', data })
export const changeAccountPassword = (data: ChangePasswordInput) =>
  adminRequest('auth/password', v.null(), { method: 'patch', data })
export const setUserCredential = (id: string, newPassword: string) =>
  adminRequest(`users/${encodeURIComponent(id)}/credential`, v.null(), {
    method: 'put',
    data: { newPassword },
  })
export const getAdminRoutes = (
  view?: 'editor',
  signal?: AbortSignal,
  onRevision?: (revision: string | undefined) => void,
) =>
  adminRequest(
    'route-config',
    routeConfigSchema,
    {
      method: 'get',
      params: view ? { view } : void 0,
      signal,
    },
    onRevision,
  )

export const updateAdminRoutes = (config: RouteConfig, revision?: string) =>
  adminRequest('route-config', routeConfigSchema, {
    method: 'put',
    data: config,
    headers: revisionHeaders(revision),
  })
export const getUserOptions = (signal?: AbortSignal) =>
  adminRequest('users/options', userOptionsSchema, { method: 'get', signal })
export const getUsers = async (
  params: UserListParams,
  signal?: AbortSignal,
) => {
  const { items, total } = await adminRequest('users', userListSchema, {
    method: 'get',
    params,
    signal,
  })

  return { data: items, total }
}
export const getUser = (
  id: string,
  signal?: AbortSignal,
  onRevision?: (revision: string | undefined) => void,
) =>
  adminRequest(
    `users/${encodeURIComponent(id)}`,
    userSchema,
    {
      method: 'get',
      signal,
    },
    onRevision,
  )
export const createUser = (data: UserInput) =>
  adminRequest('users', userSchema, { method: 'post', data })
export const updateUser = (id: string, data: UserInput, revision?: string) =>
  adminRequest(`users/${encodeURIComponent(id)}`, userSchema, {
    method: 'put',
    headers: revisionHeaders(revision),
    data,
  })
export const deleteUsers = (ids: string[]) =>
  adminRequest('users/batch-delete', changedSchema, {
    method: 'post',
    data: { ids },
  })
export const updateUserStatus = (ids: string[], status: UserStatus) =>
  adminRequest('users/status', changedSchema, {
    method: 'patch',
    data: { ids, status },
  })
export const resetDemoUsers = () =>
  adminRequest('users/reset', changedSchema, { method: 'post' })
