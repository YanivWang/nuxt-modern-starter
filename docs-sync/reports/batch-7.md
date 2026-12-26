# Batch 7 · server + assets/styles

## 源文件（25）

- app/assets/styles/main.scss
- app/assets/styles/patterns/_home.scss
- app/assets/styles/patterns/_page.scss
- app/assets/styles/patterns/_product.scss
- app/assets/styles/patterns/index.scss
- app/assets/styles/tokens.ts
- app/assets/styles/tokens/_dark.scss
- app/assets/styles/tokens/_root.scss
- app/assets/styles/tokens/_variables.scss
- app/assets/styles/tokens/index.scss
- server/api/revalidate.post.ts
- server/api/telemetry/errors.post.ts
- server/middleware/canonical-path.ts
- server/middleware/request-id.ts
- server/plugins/error-capture.ts
- server/routes/healthz.get.ts
- server/routes/readyz.get.ts
- server/routes/robots.txt.ts
- server/routes/sitemap.xml.ts
- server/utils/client-ip.ts
- server/utils/logger.ts
- server/utils/rate-limit.ts
- server/utils/readiness.ts
- server/utils/revalidate.ts
- server/utils/seo.ts

## 文档声明（5）

- **dataflow-008** SWR 按需失效 POST /api/revalidate，Header x-revalidate-secret
- **seo-001** sitemap 含公开页，排除 sign-in/sign-up 与产品路由
- **overview-002** 中间件顺序：server canonical-path → locale.global → 命名 auth
- **env-002** 未配置 revalidateSecret 时 POST /api/revalidate 返回 503
- **docs-deploy-002** NUXT_REVALIDATE_SECRET 未配置时 revalidate 503

## 声明与源码定位

| claim           | 文档                                  | evidenceHint                                                                                                                         |
| --------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| dataflow-008    | `docs-site/architecture/data-flow.md` | nuxt.config.ts:3 (revalidateSecret)                                                                                                  |
| seo-001         | `docs-site/architecture/seo.md`       | config/site.ts:4 (PUBLIC_PAGE_PATHS); config/routes.ts:12 (isProductPath)                                                            |
| overview-002    | `docs-site/architecture/overview.md`  | app/middleware/locale.global.ts:16 (localizedProductPathToCanonical); app/middleware/locale.global.ts:4 (resolveLocaleRouteDecision) |
| env-002         | `docs-site/deployment/env.md`         | server/api/revalidate.post.ts:50 (revalidateSecret)                                                                                  |
| docs-deploy-002 | `docs/deployment.md`                  | server/api/revalidate.post.ts:50 (revalidateSecret)                                                                                  |

请运行 `pnpm docs:sync:check --batch 7` 校验当前工作区。
