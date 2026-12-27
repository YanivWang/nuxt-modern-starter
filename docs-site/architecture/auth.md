# 鉴权设计

## 模式

内置 **Bearer Token** 前端会话模块，配合 JS 可读 Cookie 存储 access/refresh token，适合基座阶段、演示 API、同域轻量后端与 CSR 产品区快速接入。

当前默认值偏向更严格的前端安全基线：

- token cookie 使用 `sameSite: 'strict'`
- 生产环境或 HTTPS 站点下 cookie `secure: true`（`NUXT_PUBLIC_APP_ENV=production` 或 `NUXT_PUBLIC_SITE_URL` 以 `https://` 开头，见 `requiresSecureCookie`）
- 登录 redirect 只允许站内路径，避免开放重定向

更高安全等级的生产系统建议改成后端托管会话：refresh token 由后端写入 `httpOnly + secure + sameSite` Cookie，前端只在内存中持有短期 access token，或通过 BFF 由同源服务代理所有敏感 API。这个基座不内置后端，因此不会伪装提供 `httpOnly` 能力。

## 核心文件

| 文件                         | 职责                                         |
| ---------------------------- | -------------------------------------------- |
| `config/auth.ts`             | 端点路径、cookie 键、过期时间、AuthUser 类型 |
| `app/utils/auth-session.ts`  | 令牌唯一所有者：`useAuthSession()` 读/写/清  |
| `app/api/auth.ts`            | login/register/refresh/logout/me/profile API |
| `app/stores/auth.ts`         | Pinia：user、status、业务 action（无令牌）   |
| `app/composables/useAuth.ts` | `ensureSession()`、`can()`、`hasRole()`      |
| `app/middleware/auth.ts`     | 保护路由、RBAC、登录重定向                   |
| `app/plugins/auth.client.ts` | 启动时 session 恢复（**仅客户端**）          |
| `app/utils/safe-redirect.ts` | 登录 redirect 防开放重定向                   |

## 前端路由 vs 后端端点

| 用途     | 前端页面路径 | 后端 API 路径           |
| -------- | ------------ | ----------------------- |
| 登录     | `/sign-in`   | `POST /login`           |
| 注册     | `/sign-up`   | `POST /register`        |
| 退出     | —            | `POST /logout`          |
| 当前用户 | —            | `GET /me`               |
| 资料     | `/account`   | `GET/PATCH /me/profile` |

`AUTH_REDIRECTS.login = '/sign-in'`

## Token 生命周期

```mermaid
sequenceDiagram
    participant U as 用户
    participant S as authStore
    participant API as 后端

    U->>S: login(username, password)
    S->>API: POST /login
    API-->>S: accessToken + refreshToken
    S->>S: 写入 cookie
    S->>API: GET /me
    API-->>S: user

    Note over S,API: 产品 API 401 时
    S->>API: POST /refresh
    API-->>S: 新 token
    S->>API: 重试原请求
```

- access token 默认 15 分钟（`ACCESS_TOKEN_MAX_AGE = 900`）
- refresh token 默认 30 天（`REFRESH_TOKEN_MAX_AGE = 2_592_000`）
- token cookie 默认 `sameSite: 'strict'`
- 生产或 HTTPS 站点下 token cookie `secure: true`（`requiresSecureCookie`：`appEnv === 'production' || siteUrl.startsWith('https://')`）

## 保护路由

```vue
<script setup lang="ts">
definePageMeta({
  layout: 'product',
  middleware: 'auth'
})
</script>
```

可选 RBAC（当前恒不命中，见下方说明）：

```vue
<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  auth: {
    roles: ['admin'],
    permissions: ['workspace:write']
  }
})
</script>
```

::: warning 后端刻意不下发 roles
后端有账号角色（`Users.role`，取值 `user` / `admin`），但 `GET /api/v1/me` **不返回**它，
理由写在后端的 `user.contract.ts` 里：把角色下发给浏览器只会诱导前端拿它做权限判断，
而客户端判断从来不是授权——授权在服务端按每次请求查库完成（内容写接口就是这么挂的）。

因此 `normalizeAuthUser()` 把 `roles` / `permissions` 兜底成空数组，
上面这段 `auth.meta` 对任何用户都不会通过，页面会 403。这不是「等后端补字段」的临时状态，
而是既定分工。前端确实需要按角色显示/隐藏 UI 时，应当拿一个**为此设计的**能力标识
（专门的接口或 capability 字段），并且始终只当作展示层开关——真正的拦截在服务端。
:::

## 登录重定向

未登录访问 `/workspace` → 本地化 `/sign-in?redirect=/workspace`（`auth` 中间件通过 `localizedPath(AUTH_REDIRECTS.login, currentLanguage)` 生成登录路径）

sign-in 页使用 `resolveSafeRedirectPath()` 校验 redirect，拒绝 `//evil.com` 等外部 URL。

## 注册与归因

- `registerApi()` 仅发送注册契约字段，归因数据独立保存在本地
- 注册 **不会** 自动登录，成功后跳转 sign-in 并可选 `?username=` 预填

## 登出

1. 先清空本地会话状态并替换会话取消信号（阻断旧请求写回），再尝试清理归因（存储异常不阻断退出），最后用原凭据发送 `POST /logout`。
2. `AccountPage` 和 `UserAccountMenu` 通过 `useSignOut()` 立即回到本地化首页。远端失败会提示只确认了本地退出。再次登录后不显示旧回调的提示。

## Session 恢复

`app/plugins/auth.client.ts` 仅在客户端有凭据时恢复会话。登录批次以不含令牌的随机 Cookie 区分，续期不切换批次。每次换号、重新登录、退出和失效都替换应用内取消信号。跨标签页换号会让旧产品页回到首页。

`ensureSession()` 与产品 401 共享当前会话的刷新任务。浏览器支持 Web Locks 时在锁内重读 Cookie，已轮换就复用结果。等待或请求超时后都不额外发送一次刷新。无锁环境只保证同一应用内合并。原请求最多重试一次，网络或服务临时故障保留可恢复凭据。

跨多次异步操作的视图通过 `useSessionTask()` 绑定当前会话和组件作用域。用户切换后，旧请求不得覆盖新账户的资料。已经送到服务端的写入无法由前端撤回。

## 为什么会话状态不进 SSR

两条硬性约束，改动鉴权代码时必须一起满足：

1. **令牌不进 Pinia state。** `@pinia/nuxt` 在 `app:rendered` 时执行
   `payload.pinia = toRaw($pinia).state.value`，setup store 返回的任何 ref 都会被写进 SSR HTML。
   因此令牌留在 `app/utils/auth-session.ts` 的 cookie ref 里，store 只通过 `isAuthenticated`
   这类 getter 间接依赖它们。
2. **登录态不影响 SSR 输出。** 公开页有 prerender 与 SWR 缓存，而 Nitro 的缓存键只按 path、
   不区分 cookie；任何随登录态变化的 SSR 输出都会被缓存并发给其他访客。所以鉴权 bootstrap
   是 `.client` 插件，`AppHeader` 的登录态分支包在 `<ClientOnly>` 内。产品区路由本身是
   `ssr: false`，服务端从不需要登录态。

两条约束都由 `tests/unit/ssr-cache-safety.test.ts` 守住。

## 下一步

- [添加 API 请求](/development/add-api)
- [国际化](/architecture/i18n)
