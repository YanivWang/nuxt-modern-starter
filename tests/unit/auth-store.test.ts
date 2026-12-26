// @vitest-environment nuxt
/*
  【文件职责】
    单测：auth store 登录 / 注册 / logout / refresh 与 cookie 绑定行为。

  【架构位置】
    tests/unit — Pinia + vi.mock app/api/auth、attribution-params。
    令牌 cookie 走 useCookie/useNuxtApp，需 Nuxt 运行时，故首行 `// @vitest-environment nuxt` opt-in。

  【主要导出 / 路由】
    describe auth store（多 it 块）

  【依赖关系】
    - 依赖：app/stores/auth.ts、app/utils/auth-session.ts
    - mock：loginApi、logoutApi、fetchMeApi、refreshApi、registerApi、clearAttributionParams

  【渲染 / 数据】
    无

  【边界与注意】
    不覆盖 UI router.push；register 断言不自动 fetchMe；修改 store action 须同步。
    令牌断言一律读 useAuthSession()，store 不再持有令牌（见 tests/unit/ssr-cache-safety.test.ts）。
    readPersisted 的用例直接写 document.cookie：它存在的意义就是绕开 ref，
    用 ref 去断言等于没测到这一点。
*/
import './support/stub-nuxt-fetch'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProductApiClient } from '../../app/api/auth'
import { useAuthStore } from '../../app/stores/auth'
import { useAuth } from '../../app/composables/useAuth'
import { createApiError } from '../../app/lib/http/error'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { THEME_STORAGE_KEY } from '../../config/theme'
import { AUTH_COOKIE_KEYS } from '../../config/auth'
import {
  requiresSecureCookie,
  tokenCookieOptions,
  useAuthSession
} from '../../app/utils/auth-session'

const apiMocks = vi.hoisted(() => ({
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
  fetchMeApi: vi.fn(),
  refreshApi: vi.fn(),
  registerApi: vi.fn()
}))

const attributionMocks = vi.hoisted(() => ({
  clearAttributionParams: vi.fn()
}))

vi.mock('../../app/utils/attribution-params', () => ({
  saveAttributionParams: vi.fn(),
  clearAttributionParams: attributionMocks.clearAttributionParams
}))

vi.mock('../../app/api/auth', async (original) => ({
  ...(await original<typeof import('../../app/api/auth')>()),
  ...apiMocks,
  normalizeAuthUser: (user: {
    id: string | number
    username: string
    avatar?: string | null
    nickname?: string | null
    roles?: string[]
    permissions?: string[]
  }) => ({
    id: user.id,
    username: user.username,
    avatar: user.avatar ?? null,
    nickname: user.nickname ?? null,
    roles: user.roles ?? [],
    permissions: user.permissions ?? []
  })
}))

/** 令牌唯一来源是会话模块；store 上没有令牌可读 */
const session = () => useAuthSession()

const tokenPair = (name: string) => ({
  code: 200,
  message: 'ok',
  data: {
    accessToken: name + '-access',
    refreshToken: name + '-refresh',
    accessTokenExpiresIn: 900,
    refreshTokenExpiresIn: 3600
  }
})
const me = (username: string, nickname = username) => ({
  code: 200,
  message: 'ok',
  data: { user: { id: username, username, nickname } }
})
const deferred = () => {
  let resolve!: (value: unknown) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<unknown>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    session().clear()
    vi.resetAllMocks()
    vi.stubGlobal(
      '$fetch',
      vi.fn((path, options) => {
        if (path !== '/refresh') throw Error('Unexpected ' + path)
        return apiMocks.refreshApi(options.body.refreshToken)
      })
    )
  })
  afterEach(() => vi.unstubAllGlobals())
  it('does not restore the user from a late /me after logout', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    apiMocks.fetchMeApi.mockReturnValueOnce(pending.promise)
    const request = store.fetchMe()
    await store.logout()
    pending.resolve(me('alice'))
    await Promise.allSettled([request])
    expect(store.user).toBeNull()
    expect(store.status).toBe('unauthenticated')
    expect(session().accessToken.value).toBeNull()
  })

  it.each(['bob', 'alice'])('discards old profile when %s signs in again', async (username) => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    apiMocks.fetchMeApi.mockReturnValueOnce(pending.promise)
    const request = store.fetchMe()
    apiMocks.loginApi.mockResolvedValueOnce(tokenPair('new'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me(username))
    await store.login({ username, password: 'secret' })
    pending.resolve(me('alice', 'old profile'))
    await Promise.allSettled([request])
    expect(store.user?.nickname).toBe(username)
    expect(session().accessToken.value).toBe('new-access')
    expect(store.isAuthenticated).toBe(true)
  })

  it('shares the refresh for bootstrap and a product 401', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('expired'))
    apiMocks.fetchMeApi
      .mockRejectedValueOnce(createApiError({ statusCode: 401 }))
      .mockResolvedValueOnce(me('alice'))
    const rotation = deferred()
    apiMocks.refreshApi.mockReturnValue(rotation.promise)
    const restoring = useAuth().ensureSession()
    await vi.waitFor(() => expect(apiMocks.refreshApi).toHaveBeenCalledOnce())
    const product = createProductApiClient({
      fetcher: vi
        .fn()
        .mockResolvedValueOnce({ code: 401, message: 'expired', data: null })
        .mockResolvedValueOnce({ code: 200, message: 'ok', data: null }) as unknown as typeof $fetch
    })
    const reading = product.request('/me/profile')
    await flushPromises()
    rotation.resolve(tokenPair('fresh'))
    await Promise.all([restoring, reading])
    expect(apiMocks.refreshApi).toHaveBeenCalledOnce()
    expect(store.user?.username).toBe('alice')
    expect(session().accessToken.value).toBe('fresh-access')
  })

  it('invalidates immediately when the remote logout is slow and cleanup throws', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('old'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('alice'))
    await store.fetchMe()
    const pending = deferred()
    apiMocks.logoutApi.mockReturnValueOnce(pending.promise)
    attributionMocks.clearAttributionParams.mockImplementationOnce(() => {
      throw new Error('storage unavailable')
    })
    const signingOut = store.logout()
    const userDuringLogout = store.user
    pending.reject(createApiError({ statusCode: 503 }))
    await expect(signingOut).rejects.toMatchObject({ statusCode: 503 })
    expect(userDuringLogout).toBeNull()
    expect(store.user).toBeNull()
    expect(session().accessToken.value).toBeNull()
    expect(apiMocks.logoutApi).toHaveBeenCalledWith('old-access', 'old-refresh')
  })

  it.each(['success', '401'])('ignores refresh %s after a new login', async (outcome) => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    apiMocks.refreshApi.mockReturnValueOnce(pending.promise)
    const refreshing = store.refresh()
    await vi.waitFor(() => expect(apiMocks.refreshApi).toHaveBeenCalledOnce())
    await store.logout()
    apiMocks.loginApi.mockResolvedValueOnce(tokenPair('bob'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('bob'))
    await store.login({ username: 'bob', password: 'secret' })
    if (outcome === '401') pending.reject(createApiError({ statusCode: 401 }))
    else pending.resolve(tokenPair('late'))
    await Promise.allSettled([refreshing])
    expect(store.status).toBe('authenticated')
    expect(store.user?.username).toBe('bob')
    expect(session().refreshToken.value).toBe('bob-refresh')
  })

  it('never retries the former user’s write under new credentials', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    const send = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce(me('bob'))
    const write = createProductApiClient({ fetcher: send as unknown as typeof $fetch }).request(
      '/me/profile',
      { method: 'PATCH' }
    )
    apiMocks.loginApi.mockResolvedValueOnce(tokenPair('bob'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('bob'))
    apiMocks.refreshApi.mockResolvedValueOnce(tokenPair('bob-refreshed'))
    await store.login({ username: 'bob', password: 'secret' })
    pending.resolve({ code: 401, message: 'expired', data: null })
    await Promise.allSettled([write])
    expect(send).toHaveBeenCalledOnce()
    expect(apiMocks.refreshApi).not.toHaveBeenCalled()
    expect(session().accessToken.value).toBe('bob-access')
  })

  it('does not let an old bootstrap failure reset a new login', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    apiMocks.fetchMeApi.mockReturnValueOnce(pending.promise)
    const restoring = useAuth().ensureSession()
    apiMocks.loginApi.mockResolvedValueOnce(tokenPair('bob'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('bob'))
    await store.login({ username: 'bob', password: 'secret' })
    apiMocks.refreshApi.mockRejectedValueOnce(createApiError({ statusCode: 401 }))
    pending.reject(createApiError({ statusCode: 401 }))
    await Promise.allSettled([restoring])
    expect(apiMocks.refreshApi).not.toHaveBeenCalled()
    expect(store.user?.username).toBe('bob')
  })

  it('writes tokens and hydrates user after login', async () => {
    apiMocks.loginApi.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })
    apiMocks.fetchMeApi.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        user: {
          id: 1,
          username: 'alice',
          nickname: 'Alice'
        }
      }
    })

    const authStore = useAuthStore()
    await authStore.login({ username: 'alice', password: 'secret' })

    expect(session().accessToken.value).toBe('access-token')
    expect(session().refreshToken.value).toBe('refresh-token')
    expect(authStore.user?.username).toBe('alice')
    expect(authStore.isAuthenticated).toBe(true)
    expect(apiMocks.fetchMeApi).toHaveBeenCalledWith('access-token')
  })

  it('resets the loading state and partial session when login fails', async () => {
    apiMocks.loginApi.mockRejectedValue(
      createApiError({ statusCode: 401, message: 'Invalid credentials' })
    )

    const authStore = useAuthStore()

    await expect(authStore.login({ username: 'alice', password: 'secret' })).rejects.toMatchObject({
      statusCode: 401
    })
    expect(authStore.status).toBe('unauthenticated')
    expect(session().accessToken.value).toBeFalsy()
    expect(session().refreshToken.value).toBeFalsy()
    expect(authStore.user).toBeNull()
  })

  it('uses strict same-site cookies for token persistence', () => {
    expect(tokenCookieOptions(60)).toMatchObject({
      maxAge: 60,
      path: '/',
      sameSite: 'strict'
    })
  })

  it('reads the tokens the browser actually holds, not this app instance ref', () => {
    // 跨标签页判断「别的标签页是不是已经换过令牌了」必须看 document.cookie：
    // ref 只是本 app 实例的快照，另一个标签页写完要靠 BroadcastChannel 异步同步过来。
    // 见 app/api/auth.ts 的 withCrossTabRefreshLock。
    document.cookie = `${AUTH_COOKIE_KEYS.accessToken}=cookie-access; path=/`
    document.cookie = `${AUTH_COOKIE_KEYS.refreshToken}=${encodeURIComponent('cookie/refresh')}; path=/`

    expect(session().readPersisted()).toEqual({
      accessToken: 'cookie-access',
      refreshToken: 'cookie/refresh'
    })
  })

  it('reports a missing or empty token cookie as null', () => {
    document.cookie = `${AUTH_COOKIE_KEYS.accessToken}=; path=/; max-age=0`
    document.cookie = `${AUTH_COOKIE_KEYS.refreshToken}=; path=/; max-age=0`

    expect(session().readPersisted()).toEqual({ accessToken: null, refreshToken: null })
  })

  it('marks token cookies Secure whenever the site is served over https', () => {
    // 判据跟传输协议走，不跟环境标签走
    expect(requiresSecureCookie('development', 'http://localhost:3000')).toBe(false)
    expect(requiresSecureCookie('production', 'http://internal.example')).toBe(true)
    expect(requiresSecureCookie('test', 'https://test.example.com')).toBe(true)
    expect(requiresSecureCookie('staging', 'https://staging.example.com')).toBe(true)
  })

  it('marks token cookies Secure in every tracked https environment profile', () => {
    // 直接拿仓库里的环境层比对：.env.test 就是 APP_ENV=test + https 站点 URL 的组合，
    // 只按 appEnv 判断时它的令牌 cookie 不带 Secure，而这里读的是真实文件，不是复述规则。
    const readEnv = (envFile: string) => {
      const lines = readFileSync(resolve(import.meta.dirname, '../..', envFile), 'utf8').split('\n')
      const valueOf = (key: string) =>
        lines
          .find((line) => line.startsWith(`${key}=`))
          ?.slice(key.length + 1)
          .trim() ?? ''

      return { appEnv: valueOf('NUXT_PUBLIC_APP_ENV'), siteUrl: valueOf('NUXT_PUBLIC_SITE_URL') }
    }

    for (const envFile of ['.env.dev', '.env.test', '.env.prod', '.env.e2e']) {
      const { appEnv, siteUrl } = readEnv(envFile)

      expect(
        requiresSecureCookie(appEnv, siteUrl),
        `${envFile}（${appEnv} / ${siteUrl}）的令牌 cookie Secure 判定不符合传输协议`
      ).toBe(siteUrl.startsWith('https://') || appEnv === 'production')
    }
  })

  it('clears tokens and user on logout', async () => {
    apiMocks.logoutApi.mockResolvedValue({ code: 200, message: 'ok' })

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })
    authStore.user = {
      id: 1,
      username: 'alice',
      avatar: null,
      nickname: null,
      roles: [],
      permissions: []
    }

    await authStore.logout()

    expect(attributionMocks.clearAttributionParams).toHaveBeenCalledOnce()
    expect(session().accessToken.value).toBeFalsy()
    expect(session().refreshToken.value).toBeFalsy()
    expect(authStore.user).toBeNull()
    expect(authStore.status).toBe('unauthenticated')
  })

  it('preserves tokens when refresh fails for a temporary backend error', async () => {
    apiMocks.refreshApi.mockRejectedValue(
      createApiError({ statusCode: 503, message: 'Backend unavailable' })
    )

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })

    await expect(authStore.refresh()).rejects.toMatchObject({ statusCode: 503 })

    expect(attributionMocks.clearAttributionParams).not.toHaveBeenCalled()
    expect(authStore.status).toBe('idle')
    expect(session().accessToken.value).toBe('access-token')
    expect(session().refreshToken.value).toBe('refresh-token')
  })

  it('clears tokens when the refresh token is unauthorized', async () => {
    apiMocks.refreshApi.mockRejectedValue(
      createApiError({ statusCode: 401, message: 'Refresh token expired' })
    )

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })

    await expect(authStore.refresh()).rejects.toMatchObject({ statusCode: 401 })
    expect(authStore.status).toBe('unauthenticated')
    expect(session().accessToken.value).toBeFalsy()
    expect(session().refreshToken.value).toBeFalsy()
  })

  it('fills user from /api/v1/me', async () => {
    apiMocks.fetchMeApi.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        user: {
          id: 'u_1',
          username: 'bob',
          roles: ['admin'],
          permissions: ['account:read']
        }
      }
    })

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })

    await authStore.fetchMe()

    expect(authStore.user).toMatchObject({
      id: 'u_1',
      username: 'bob',
      roles: ['admin'],
      permissions: ['account:read']
    })
    expect(authStore.status).toBe('authenticated')
  })

  it('refreshes tokens with the refresh token cookie', async () => {
    apiMocks.refreshApi.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'next-access-token',
        refreshToken: 'next-refresh-token',
        accessTokenExpiresIn: 900,
        refreshTokenExpiresIn: 3600
      }
    })

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })

    await expect(authStore.refresh()).resolves.toBe(true)

    expect(apiMocks.refreshApi).toHaveBeenCalledWith('refresh-token')
    expect(session().accessToken.value).toBe('next-access-token')
    expect(session().refreshToken.value).toBe('next-refresh-token')
  })

  it('registers without mutating the local session', async () => {
    apiMocks.registerApi.mockResolvedValue({
      code: 200,
      message: 'created',
      data: null
    })

    const authStore = useAuthStore()

    await expect(authStore.register({ username: 'alice', password: 'secret' })).resolves.toEqual({
      code: 200,
      message: 'created',
      data: null
    })

    expect(session().accessToken.value).toBeFalsy()
    expect(session().refreshToken.value).toBeFalsy()
    expect(authStore.user).toBeNull()
  })

  it('marks the session unauthenticated when fetching user without access token', async () => {
    const authStore = useAuthStore()

    await expect(authStore.fetchMe()).rejects.toMatchObject({
      statusCode: 401
    })
    expect(authStore.status).toBe('unauthenticated')
    expect(apiMocks.fetchMeApi).not.toHaveBeenCalled()
  })

  it('does not refresh or clear the session when /me has a temporary backend error', async () => {
    apiMocks.fetchMeApi.mockRejectedValue(
      createApiError({ statusCode: 503, message: 'Backend unavailable' })
    )

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token'
      }
    })

    await expect(useAuth().ensureSession()).rejects.toMatchObject({ statusCode: 503 })
    expect(apiMocks.refreshApi).not.toHaveBeenCalled()
    expect(session().accessToken.value).toBe('access-token')
    expect(session().refreshToken.value).toBe('refresh-token')
  })

  it('refreshes exactly once after /me returns an unauthorized error', async () => {
    apiMocks.fetchMeApi
      .mockRejectedValueOnce(createApiError({ statusCode: 401, message: 'Access token expired' }))
      .mockResolvedValueOnce({
        code: 200,
        message: 'ok',
        data: {
          user: {
            id: 1,
            username: 'alice'
          }
        }
      })
    apiMocks.refreshApi.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'next-access-token',
        refreshToken: 'next-refresh-token',
        accessTokenExpiresIn: 900,
        refreshTokenExpiresIn: 3600
      }
    })

    const authStore = useAuthStore()
    authStore.setTokens({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'expired-access-token',
        refreshToken: 'refresh-token'
      }
    })

    await expect(useAuth().ensureSession()).resolves.toBe(true)
    expect(apiMocks.refreshApi).toHaveBeenCalledOnce()
    expect(apiMocks.fetchMeApi).toHaveBeenCalledTimes(2)
    expect(apiMocks.fetchMeApi).toHaveBeenLastCalledWith('next-access-token')
    expect(authStore.status).toBe('authenticated')
  })

  it('clears only user data on invalidation and keeps preferences and public data', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const keys = [
      'auth-profile',
      'private:list',
      'private:record:1',
      'private:record:2',
      'private:draft:new'
    ]
    const app = useNuxtApp()
    for (const key of [...keys, 'public-news']) app.payload.data[key] = 'private fixture'
    const lang = useLanguageStore().currentLanguage
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    store.reset()
    for (const key of keys) expect(app.payload.data[key]).toBeUndefined()
    expect(app.payload.data['public-news']).toBe('private fixture')
    expect(useLanguageStore().currentLanguage).toBe(lang)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    delete app.payload.data['public-news']
    localStorage.removeItem(THEME_STORAGE_KEY)
  })

  it('ignores a login failure that arrives after the new user is active', async () => {
    const store = useAuthStore()
    const pending = deferred()
    apiMocks.loginApi.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(tokenPair('bob'))
    const old = store.login({ username: 'alice', password: 'secret' })
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('bob'))
    await store.login({ username: 'bob', password: 'secret' })
    pending.reject(createApiError({ statusCode: 401 }))
    await expect(old).rejects.toMatchObject({ name: 'AbortError' })
    expect(store.user?.username).toBe('bob')
    expect(store.status).toBe('authenticated')
  })

  it('does not kill an ongoing new refresh when the old one settles', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const first = deferred()
    const second = deferred()
    apiMocks.refreshApi.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const a = store.refresh()
    await vi.waitFor(() => expect(apiMocks.refreshApi).toHaveBeenCalledOnce())
    await store.logout()
    store.setTokens(tokenPair('bob'))
    const b = store.refresh()
    await vi.waitFor(() => expect(apiMocks.refreshApi).toHaveBeenCalledTimes(2))
    first.resolve(tokenPair('late'))
    await expect(a).rejects.toMatchObject({ name: 'AbortError' })
    expect(store.status).toBe('refreshing')
    const again = store.refresh()
    second.resolve(tokenPair('next'))
    await expect(Promise.all([b, again])).resolves.toEqual([true, true])
    expect(apiMocks.refreshApi).toHaveBeenCalledTimes(2)
    expect(session().accessToken.value).toBe('next-access')
  })

  it('retries just once under the same owner and expires only that session', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('alice'))
    await store.fetchMe()
    const send = vi.fn().mockResolvedValue({ code: 401, message: 'expired', data: null })
    apiMocks.refreshApi.mockResolvedValueOnce(tokenPair('next'))
    const client = createProductApiClient({ fetcher: send as unknown as typeof $fetch })
    await expect(client.request('/me/profile')).rejects.toMatchObject({ statusCode: 401 })
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls.map(([, opts]) => opts.headers.get('authorization'))).toEqual([
      'Bearer alice-access',
      'Bearer next-access'
    ])
    expect(apiMocks.refreshApi).toHaveBeenCalledOnce()
    expect(session().refreshToken.value).toBeNull()
    expect(store.user).toBeNull()
    expect(store.status).toBe('unauthenticated')
  })

  it('reuses the rotation when a slower 401 arrives after refresh completion', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const pending = deferred()
    const send = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce(me('alice'))
    const old = createProductApiClient({ fetcher: send as unknown as typeof $fetch }).request(
      '/me/profile'
    )
    apiMocks.refreshApi.mockResolvedValueOnce(tokenPair('next'))
    await store.refresh()
    pending.resolve({ code: 401, message: 'expired', data: null })
    await old
    expect(send.mock.calls[1]?.[1].headers.get('authorization')).toBe('Bearer next-access')
    expect(apiMocks.refreshApi).toHaveBeenCalledOnce()
  })

  it('detects a different login before a cross-tab notification and preserves its cookies', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    apiMocks.fetchMeApi.mockResolvedValueOnce(me('alice'))
    await store.fetchMe()
    const scope = session().generation.value
    const pending = deferred()
    apiMocks.refreshApi.mockReturnValueOnce(pending.promise)
    const refresh = store.refresh()
    await vi.waitFor(() => expect(apiMocks.refreshApi).toHaveBeenCalledOnce())
    document.cookie = AUTH_COOKIE_KEYS.sessionId + '=s-other; path=/'
    document.cookie = AUTH_COOKIE_KEYS.accessToken + '=other-access; path=/'
    document.cookie = AUTH_COOKIE_KEYS.refreshToken + '=other-refresh; path=/'
    pending.resolve(tokenPair('late'))
    await expect(refresh).rejects.toMatchObject({ name: 'AbortError' })
    expect(session().syncExternal()).toBe(true)
    expect(scope.signal.aborted).toBe(true)
    expect(store.user).toBeNull()
    expect(session().readPersisted()).toEqual({
      accessToken: 'other-access',
      refreshToken: 'other-refresh'
    })
    expect(session().syncExternal()).toBe(false)
  })

  it('drops bootstrap on refresh 401 but keeps credentials for a temporary error', async () => {
    const store = useAuthStore()
    const auth = useAuth()
    store.setTokens(tokenPair('alice'))
    apiMocks.fetchMeApi.mockRejectedValue(createApiError({ statusCode: 401 }))
    apiMocks.refreshApi
      .mockRejectedValueOnce(createApiError({ statusCode: 503 }))
      .mockRejectedValueOnce(createApiError({ statusCode: 401 }))
    await expect(auth.ensureSession()).rejects.toMatchObject({ statusCode: 503 })
    expect(session().refreshToken.value).toBe('alice-refresh')
    await expect(auth.ensureSession()).resolves.toBe(false)
    expect(session().refreshToken.value).toBeNull()
    expect(apiMocks.refreshApi).toHaveBeenCalledTimes(2)
  })

  it('preserves caller timeouts and cancellation alongside session invalidation', async () => {
    const store = useAuthStore()
    store.setTokens(tokenPair('alice'))
    const controller = new AbortController()
    const timeout = new AbortController()
    const deadline = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation((ms) => (ms === 60000 ? timeout.signal : new AbortController().signal))
    const send = vi.fn().mockResolvedValue(me('alice'))
    try {
      const client = createProductApiClient({ fetcher: send as unknown as typeof $fetch })
      await client.request('/uploads/large/init', { timeout: 60000 })
      await client.request('/uploads/large/1/status', { signal: controller.signal })
      await client.request('/me/profile')
      const [timed, manual, bound] = send.mock.calls.map(([, options]) => options.signal)
      expect(deadline.mock.calls.map(([ms]) => ms)).toEqual([60000, 15000, 15000])
      timeout.abort()
      expect(timed.aborted).toBe(true)
      expect(manual.aborted).toBe(false)
      controller.abort()
      expect(manual.aborted).toBe(true)
      expect(bound.aborted).toBe(false)
      store.reset()
      expect(bound.aborted).toBe(true)
    } finally {
      deadline.mockRestore()
    }
  })
})
