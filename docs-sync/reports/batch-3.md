# Batch 3 · middleware + plugins + composables + utils

## 源文件（23）

- app/composables/useAuth.ts
- app/composables/useCoarsePointer.ts
- app/composables/useLanguageSwitch.ts
- app/composables/useLocalePath.ts
- app/composables/usePageSeo.ts
- app/composables/useTheme.ts
- app/composables/useUserAvatar.ts
- app/middleware/auth.ts
- app/middleware/locale.global.ts
- app/plugins/analytics.client.ts
- app/plugins/attribution.client.ts
- app/plugins/auth.client.ts
- app/plugins/error-reporter.client.ts
- app/plugins/i18n.ts
- app/utils/antdIcon.ts
- app/utils/attribution-params.ts
- app/utils/auth-session.ts
- app/utils/error-report.ts
- app/utils/formatDate.ts
- app/utils/language-preference.ts
- app/utils/load-script.ts
- app/utils/navigate-safely.ts
- app/utils/safe-redirect.ts

## 文档声明（12）

- **routing-002** 访问 /en/workspace 等产品 URL 时 middleware 301 重定向到无语言前缀 canonical 路径
- **auth-005** 未登录访问产品页 redirect 到 /sign-in?redirect=<fullPath>
- **auth-006** RBAC：roles 任一命中，permissions 须全部满足
- **seo-002** usePageSeo noindex 时不生成 alternate hreflang
- **overview-002** 中间件顺序：server canonical-path → locale.global → 命名 auth
- **addpage-002** 内部链接使用 localePath() 而非手写 /en
- **addseo-001** 产品页 usePageSeo({ noindex: true })
- **addseo-002** 新闻详情可传 article 触发 Article JSON-LD
- **conv-002** 登录 redirect 使用 resolveSafeRedirectPath
- **env-001** auth cookie secure 当 appEnv === production 或 siteUrl 是 https
- **pinia-002** ensureSession 恢复链在 useAuth composable
- **styles-002** useTheme 调用 applyThemeCssVariables 同步 --app-*

## 声明与源码定位

| claim        | 文档                                   | evidenceHint                                                                                                                                                                          |
| ------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| routing-002  | `docs-site/architecture/routing.md`    | config/routes.ts:12 (localizedProductPathToCanonical); app/middleware/locale.global.ts:4 (resolveLocaleRouteDecision)                                                                 |
| auth-005     | `docs-site/architecture/auth.md`       | app/middleware/auth.ts:11 (buildAuthLoginRedirect); app/middleware/auth.ts:4 (resolveAuthMiddlewareDecision)                                                                          |
| auth-006     | `docs-site/architecture/auth.md`       | app/middleware/auth.ts:11 (isAuthorized)                                                                                                                                              |
| seo-002      | `docs-site/architecture/seo.md`        | app/composables/usePageSeo.ts:4 (buildPageSeoLinks); app/composables/usePageSeo.ts:4 (noindex)                                                                                        |
| overview-002 | `docs-site/architecture/overview.md`   | app/middleware/locale.global.ts:16 (localizedProductPathToCanonical); app/middleware/locale.global.ts:4 (resolveLocaleRouteDecision)                                                  |
| addpage-002  | `docs-site/development/add-page.md`    | app/composables/useLocalePath.ts:3 (localePath); app/composables/useLocalePath.ts:13 (isProductPath)                                                                                  |
| addseo-001   | `docs-site/development/add-seo.md`     | app/composables/usePageSeo.ts:10 (usePageSeo)                                                                                                                                         |
| addseo-002   | `docs-site/development/add-seo.md`     | app/composables/usePageSeo.ts:10 (buildPageSeoScripts)                                                                                                                                |
| conv-002     | `docs-site/development/conventions.md` | app/utils/safe-redirect.ts:4 (resolveSafeRedirectPath)                                                                                                                                |
| env-001      | `docs-site/deployment/env.md`          | app/utils/auth-session.ts:12 (tokenCookieOptions); app/utils/auth-session.ts:12 (requiresSecureCookie); app/utils/auth-session.ts:16 (appEnv); app/utils/auth-session.ts:16 (siteUrl) |
| pinia-002    | `docs-site/tech-stack/pinia.md`        | app/composables/useAuth.ts:3 (ensureSession)                                                                                                                                          |
| styles-002   | `docs-site/tech-stack/styles.md`       | config/theme.ts:144 (applyThemeCssVariables)                                                                                                                                          |

请运行 `pnpm docs:sync:check --batch 3` 校验当前工作区。
