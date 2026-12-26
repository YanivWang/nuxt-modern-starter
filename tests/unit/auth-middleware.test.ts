// @vitest-environment nuxt
/*
  【文件职责】
    单测：app/middleware/auth.ts 登录 redirect 与 RBAC 决策树纯函数。

  【架构位置】
    tests/unit — 无 Pinia / API mock。

  【主要导出 / 路由】
    describe auth middleware decisions

  【依赖关系】
    - 依赖：app/middleware/auth.ts
    - mock：无（hasRole/can 由测试注入 stub）

  【渲染 / 数据】
    无

  【边界与注意】
    覆盖恢复中换号时取消原导航，回跳地址解析由独立测试覆盖。
*/
import { describe, expect, it, vi } from 'vitest'
import { useAuthSession } from '../../app/utils/auth-session'
import authMiddleware, {
  buildAuthLoginRedirect,
  isAuthorized,
  resolveAuthMiddlewareDecision
} from '../../app/middleware/auth'

describe('auth middleware decisions', () => {
  it('redirects unauthenticated users to sign-in with the original path', () => {
    expect(buildAuthLoginRedirect('/sign-in', '/account?tab=profile')).toEqual({
      path: '/sign-in',
      query: {
        redirect: '/account?tab=profile'
      }
    })

    expect(
      resolveAuthMiddlewareDecision(false, '/sign-in', '/account?tab=profile', undefined, {
        hasRole: () => false,
        can: () => false
      })
    ).toEqual({
      type: 'redirect',
      location: {
        path: '/sign-in',
        query: {
          redirect: '/account?tab=profile'
        }
      }
    })
  })

  it('allows authenticated users when no role or permission is required', () => {
    expect(
      isAuthorized(undefined, {
        hasRole: () => false,
        can: () => false
      })
    ).toBe(true)
  })

  it('checks role and permission requirements', () => {
    expect(
      isAuthorized(
        {
          roles: ['admin'],
          permissions: ['account:read']
        },
        {
          hasRole: (role) => role === 'admin',
          can: (permission) => permission === 'account:read'
        }
      )
    ).toBe(true)

    expect(
      isAuthorized(
        {
          roles: ['admin'],
          permissions: ['account:write']
        },
        {
          hasRole: (role) => role === 'admin',
          can: (permission) => permission === 'account:read'
        }
      )
    ).toBe(false)
  })

  it('returns a 403 decision for authenticated users without required permission', () => {
    expect(
      resolveAuthMiddlewareDecision(
        true,
        '/sign-in',
        '/account',
        {
          permissions: ['account:write']
        },
        {
          hasRole: () => false,
          can: (permission) => permission === 'account:read'
        }
      )
    ).toEqual({
      type: 'error',
      statusCode: 403,
      statusMessage: 'error.forbidden'
    })
  })
})
it('cancels a navigation if another login supersedes the session being restored', async () => {
  const store = useAuthStore()
  const session = useAuthSession()
  store.reset()
  session.write({ accessToken: 'old', refreshToken: 'refresh' })
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const fetch = vi.spyOn(store, 'fetchMe').mockImplementationOnce(async () => {
    await pending
    throw new Error('obsolete request')
  })
  const router = useRouter()
  const navigating = authMiddleware(router.resolve('/account'), router.currentRoute.value)
  expect(fetch).toHaveBeenCalledOnce()
  store.setTokens({ code: 200, message: 'ok', data: { accessToken: 'new', refreshToken: 'next' } })
  finish()
  await expect(navigating).resolves.toBe(false)
  expect(session.accessToken.value).toBe('new')
  fetch.mockRestore()
  store.reset()
})

it('rejects invalid locale parameters and preserves the requested UI language for valid routes', async () => {
  const { default: guard } = await import('../../app/middleware/locale.global')
  const router = useRouter()
  const from = router.currentRoute.value
  const valid = router.resolve('/en/sign-in')
  await guard(valid, from)
  expect(useLanguageStore().currentLanguage).toBe('en-US')
  await expect(guard({ ...valid, params: { language: 'unknown' } }, from)).rejects.toMatchObject({
    statusCode: 404
  })
  await expect(guard({ ...valid, params: {}, path: '/xx/sign-in' }, from)).rejects.toMatchObject({
    statusCode: 404
  })
  await guard(router.resolve('/'), from)
})
