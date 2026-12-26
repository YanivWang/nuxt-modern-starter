/*
  【文件职责】
    鉴权 API adapter 与 Product client 定义：login / register / refresh / me / profile。
    refreshAccessTokenOnce 实现 401 单飞 refresh；createProductApiClient 供产品 adapter 使用。

  【架构位置】
    共享层 — app/api，被 auth store、共享产品 adapter、feature 私有 api adapter 消费。

  【主要导出 / 路由】
    createProductApiClient、refreshAccessTokenOnce、loginApi、registerApi、refreshApi、logoutApi、
    fetchMeApi、fetchProfileApi、updateProfileApi、normalizeAuthUser；
    并 re-export createAuthApiClient / AuthApiClientOptions

  【依赖关系】
    - 依赖：config/auth.ts、app/api/clients.ts、app/utils/auth-session.ts、app/types/user-profile.ts
    - 被引用：app/stores/auth.ts、app/api/workspace-project.ts、app/features/editor/api.ts

  【渲染 / 数据】
    adapter 相对路径：/login、/register、/refresh、/me 等（base 已含 /api/v1）。
    register 只发契约字段（不再夹带归因参数）；Product client 默认从 cookie 读 accessToken。

  【边界与注意】
    createProductApiClient 定义在此文件，不在 app/api/clients.ts。
    refresh 仅在明确 401 时清除令牌；临时网络/服务端错误保留本地会话。
    并发 401 共享同一 refreshPromise，以 Nuxt 应用当前的会话信号作为键而非模块单例，
    避免 SSR 下跨请求共用同一次 refresh。

    app 内单飞只解决了一半：refresh token 在后端是一次性的，轮换后旧值再用一次
    会被判成重放并撤销整条 token 家族，而多个标签页共用同一份 cookie。
    因此 refresh 还要经 Web Locks 在**浏览器级别**串行，见 withCrossTabRefreshLock。
*/
import { PROJECT_ID } from '../../config/site'
import { AUTH_API_ENDPOINTS, type AuthUser, type Permission, type Role } from '../../config/auth'
import type { ApiRequestOptions, ApiResponse } from '../lib/http/types'
import type { UserProfile, WritableUserProfileFields } from '../types/user-profile'
import { createAuthApiClient, type AuthApiClientOptions } from './clients'
import { useAuthSession } from '../utils/auth-session'
import { createApiError, isUnauthorizedError } from '../lib/http/error'

export { createAuthApiClient, type AuthApiClientOptions } from './clients'

export type AuthEnvelope = ApiResponse<null>

export type RegisterPayload = {
  username: string
  password: string
}

export type LoginPayload = RegisterPayload

export type TokenData = {
  accessToken: string
  refreshToken: string
  accessTokenExpiresIn?: number
  refreshTokenExpiresIn?: number
}

export type TokenResponse = ApiResponse<TokenData>

export type BackendUser = {
  id: string | number
  username: string
  avatar?: string | null
  nickname?: string | null
  roles?: Role[]
  permissions?: Permission[]
}

type MeData = {
  user: BackendUser
}

export type MeResponse = ApiResponse<MeData>

type ProfileData = {
  /** 用户从未填写过资料时为 null；PATCH 之后必定非空 */
  profile: UserProfile | null
}

export type ProfileResponse = ApiResponse<ProfileData>

/**
 * 后端 PATCH body schema 是 strict 的：多一个键返回 400 而不是被忽略。
 * 因此这里必须收敛到可写字段，不能写成 Record<string, ...> 由调用方自由发挥。
 */
export type UpdateProfilePayload = Partial<WritableUserProfileFields>

export type ProductApiClientOptions = Omit<AuthApiClientOptions, 'refreshAccessToken'>

type AuthSession = ReturnType<typeof useAuthSession>

// 每次身份变更都会替换 signal。清理旧任务时不会误删新会话的刷新任务。
const refreshTasks = new WeakMap<AbortSignal, Promise<string | null>>()
const REFRESH_LOCK_NAME = PROJECT_ID + ':auth-refresh'
const REFRESH_LOCK_WAIT_MS = 10_000
const SESSION_REQUEST_TIMEOUT_MS = 15_000

const rotateOrAdoptTokens = async (
  session: AuthSession,
  signal: AbortSignal,
  attempted: string
) => {
  session.assertCurrent(signal)
  const persisted = session.readPersisted()
  if (persisted.refreshToken && persisted.refreshToken !== attempted && persisted.accessToken) {
    session.write({ accessToken: persisted.accessToken, refreshToken: persisted.refreshToken })
    return persisted.accessToken
  }

  const refreshToken = persisted.refreshToken || attempted
  try {
    const response = await refreshApi(refreshToken)
    session.assertCurrent(signal)
    session.write(response.data)
    return response.data.accessToken
  } catch (error) {
    if (
      session.isCurrent(signal) &&
      isUnauthorizedError(error) &&
      session.refreshToken.value === refreshToken
    ) {
      session.clear()
    }
    throw error
  }
}

export const refreshAccessTokenOnce = (
  failedAccessToken?: string | null
): Promise<string | null> => {
  const session = useAuthSession()
  const { signal } = session.generation.value
  session.assertCurrent(signal)
  const running = refreshTasks.get(signal)
  if (running) return running
  // 一个较慢的 401 可能在同一会话已完成刷新之后才返回。
  if (
    failedAccessToken &&
    session.accessToken.value &&
    session.accessToken.value !== failedAccessToken
  ) {
    return Promise.resolve(session.accessToken.value)
  }
  const attempted = session.refreshToken.value
  if (!attempted) {
    session.clear()
    return Promise.resolve(null)
  }

  const app = tryUseNuxtApp()
  const rotate = () => rotateOrAdoptTokens(session, signal, attempted)
  const run = () => (app ? app.runWithContext(rotate) : rotate())
  // 只有不支持 Web Locks 时才退到应用内合并。排队或执行超时都不能再轮换一次。
  const locks = globalThis.navigator?.locks
  const acquire = async () =>
    locks
      ? await locks.request(
          REFRESH_LOCK_NAME,
          { signal: AbortSignal.any([signal, AbortSignal.timeout(REFRESH_LOCK_WAIT_MS)]) },
          run
        )
      : run()
  const result = acquire().finally(() => refreshTasks.delete(signal))
  refreshTasks.set(signal, result)
  return result
}

export const createProductApiClient = (options: ProductApiClientOptions = {}) => {
  const session = useAuthSession()
  const { signal } = session.generation.value
  const token = options.accessToken ?? session.accessToken.value
  const request = async <T>(path: Parameters<typeof $fetch>[0], init: ApiRequestOptions = {}) => {
    session.assertCurrent(signal)
    // ofetch 仅在未提供 signal 时创建 timeout，接入会话取消不能丢掉上传等调用方的超时。
    const signals = [signal]
    if (init.signal) signals.push(init.signal)
    if (init.timeout) signals.push(AbortSignal.timeout(init.timeout))
    const requestSignal = signals.length > 1 ? AbortSignal.any(signals) : signal

    let retriedWith: string | null = null
    const client = createAuthApiClient({
      ...options,
      accessToken: token,
      refreshAccessToken: async () => {
        requestSignal.throwIfAborted()
        session.assertCurrent(signal)
        const next = await refreshAccessTokenOnce(token)
        session.assertCurrent(signal)
        requestSignal.throwIfAborted()
        retriedWith = next
        return next
      }
    })
    try {
      const result = await client.request<T>(path, { ...init, signal: requestSignal })
      session.assertCurrent(signal)
      return result
    } catch (error) {
      if (
        retriedWith &&
        session.isCurrent(signal) &&
        session.accessToken.value === retriedWith &&
        isUnauthorizedError(error)
      ) {
        session.clear()
      }
      throw error
    }
  }
  return { request }
}

const sendAuthApiRequest = async <T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH'
    body?: unknown
    accessToken?: string | null
    /** true 时 401 走 refreshAccessTokenOnce 并重试一次（用于产品资料请求） */
    retryOnUnauthorized?: boolean
    signal?: AbortSignal
    timeout?: number
  } = {}
) => {
  const client = options.retryOnUnauthorized
    ? createProductApiClient({ accessToken: options.accessToken })
    : createAuthApiClient({ accessToken: options.accessToken })

  const response = await client.request<T>(path, {
    method: options.method || 'GET',
    ...(options.signal && { signal: options.signal }),
    ...(options.timeout && { timeout: options.timeout }),
    body: options.body as BodyInit | Record<string, unknown> | null | undefined
  })
  validateIdentityResponse(
    path,
    (response as ApiResponse<unknown>).data,
    options.method === 'PATCH'
  )
  return response
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0
const nullableText = (value: unknown) => value === null || typeof value === 'string'
const positive = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

function validateIdentityResponse(path: string, data: unknown, updated: boolean) {
  const { login, refresh, me, profile } = AUTH_API_ENDPOINTS
  if (path === login || path === refresh) {
    if (
      record(data) &&
      text(data.accessToken) &&
      text(data.refreshToken) &&
      positive(data.accessTokenExpiresIn) &&
      positive(data.refreshTokenExpiresIn)
    )
      return
  } else if (path === me) {
    const user = record(data) && data.user
    if (
      record(user) &&
      Number.isSafeInteger(user.id) &&
      text(user.username) &&
      nullableText(user.nickname) &&
      nullableText(user.avatar) &&
      [user.roles, user.permissions].every(
        (list) => list === undefined || (Array.isArray(list) && list.every(text))
      )
    )
      return
  } else if (path === profile) {
    const value = record(data) && data.profile
    if (!updated && value === null) return
    if (
      record(value) &&
      Number.isSafeInteger(value.id) &&
      Number.isSafeInteger(value.userId) &&
      text(value.createdAt) &&
      text(value.updatedAt) &&
      (value.isMarried === null || typeof value.isMarried === 'boolean') &&
      [
        'nickname',
        'avatar',
        'gender',
        'birthday',
        'bio',
        'address',
        'company',
        'jobTitle',
        'mom',
        'father',
        'university'
      ].every((key) => nullableText(value[key]))
    )
      return
  } else return
  throw createApiError({ statusCode: 502, message: 'Invalid account response' })
}

export const normalizeAuthUser = (user: BackendUser): AuthUser => ({
  id: user.id,
  username: user.username,
  avatar: user.avatar ?? null,
  nickname: user.nickname ?? null,
  roles: user.roles ?? [],
  permissions: user.permissions ?? []
})

/**
 * 注册只发契约声明过的字段。
 *
 * 这里曾把 localStorage 里的 utm_* / gclid 等归因参数浅合并进 body。那些键既不在
 * OpenAPI 的 /register 请求体里，后端的 Zod 也不是 strict 的 —— 它们被静默丢弃，
 * 整条链路从头到尾没有任何一端消费过。
 *
 * 删掉不是为了省事：本仓库所有契约机制都在防「接口说一套做一套」，
 * 而往请求里塞一份合同外的载荷正是那件事本身。真要做归因，应当是带契约、
 * 带存储、独立于鉴权领域的功能，而不是搭在注册接口上的暗管。
 * 采集本身保留（见 app/utils/attribution-params.ts），它对客户端分析仍然有用。
 */
export const registerApi = (payload: RegisterPayload) =>
  sendAuthApiRequest<AuthEnvelope>(AUTH_API_ENDPOINTS.register, {
    method: 'POST',
    body: payload
  })

export const loginApi = (payload: LoginPayload) =>
  sendAuthApiRequest<TokenResponse>(AUTH_API_ENDPOINTS.login, {
    signal: useAuthSession().generation.value.signal,
    method: 'POST',
    body: payload
  })

export const refreshApi = (refreshToken: string) =>
  sendAuthApiRequest<TokenResponse>(AUTH_API_ENDPOINTS.refresh, {
    signal: AbortSignal.any([
      useAuthSession().generation.value.signal,
      AbortSignal.timeout(SESSION_REQUEST_TIMEOUT_MS)
    ]),
    method: 'POST',
    body: { refreshToken }
  })

export const logoutApi = (accessToken: string | null, refreshToken: string | null) =>
  sendAuthApiRequest<AuthEnvelope>(AUTH_API_ENDPOINTS.logout, {
    timeout: SESSION_REQUEST_TIMEOUT_MS,
    method: 'POST',
    accessToken,
    body: { refreshToken }
  })

export const fetchMeApi = (accessToken: string) =>
  sendAuthApiRequest<MeResponse>(AUTH_API_ENDPOINTS.me, {
    signal: useAuthSession().generation.value.signal,
    accessToken
  })

export const fetchProfileApi = (accessToken: string) =>
  sendAuthApiRequest<ProfileResponse>(AUTH_API_ENDPOINTS.profile, {
    accessToken,
    retryOnUnauthorized: true
  })

export const updateProfileApi = (accessToken: string, payload: UpdateProfilePayload) =>
  sendAuthApiRequest<ProfileResponse>(AUTH_API_ENDPOINTS.profile, {
    method: 'PATCH',
    accessToken,
    body: payload,
    retryOnUnauthorized: true
  })
