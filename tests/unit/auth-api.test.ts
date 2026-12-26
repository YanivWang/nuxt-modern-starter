/*
  【文件职责】
    单测：app/api/auth refreshAccessTokenOnce 单飞、register 请求体只含契约字段。

  【架构位置】
    tests/unit — mock auth-session、clients、attribution。

  【主要导出 / 路由】
    describe auth api（refresh / register 等）

  【依赖关系】
    - 依赖：app/api/auth.ts
    - mock：useAuthSession、createAuthApiClient

  【渲染 / 数据】
    无

  【边界与注意】
    不覆盖完整 login 页面流；并发 refresh 单飞行为必测。
    单飞任务按当前 app 会话信号区分。

    模拟锁等待和执行超时，真实跨页互斥另由 Playwright 验证。
*/
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sessionMocks = vi.hoisted(() => ({
  accessToken: { value: null as string | null },
  refreshToken: { value: null as string | null },
  /** 浏览器 cookie 里当前那一对令牌；跨标签页用例通过它模拟「别的标签页已经换过了」 */
  persisted: { accessToken: null as string | null, refreshToken: null as string | null },
  generation: { value: new AbortController() },
  isCurrent: () => true,
  assertCurrent: vi.fn(),
  readPersisted: vi.fn(() => sessionMocks.persisted),
  write: vi.fn(),
  clear: vi.fn()
}))

const clientMocks = vi.hoisted(() => ({
  request: vi.fn()
}))

vi.mock('../../app/utils/auth-session', () => ({
  useAuthSession: () => sessionMocks
}))
vi.mock('../../app/api/clients', () => ({
  createAuthApiClient: vi.fn(() => ({
    request: clientMocks.request
  }))
}))

describe('auth api', () => {
  beforeEach(async () => {
    vi.resetModules()
    vi.clearAllMocks()
    sessionMocks.accessToken.value = 'access-token'
    sessionMocks.refreshToken.value = 'refresh-token'
    // 默认：cookie 里就是本标签页手上这一对，没有别的标签页动过
    sessionMocks.persisted = { accessToken: 'access-token', refreshToken: 'refresh-token' }
  })

  afterEach(() => vi.unstubAllGlobals())
  it('rejects malformed account data before persistence', async () => {
    const { loginApi, refreshAccessTokenOnce, fetchMeApi, fetchProfileApi, updateProfileApi } =
      await import('../../app/api/auth')
    for (const [call, data] of [
      [
        () => loginApi({ username: 'alice', password: 'x' }),
        { accessToken: 'access', refreshToken: 'refresh' }
      ],
      [() => refreshAccessTokenOnce(), { refreshToken: 'only' }],
      [() => fetchMeApi('access'), { user: { id: 1 } }],
      [() => fetchProfileApi('access'), { profile: { nickname: 'unsafe' } }],
      [() => updateProfileApi('access', { nickname: null }), { profile: null }]
    ] as const) {
      clientMocks.request.mockResolvedValueOnce({ code: 200, message: 'ok', data })
      await expect(call()).rejects.toMatchObject({ statusCode: 502 })
      expect(sessionMocks.write).not.toHaveBeenCalled()
    }
  })
  it.each(['waiting', 'running'])(
    'never starts a competing refresh after timeout while %s',
    async (where) => {
      const timeout = new DOMException('deadline', 'TimeoutError')
      const request = vi.fn((_key, _options, run) => {
        if (where === 'waiting') return Promise.reject(timeout)
        return run()
      })
      vi.stubGlobal('navigator', { locks: { request } })
      clientMocks.request.mockRejectedValue(timeout)
      const { refreshAccessTokenOnce } = await import('../../app/api/auth')
      await expect(refreshAccessTokenOnce()).rejects.toBe(timeout)
      expect(clientMocks.request).toHaveBeenCalledTimes(where === 'waiting' ? 0 : 1)
      expect(sessionMocks.clear).not.toHaveBeenCalled()
    }
  )

  it('deduplicates concurrent refresh requests', async () => {
    let resolveRefresh: ((value: unknown) => void) | undefined
    clientMocks.request.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve
        })
    )

    const { refreshAccessTokenOnce } = await import('../../app/api/auth')
    const first = refreshAccessTokenOnce()
    const second = refreshAccessTokenOnce()

    expect(clientMocks.request).toHaveBeenCalledTimes(1)

    resolveRefresh?.({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'next-access-token',
        refreshToken: 'next-refresh-token',
        accessTokenExpiresIn: 900,
        refreshTokenExpiresIn: 3600
      }
    })

    await expect(first).resolves.toBe('next-access-token')
    await expect(second).resolves.toBe('next-access-token')
  })

  it('keeps the local session when refresh fails for a temporary backend error', async () => {
    const { createApiError } = await import('../../app/lib/http/error')
    clientMocks.request.mockRejectedValue(
      createApiError({ statusCode: 503, message: 'Backend unavailable' })
    )

    const { refreshAccessTokenOnce } = await import('../../app/api/auth')

    await expect(refreshAccessTokenOnce()).rejects.toMatchObject({ statusCode: 503 })
    expect(sessionMocks.clear).not.toHaveBeenCalled()
  })

  it('clears the local session when the refresh token is unauthorized', async () => {
    const { createApiError } = await import('../../app/lib/http/error')
    clientMocks.request.mockRejectedValue(
      createApiError({ statusCode: 401, message: 'Refresh token expired' })
    )

    const { refreshAccessTokenOnce } = await import('../../app/api/auth')

    await expect(refreshAccessTokenOnce()).rejects.toMatchObject({ statusCode: 401 })
    expect(sessionMocks.clear).toHaveBeenCalledOnce()
  })

  it('adopts the tokens another tab already rotated instead of replaying the old one', async () => {
    // 后端的 refresh token 是一次性的：拿已经被轮换掉的旧值再换一次会被判成重放，
    // 整条 token 家族被撤销 —— 两个标签页会一起被登出。
    sessionMocks.persisted = {
      accessToken: 'access-token-from-other-tab',
      refreshToken: 'refresh-token-from-other-tab'
    }

    const { refreshAccessTokenOnce } = await import('../../app/api/auth')

    await expect(refreshAccessTokenOnce()).resolves.toBe('access-token-from-other-tab')
    expect(clientMocks.request).not.toHaveBeenCalled()
    expect(sessionMocks.write).toHaveBeenCalledWith({
      accessToken: 'access-token-from-other-tab',
      refreshToken: 'refresh-token-from-other-tab'
    })
  })

  it('refreshes with the cookie value rather than the ref snapshot', async () => {
    // ref 是本 app 实例的快照，可能已经落后于浏览器里真正存着的那一份
    sessionMocks.persisted = { accessToken: null, refreshToken: 'refresh-token-from-cookie' }
    clientMocks.request.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        accessToken: 'next-access-token',
        refreshToken: 'next-refresh-token',
        accessTokenExpiresIn: 900,
        refreshTokenExpiresIn: 3600
      }
    })

    const { refreshAccessTokenOnce } = await import('../../app/api/auth')
    await refreshAccessTokenOnce()

    expect(clientMocks.request).toHaveBeenCalledWith('/refresh', {
      method: 'POST',
      signal: expect.any(AbortSignal),
      timeout: 15000,
      body: { refreshToken: 'refresh-token-from-cookie' }
    })
  })

  it('sends only the fields the register contract declares', async () => {
    // 此前这里把 localStorage 的 utm_* / gclid 浅合并进 body。那些键不在 OpenAPI
    // 的 /register 请求体里，后端 Zod 非 strict 会静默丢弃 —— 一条从未接通的暗管。
    // 契约侧的对应断言在 tests/unit/api-contract.test.ts。
    clientMocks.request.mockResolvedValue({
      code: 200,
      message: 'created',
      data: null
    })

    const { registerApi } = await import('../../app/api/auth')
    await registerApi({ username: 'alice', password: 'secret' })

    expect(clientMocks.request).toHaveBeenCalledWith('/register', {
      method: 'POST',
      body: { username: 'alice', password: 'secret' }
    })
  })
})
