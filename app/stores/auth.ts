/*
  【文件职责】
    鉴权 Pinia store：user / status 状态与 login / register / logout / refresh / fetchMe 业务 action。
    register 仅调 API 不自动登录；logout 清 session 但不跳转（UI 层 router.push）。

  【架构位置】
    登录产品区 — app/stores，被 useAuth composable、app/plugins/auth.client.ts 消费。

  【主要导出 / 路由】
    useAuthStore — user、status、isAuthenticated、login、register、logout、fetchMe、refresh、
    setTokens、reset、hasRole、hasPermission

  【依赖关系】
    - 依赖：app/api/auth.ts、app/utils/auth-session.ts、app/utils/attribution-params.ts、config/auth.ts
    - 被引用：useAuth、app/middleware/auth.ts、AccountPage、UserAccountMenu

  【渲染 / 数据】
    store state 只有 user 与 status，两者在 SSR 阶段恒为 null / 'idle'
    （鉴权 bootstrap 是 app/plugins/auth.client.ts，只跑在客户端）。
    令牌由 app/utils/auth-session.ts 持有，不进入 state —— setup store 返回的 ref 会被
    @pinia/nuxt 写进 nuxtApp.payload.pinia，也就是 SSR HTML，缓存路由会因此把令牌发给其他访客。

  【边界与注意】
    logout() 在远端响应前清理本地身份，离开受保护页由 useSignOut 负责。
    register 不写令牌、不 fetchMe。修改 action 需同步 tests/unit/auth-store.test.ts。
    新增 state 前先确认它对匿名访客可见也无害：state 会进入 SSR payload，见 tests/unit/ssr-cache-safety.test.ts。
*/
import {
  loginApi,
  logoutApi,
  normalizeAuthUser,
  refreshAccessTokenOnce,
  registerApi,
  fetchMeApi,
  type LoginPayload,
  type RegisterPayload,
  type TokenResponse
} from '~/api/auth'
import { useAuthSession } from '../utils/auth-session'
import { clearAttributionParams } from '../utils/attribution-params'
import { createApiError } from '../lib/http/error'
import type { AuthUser, Permission, Role } from '../../config/auth'

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated' | 'refreshing'

export const useAuthStore = defineStore('auth', () => {
  const session = useAuthSession()
  const user = ref<AuthUser | null>(null)
  const status = ref<AuthStatus>('idle')

  // 须令牌与 user 同时存在；仅有 cookie 无 user 时 middleware 会走 ensureSession。
  // session.accessToken 是响应式 ref：api 层 refresh 失败清除令牌后，这里立即翻转。
  const isAuthenticated = computed(() => Boolean(session.accessToken.value && user.value))
  const hasRole = (role: Role) => Boolean(user.value?.roles.includes(role))
  const hasPermission = (permission: Permission) =>
    Boolean(user.value?.permissions.includes(permission))

  const app = useNuxtApp()
  watch(
    session.generation,
    () => {
      user.value = null
      status.value = 'unauthenticated'
      app.runWithContext(() =>
        clearNuxtData(
          (key) =>
            key === 'auth-profile' ||
            key === 'workspace-projects' ||
            key.startsWith('workspace-project:') ||
            key.startsWith('editor-document:')
        )
      )
    },
    { flush: 'sync' }
  )

  const setTokens = (response: TokenResponse) => {
    session.clear('login')
    session.start(response.data)
  }
  const reset = () => session.clear()

  const fetchMe = async () => {
    const { signal } = session.generation.value
    session.assertCurrent(signal)
    if (!session.accessToken.value) {
      status.value = 'unauthenticated'
      throw createApiError({ statusCode: 401, message: 'Missing access token' })
    }
    const response = await fetchMeApi(session.accessToken.value)
    session.assertCurrent(signal)
    user.value = normalizeAuthUser(response.data.user)
    status.value = 'authenticated'
    return user.value
  }

  const refresh = async (failedAccessToken?: string | null) => {
    const { signal } = session.generation.value
    status.value = 'refreshing'
    try {
      const token = await refreshAccessTokenOnce(failedAccessToken)
      return Boolean(token && session.isCurrent(signal))
    } finally {
      if (session.isCurrent(signal)) status.value = user.value ? 'authenticated' : 'idle'
    }
  }

  const login = async (payload: LoginPayload) => {
    session.clear('login')
    const { signal } = session.generation.value
    status.value = 'loading'
    try {
      const response = await loginApi(payload)
      session.assertCurrent(signal)
      session.start(response.data)
      const profile = await fetchMe()
      session.assertCurrent(signal)
      return profile
    } catch (error) {
      session.assertCurrent(signal)
      reset()
      throw error
    }
  }

  const register = (payload: RegisterPayload) => registerApi(payload)

  const logout = async () => {
    session.assertCurrent(session.generation.value.signal)
    const access = session.accessToken.value
    const refreshToken = session.refreshToken.value
    session.clear('logout')
    try {
      clearAttributionParams()
    } catch {
      // 归因存储不可用不影响本地退出或服务端撤销。
    }
    if (access || refreshToken) await logoutApi(access, refreshToken)
  }

  return {
    user,
    status,
    isAuthenticated,
    hasRole,
    hasPermission,
    setTokens,
    reset,
    fetchMe,
    refresh,
    login,
    register,
    logout
  }
})
