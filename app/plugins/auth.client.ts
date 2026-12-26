/*
  【文件职责】
    应用启动鉴权 bootstrap：有令牌时调用 ensureSession 恢复 session 与用户信息。
    无令牌时直接标记 unauthenticated，不发起 API 请求。

  【架构位置】
    共享层 — app/plugins，仅客户端（.client 后缀），在页面 hydration 前执行。

  【主要导出 / 路由】
    default export（defineNuxtPlugin）

  【依赖关系】
    - 依赖：useAuth composable、app/utils/auth-session.ts
    - 被引用：Nuxt 自动注册

  【渲染 / 数据】
    client-only —— 这是缓存安全的前提：公开路由存在 prerender 与 SWR 缓存，
    而 Nitro 的缓存键只按 path、不区分 cookie。若在 SSR 阶段恢复登录态，
    某个登录用户渲染出的 HTML（含其 user 信息）会被缓存并发给其他访客。
    产品区路由本身就是 ssr: false（见 config/routes.ts 的 csrRouteRules），
    服务端从不需要登录态，因此 client-only 不损失任何能力。

  【边界与注意】
    首次导航由 auth 中间件处理，运行中换号或会话失效时离开旧产品页。
    公开页启动遇到临时 API 故障时保留令牌，由受保护路由 middleware 再向上暴露错误。
    依赖登录态的 UI 必须包在 <ClientOnly> 内，否则 SSR 输出与 hydration 结果不一致。
*/
import { useAuthSession } from '../utils/auth-session'
import { isProductPath } from '../../config/routes'
import { replaceSafely } from '../utils/navigate-safely'

export default defineNuxtPlugin(async (app) => {
  const { authStore, ensureSession } = useAuth()
  const session = useAuthSession()
  const router = useRouter()
  const { localePath } = useLocalePath()

  const restore = async () => {
    const { signal } = session.generation.value
    if (!session.accessToken.value && !session.refreshToken.value) {
      authStore.status = 'unauthenticated'
      return
    }
    try {
      await ensureSession()
    } catch {
      // 网络故障允许受保护路由稍后重试，旧任务不得覆盖新登录状态。
      if (session.isCurrent(signal)) authStore.status = 'idle'
    }
  }

  // Nuxt 在 Cookie 变化时通知其他标签页。页面从后台或 bfcache 恢复时也核对持久标识。
  const synchronize = () => {
    if (session.syncExternal()) void app.runWithContext(restore)
  }
  const stopId = watch(session.sessionId, synchronize, { flush: 'post' })
  const stopGeneration = watch(session.generation, (current, previous) => {
    if (!session.isCurrent(current.signal) || app.isHydrating) return
    if (previous.signal.reason !== 'external' && previous.signal.reason !== 'expired') return
    if (isProductPath(router.currentRoute.value.path)) void replaceSafely(router, localePath('/'))
  })
  window.addEventListener('pageshow', synchronize)
  window.addEventListener('focus', synchronize)
  app.vueApp.onUnmount(() => {
    stopId()
    stopGeneration()
    window.removeEventListener('pageshow', synchronize)
    window.removeEventListener('focus', synchronize)
  })

  await restore()
})
