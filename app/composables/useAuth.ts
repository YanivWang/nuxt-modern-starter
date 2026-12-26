/*
  【文件职责】
    鉴权 composable：暴露 authStore action 与 ensureSession 会话恢复、RBAC helper。
    ensureSession 按 accessToken → fetchMe → 仅 401 时 refresh → fetchMe 恢复登录态。

  【架构位置】
    共享层 — app/composables，被 app/middleware/auth.ts、页面与 feature 组件消费。

  【主要导出 / 路由】
    useAuth — authStore、user、status、isAuthenticated、ensureSession、login、register、
    logout、can、hasRole，useSessionTask 绑定组件任务，useSignOut 协调退出

  【依赖关系】
    - 依赖：app/stores/auth.ts、app/utils/auth-session.ts、config/auth.ts（Role、Permission 类型）
    - 被引用：app/middleware/auth.ts、app/plugins/auth.client.ts、sign-in / account 页面

  【渲染 / 数据】
    ensureSession 仅把明确 401 视为失效会话；临时网络/服务端错误向上抛出且保留 token。

  【边界与注意】
    can / hasRole 直接委托 store；logout 不跳转，与 auth store 一致。
*/
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { pushSafely } from '../utils/navigate-safely'
import type { Permission, Role } from '../../config/auth'
import { isUnauthorizedError } from '../lib/http/error'
import { useAuthSession } from '../utils/auth-session'

export const useAuth = () => {
  const authStore = useAuthStore()
  // 令牌读自会话模块，不读 store —— store 不再持有令牌
  const session = useAuthSession()

  /**
   * 恢复登录态：供 app/middleware/auth.ts 与页面初始化调用。
   * isAuthenticated 要求 accessToken 与 user 同时存在，仅有 cookie 无 user 时会走下方恢复链。
   */
  const ensureSession = async () => {
    const { signal } = session.generation.value
    const token = session.accessToken.value
    if (!session.isCurrent(signal)) return false
    if (authStore.isAuthenticated) return true
    if (token) {
      try {
        await authStore.fetchMe()
        return session.isCurrent(signal)
      } catch (error) {
        if (!session.isCurrent(signal)) return false
        if (!isUnauthorizedError(error)) throw error
      }
    }
    if (!session.refreshToken.value) {
      if (token) authStore.reset()
      return false
    }
    try {
      if (!(await authStore.refresh(token)) || !session.isCurrent(signal)) return false
      await authStore.fetchMe()
      return session.isCurrent(signal)
    } catch (error) {
      if (!session.isCurrent(signal)) return false
      if (!isUnauthorizedError(error)) throw error
      authStore.reset()
      return false
    }
  }

  // RBAC 直接委托 auth store，角色/权限数据来自 fetchMe 响应
  const can = (permission: Permission) => authStore.hasPermission(permission)
  const hasRole = (role: Role) => authStore.hasRole(role)

  return {
    authStore,
    user: computed(() => authStore.user),
    status: computed(() => authStore.status),
    isAuthenticated: computed(() => authStore.isAuthenticated),
    login: authStore.login,
    register: authStore.register,
    // UI 组件用 useSignOut 统一处理导航和提示。
    logout: authStore.logout,
    ensureSession,
    can,
    hasRole
  }
}

/** 在 setup 时固定所有者，跨多个 await 的操作不能在下一步重新绑定到新用户。 */
export const useSessionTask = () => {
  const session = useAuthSession()
  const { signal } = session.generation.value
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })
  const current = () => !disposed && session.isCurrent(signal)
  const check = () => {
    if (!current()) throw new DOMException('Task owner changed', 'AbortError')
  }
  const guard =
    <Args extends unknown[], Result>(run: (...args: Args) => Promise<Result>) =>
    async (...args: Args) => {
      check()
      const result = await run(...args)
      check()
      return result
    }
  return { signal, current, check, guard }
}

/** 账户页和菜单共用。本地身份同步失效，远端请求不阻塞离开受保护页面。 */
export const useSignOut = () => {
  const owner = useSessionTask()
  const store = useAuthStore()
  const session = useAuthSession()
  const router = useRouter()
  const { localePath } = useLocalePath()
  const { t } = useI18n()
  return async () => {
    if (!owner.current()) return
    const remote = store.logout().then(
      () => true,
      () => false
    )
    const { signal } = session.generation.value
    await pushSafely(router, localePath('/'))
    const confirmed = await remote
    if (!session.isCurrent(signal)) return
    if (confirmed) message.success(t('auth.logout.success'))
    else message.warning(t('auth.logout.localOnly'))
  }
}
