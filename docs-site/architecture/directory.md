# 目录结构

## 顶层一览

```
nuxt-modern-starter/
├── app/                 # Nuxt 4 应用源码（pages/composables/features/...）
├── config/              # 部署无关的静态配置
├── server/              # Nitro 服务端（SEO 路由、SWR 失效、301 中间件）
├── i18n/                # vue-i18n 语言包与 helper
├── scripts/             # 构建/维护脚本（generate-theme、i18n-manager 及其快照）
├── tests/               # Vitest 单元测试 + Nuxt smoke
├── docker/              # Dockerfile、Compose、Nginx 样例
├── docs/                # 仓库内精简 Markdown 约定
├── docs-site/           # 本文档站（VitePress）
├── docs-sync/           # 文档与代码一致性门禁（manifest / claims / 校验脚本）
├── archive/             # 一次性过程产物归档，不参与门禁
├── public/              # 静态资源（og-default.png 等）
├── nuxt.config.ts       # Nuxt 配置、routeRules、runtimeConfig
└── package.json
```

## `app/` — 应用主体

### 路由入口 `app/pages/`

| 路径                         | 对应 URL     | 说明                       |
| ---------------------------- | ------------ | -------------------------- |
| `[[language]]/index.vue`     | `/`、`/en`   | 首页                       |
| `[[language]]/pricing.vue`   | `/pricing`   | 定价（SSR）                |
| `[[language]]/about.vue`     | `/about`     | 关于（prerender）          |
| `[[language]]/help.vue`      | `/help`      | 帮助 + FAQ                 |
| `[[language]]/news/`         | `/news/**`   | 新闻列表 / 归档分页 / 详情 |
| `[[language]]/sign-in.vue`   | `/sign-in`   | 登录（noindex）            |
| `[[language]]/sign-up.vue`   | `/sign-up`   | 注册（noindex）            |
| `[[language]]/[...slug].vue` | 未匹配       | 404                        |
| `workspace/index.vue`        | `/workspace` | 工作台                     |
| `account.vue`                | `/account`   | 账户设置                   |

各页面完整渲染方式见 [路由与渲染 — 各页面渲染方式](/architecture/routing#各页面渲染方式) 与 [各页面亮点](/architecture/routing#各页面亮点)。

::: tip 规则

- **公开页** → `app/pages/[[language]]/`
- **产品页** → `app/pages/workspace`、`account.vue`（不要放在 `[[language]]` 下）
  :::

### 功能模块 `app/features/`

每个 feature 是一个 **垂直切片**，推荐结构：

```
app/features/my-feature/
├── components/       # 仅本 feature 使用的 UI
├── composables/      # 可选
├── stores/           # 可选
├── api.ts            # 可选，feature 内部请求门面
├── types/            # 可选
├── constants/        # 可选
├── utils/            # 可选
└── index.ts          # 唯一对外导出面
```

**现有 feature：**

| 目录                                                          | 写什么代码                      |
| ------------------------------------------------------------- | ------------------------------- |
| `product-shell/`                                              | 产品区侧边栏、导航 config       |
| `account-shell/`                                              | 账户区壳层、导航 config         |
| `workspace/`                                                  | 欢迎视图和业务插槽              |
| `account/`                                                    | 账户设置与昵称编辑 UI           |
| `auth/`                                                       | 登录与注册视图、登录回跳 helper |
| `home/`、`about/`、`help/`、`news/`、`pricing/`、`not-found/` | 公开营销/内容页与 404 视图      |

::: warning 跨 feature 引用
页面只能 `import from '~/features/xxx'`，不要深入 `~/features/xxx/components/...`。feature 之间不要互相 import；共享 API / 类型上移到 `app/api/*` 或 `app/types/*`。
:::

### 共享层（框架级）

| 目录                     | 放什么                                                                                                                                              | 不放什么                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `app/assets/styles/`     | `main.scss` 全局入口；`tokens/` 设计 token；`patterns/` 公开页模式；`tokens.ts` 运行时 API                                                          | feature 私有样式        |
| `app/components/base/`   | AppContainer、PageContainer、BaseButton、BaseLogo、BasePicture 等通用组件                                                                           | 业务页面块              |
| `app/components/layout/` | AppHeader、AppHeaderSignedOutActions、AppFooter、AppShellHeader、WorkspacePanel、LanguageSwitcher、LanguageOptionList、ThemeSwitch、UserAccountMenu | feature 专属 UI         |
| `app/composables/`       | useAuth、usePageSeo、useLocalePath、useTheme、useLanguageSwitch、useUserAvatar、useCoarsePointer                                                    | feature 专属 composable |
| `app/stores/`            | auth、language、theme                                                                                                                               | feature 专属 store      |
| `app/utils/`             | auth-session、safe-redirect、attribution-params、error-report、formatDate、language-preference、navigate-safely、antdIcon、load-script              | 业务逻辑                |
| `app/layouts/`           | default、product、account、empty                                                                                                                    | —                       |
| `app/middleware/`        | locale.global、auth                                                                                                                                 | —                       |
| `app/plugins/`           | i18n、auth.client（仅客户端）、attribution.client、error-reporter.client、analytics.client                                                          | —                       |

### API 与 HTTP

```
app/
├── api/
│   ├── clients.ts             # createPublicApiClient / createAuthApiClient
│   ├── public.ts              # 公开内容适配器
│   ├── auth.ts                # 鉴权适配器 + createProductApiClient
└── lib/http/
    ├── client.ts       # createApiClient（$fetch 封装）
    ├── error.ts        # assertApiSuccess、getApiErrorMessage
    ├── headers.ts      # Bearer header、日志脱敏
    └── types.ts        # ApiResponse 等类型
```

## `config/` — 静态配置

| 文件                 | 内容                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| `site.ts`            | 站点名、项目标识、语言列表、`ACTIVE_LOCALES`、`OPTIONAL_PAGES`、默认 SEO    |
| `routes.ts`          | `pageRules`、派生 `PUBLIC_PAGE_PATHS` 与 `NAV_ITEMS`、渲染规则与路径 helper |
| `auth.ts`            | 鉴权端点、cookie 键、token 过期时间、注册长度校验常量                       |
| `antd-locale.ts`     | Ant Design Vue locale 动态加载；`ph-PH` 回退 `en_US`                        |
| `theme.ts`           | Ant Design token 映射；与 `app/assets/styles/tokens/` 色板对齐              |
| `theme-palette.json` | 色值唯一编辑源；`pnpm generate:theme` 生成 SCSS                             |
| `cache.ts`           | SWR 页面缓存驱动（`NUXT_CACHE_DRIVER`，构建期求值）                         |
| `observability.ts`   | 日志级别、敏感字段脱敏清单、代理深度、客户端错误上报预算                    |
| `content/faq.ts`     | 帮助页 FAQ 本地数据                                                         |

## `server/` — 服务端

| 文件                           | 作用                                                       |
| ------------------------------ | ---------------------------------------------------------- |
| `api/revalidate.post.ts`       | `POST /api/revalidate`，按 paths/slug 清除 SWR 与分页缓存  |
| `api/telemetry/errors.post.ts` | `POST /api/telemetry/errors`，客户端错误上报接收与限流     |
| `routes/healthz.get.ts`        | `GET /healthz`，进程存活探针                               |
| `routes/readyz.get.ts`         | `GET /readyz`，运行期配置就绪探针                          |
| `routes/sitemap.xml.ts`        | 动态 sitemap                                               |
| `routes/robots.txt.ts`         | robots 规则                                                |
| `middleware/canonical-path.ts` | 尾斜杠 / `/zh` 前缀 / `/en/workspace` / `/news/page/1` 301 |
| `middleware/request-id.ts`     | 沿用或生成 `x-request-id` 并回写响应头                     |
| `plugins/error-capture.ts`     | 捕获 Nitro 未处理异常写入结构化日志                        |
| `utils/client-ip.ts`           | 按 `NUXT_TRUSTED_PROXY_DEPTH` 解析限流客户端 IP            |
| `utils/logger.ts`              | 单行 JSON 结构化日志与递归脱敏                             |
| `utils/rate-limit.ts`          | 单实例内存滑动窗口限流器                                   |
| `utils/readiness.ts`           | 生产环境公开地址与运行期配置校验逻辑                       |
| `utils/seo.ts`                 | sitemap/robots 生成与新闻索引缓存                          |
| `utils/revalidate.ts`          | Nitro SWR cache key 与 `purgeRouteCaches`                  |

## `i18n/` — 国际化

| 文件                      | 作用                                         |
| ------------------------- | -------------------------------------------- |
| `index.ts`                | 语言模块加载、URL 切换 helper                |
| `<locale>/index.ts`       | 聚合该 locale 的 `modules/*.json` 文案       |
| `<locale>/modules/*.json` | 按 global / marketing / product 分域维护文案 |

## `tests/` — 测试

```
tests/
├── unit/           # 纯逻辑、middleware、API 适配器、契约与静态扫描
├── component/      # Nuxt 运行时组件与页面挂载测试
├── nuxt/           # Nuxt 环境 smoke
└── e2e/            # Playwright 真实浏览器端到端与 stub-api
```

## 新人「代码写哪」速查

| 我要做…                 | 写在这里                                                           |
| ----------------------- | ------------------------------------------------------------------ |
| 新的营销/SEO 页         | `app/pages/[[language]]/` + 在 `config/routes.ts` 登记 `pageRules` |
| 新的登录后功能页        | `app/pages/workspace/` 或新 top-level + `app/features/`            |
| 复杂业务 UI             | `app/features/<name>/components/`                                  |
| 跨页面复用的小组件      | `app/components/base/` 或 `layout/`                                |
| 公开内容 API            | `app/api/public.ts`                                                |
| 鉴权相关 API            | `app/api/auth.ts`                                                  |
| 某 feature 内部请求门面 | `app/api/` 写实现 + `app/features/<name>/api.ts` 门面              |
| 共享 composable         | `app/composables/`                                                 |
| 全局状态                | `app/stores/` 或 `app/features/<name>/stores/`                     |
| 站点级常量              | `config/`                                                          |
| SEO 服务端逻辑          | `server/`                                                          |
| 文案                    | `i18n/<locale>/modules/*.json`                                     |

## 下一步

- [路由与渲染](/architecture/routing)
- [添加功能模块](/development/add-feature)
