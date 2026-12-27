# Batch 1 · config + nuxt.config

## 源文件（12）

- app/app.config.ts
- app/shims.d.ts
- app/types/user-profile.ts
- config/antd-locale.ts
- config/auth.ts
- config/cache.ts
- config/content/faq.ts
- config/observability.ts
- config/routes.ts
- config/site.ts
- config/theme.ts
- nuxt.config.ts

## 文档声明（42）

- **routing-001** 产品路径 /workspace 和 /account 保持语言中性
- **routing-002** 访问 /en/workspace 等产品 URL 时 middleware 301 重定向到无语言前缀 canonical 路径
- **routing-003** 工作台和账户仅在客户端渲染
- **routing-004** 默认预渲染首页，开启关于与帮助后加入对应地址
- **routing-005** 开启新闻后 SWR 3600s 路由为 /news/** 及非默认语言前缀变体
- **routing-006** 启用后 /pricing 走默认 SSR，不在 prerender 或 SWR 列表中
- **routing-007** PUBLIC_PAGE_PATHS 不含 /sign-in、/sign-up
- **routing-008** 默认语言 zh-CN 公开页无前缀，en-US 使用 /en 前缀
- **routing-009** 开关过滤路由文件和公开导航
- **routing-010** 内容语言限制同时作用于收录和页面链接
- **dataflow-007** NUXT_PUBLIC_API_BASE 已含 /api/v1 前缀
- **dataflow-008** SWR 按需失效 POST /api/revalidate，Header x-revalidate-secret
- **auth-001** AUTH_REDIRECTS.login = '/sign-in'
- **auth-002** ACCESS_TOKEN_MAX_AGE = 900，REFRESH_TOKEN_MAX_AGE = 2592000
- **auth-003** Cookie 键 nuxt-modern-starter-access-token / nuxt-modern-starter-refresh-token
- **auth-004** 鉴权 API 端点 /register、/login、/refresh、/logout、/me、/me/profile
- **arch-001** 站点集中维护项目标识和偏好键
- **arch-002** 公开内容模块按构建配置启用
- **arch-003** DEFAULT_LOCALE = zh-CN，SUPPORTED_LOCALES 15 种语言
- **deploy-001** 默认 Node server 端口 3000，API base http://localhost:2027/api/v1
- **config-001** productRoutePatterns CSR 列表
- **seo-001** sitemap 含公开页，排除 sign-in/sign-up 与产品路由
- **config-002** ph-PH Ant Design locale 回退 en_US
- **config-003** prerenderRoutes 默认中英文首页，开启全部页面时 6 条
- **config-004** runtimeConfig.public.apiBase 默认 http://localhost:2027/api/v1
- **i18n-001** 产品 URL 语言中性，localizedPath 对 isProductPath 不加前缀
- **i18n-002** SUPPORTED_LOCALES 共 15 种语言，DEFAULT_LOCALE = zh-CN
- **feature-002** 登录后默认落点在站点配置中声明
- **directory-001** 公开路径和产品路径从页面规则派生
- **index-001** 帮助页 FAQ 数据来自 config/content/faq.ts
- **guide-gs-002** 联调默认 NUXT_PUBLIC_API_BASE=http://localhost:2027/api/v1
- **guide-ov-002** 工作台与账户路由使用 CSR
- **addpage-001** 新公开页须在 config/routes.ts 的 pageRules 登记以派生 PUBLIC_PAGE_PATHS
- **env-001** auth cookie secure 当 appEnv === production 或 siteUrl 是 https
- **env-002** 未配置 revalidateSecret 时 POST /api/revalidate 返回 503
- **nuxt-001** 测试环境追加 @nuxt/test-utils/module
- **nuxt-002** SFC 自动注入 tokens/_variables.scss
- **styles-002** useTheme 调用 applyThemeCssVariables 同步 --app-*
- **antd-doc-001** antd extractStyle: true 用于 SSR
- **antd-doc-002** ph-PH 回退 en_US Ant Design locale
- **docs-conv-002** 产品路由 csrRouteRules 语言中性
- **docs-usage-002** getFaqItems 读取 config/content/faq.ts

## 声明与源码定位

| claim          | 文档                                     | evidenceHint                                                                                                                                                                          |
| -------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| routing-001    | `docs-site/architecture/routing.md`      | config/routes.ts:12 (isProductPath); config/routes.ts:10 (productRoutePatterns)                                                                                                       |
| routing-002    | `docs-site/architecture/routing.md`      | config/routes.ts:12 (localizedProductPathToCanonical); app/middleware/locale.global.ts:4 (resolveLocaleRouteDecision)                                                                 |
| routing-003    | `docs-site/architecture/routing.md`      | config/routes.ts:10 (productRoutePatterns); config/routes.ts:10 (csrRouteRules)                                                                                                       |
| routing-004    | `docs-site/architecture/routing.md`      | config/routes.ts:10 (prerenderRoutes); config/routes.ts:4 (publicLocalizedPaths)                                                                                                      |
| routing-005    | `docs-site/architecture/routing.md`      | config/routes.ts:10 (swrRouteRules)                                                                                                                                                   |
| routing-006    | `docs-site/architecture/routing.md`      | config/routes.ts:4 (PUBLIC_PAGE_PATHS); config/routes.ts:10 (prerenderRoutes); config/routes.ts:10 (swrRouteRules)                                                                    |
| routing-007    | `docs-site/architecture/routing.md`      | config/routes.ts:4 (PUBLIC_PAGE_PATHS)                                                                                                                                                |
| routing-008    | `docs-site/architecture/routing.md`      | config/site.ts:11 (DEFAULT_LOCALE); config/site.ts:12 (SITE_LOCALE_PREFIX_MAP); config/routes.ts:13 (localizedPath)                                                                   |
| routing-009    | `docs-site/architecture/routing.md`      | config/routes.ts:125 (enabledPageFile); config/routes.ts:111 (navigationFor)                                                                                                          |
| routing-010    | `docs-site/architecture/routing.md`      | config/routes.ts:116 (localesFor); config/routes.ts:4 (publicLocalizedPaths)                                                                                                          |
| dataflow-007   | `docs-site/architecture/data-flow.md`    | nuxt.config.ts:61 (apiBase)                                                                                                                                                           |
| dataflow-008   | `docs-site/architecture/data-flow.md`    | nuxt.config.ts:3 (revalidateSecret)                                                                                                                                                   |
| auth-001       | `docs-site/architecture/auth.md`         | config/auth.ts:10 (AUTH_REDIRECTS)                                                                                                                                                    |
| auth-002       | `docs-site/architecture/auth.md`         | config/auth.ts:10 (ACCESS_TOKEN_MAX_AGE); config/auth.ts:11 (REFRESH_TOKEN_MAX_AGE)                                                                                                   |
| auth-003       | `docs-site/architecture/auth.md`         | config/auth.ts:10 (AUTH_COOKIE_KEYS)                                                                                                                                                  |
| auth-004       | `docs-site/architecture/auth.md`         | config/auth.ts:4 (AUTH_API_ENDPOINTS)                                                                                                                                                 |
| arch-001       | `docs/architecture.md`                   | config/site.ts:13 (PROJECT_ID); config/site.ts:14 (preferenceKey)                                                                                                                     |
| arch-002       | `docs/architecture.md`                   | config/site.ts:4 (OPTIONAL_PAGES)                                                                                                                                                     |
| arch-003       | `docs/architecture.md`                   | config/site.ts:11 (DEFAULT_LOCALE); config/site.ts:11 (SUPPORTED_LOCALES)                                                                                                             |
| deploy-001     | `docs-site/deployment/overview.md`       | nuxt.config.ts:61 (apiBase); nuxt.config.ts:62 (siteUrl)                                                                                                                              |
| config-001     | `docs-site/reference/config.md`          | config/routes.ts:10 (productRoutePatterns); config/routes.ts:10 (csrRouteRules)                                                                                                       |
| seo-001        | `docs-site/architecture/seo.md`          | config/routes.ts:4 (PUBLIC_PAGE_PATHS); config/routes.ts:12 (isProductPath)                                                                                                           |
| config-002     | `docs-site/reference/config.md`          | config/antd-locale.ts:37 (loadAntdLocale); config/antd-locale.ts:18 (ANTD_LOCALE_LOADERS)                                                                                             |
| config-003     | `docs-site/reference/config.md`          | config/routes.ts:10 (prerenderRoutes)                                                                                                                                                 |
| config-004     | `docs-site/reference/config.md`          | nuxt.config.ts:61 (apiBase)                                                                                                                                                           |
| i18n-001       | `docs-site/architecture/i18n.md`         | config/routes.ts:13 (localizedPath); config/routes.ts:12 (isProductPath)                                                                                                              |
| i18n-002       | `docs-site/architecture/i18n.md`         | config/site.ts:11 (SUPPORTED_LOCALES); config/site.ts:11 (DEFAULT_LOCALE)                                                                                                             |
| feature-002    | `docs-site/development/add-feature.md`   | config/site.ts:14 (LOGIN_DESTINATION)                                                                                                                                                 |
| directory-001  | `docs-site/architecture/directory.md`    | config/routes.ts:4 (PUBLIC_PAGE_PATHS); config/routes.ts:12 (isProductPath)                                                                                                           |
| index-001      | `docs-site/index.md`                     | config/content/faq.ts:10 (faqItems); config/content/faq.ts:14 (getFaqItems)                                                                                                           |
| guide-gs-002   | `docs-site/guide/getting-started.md`     | nuxt.config.ts:61 (apiBase)                                                                                                                                                           |
| guide-ov-002   | `docs-site/guide/overview.md`            | config/routes.ts:10 (csrRouteRules); config/routes.ts:10 (productRoutePatterns)                                                                                                       |
| addpage-001    | `docs-site/development/add-page.md`      | config/routes.ts:4 (PUBLIC_PAGE_PATHS)                                                                                                                                                |
| env-001        | `docs-site/deployment/env.md`            | app/utils/auth-session.ts:12 (tokenCookieOptions); app/utils/auth-session.ts:12 (requiresSecureCookie); app/utils/auth-session.ts:16 (appEnv); app/utils/auth-session.ts:16 (siteUrl) |
| env-002        | `docs-site/deployment/env.md`            | server/api/revalidate.post.ts:50 (revalidateSecret)                                                                                                                                   |
| nuxt-001       | `docs-site/tech-stack/nuxt.md`           | nuxt.config.ts:24 (@nuxt/test-utils/module)                                                                                                                                           |
| nuxt-002       | `docs-site/tech-stack/nuxt.md`           | nuxt.config.ts:104 (additionalData)                                                                                                                                                   |
| styles-002     | `docs-site/tech-stack/styles.md`         | config/theme.ts:144 (applyThemeCssVariables)                                                                                                                                          |
| antd-doc-001   | `docs-site/tech-stack/ant-design-vue.md` | nuxt.config.ts:129 (extractStyle)                                                                                                                                                     |
| antd-doc-002   | `docs-site/tech-stack/ant-design-vue.md` | config/antd-locale.ts:9 (ph-PH)                                                                                                                                                       |
| docs-conv-002  | `docs/conventions.md`                    | config/routes.ts:10 (csrRouteRules)                                                                                                                                                   |
| docs-usage-002 | `docs/usage.md`                          | app/api/public.ts:10 (getFaqItems); app/api/public.ts:27 (faqItems)                                                                                                                   |

请运行 `pnpm docs:sync:check --batch 1` 校验当前工作区。
