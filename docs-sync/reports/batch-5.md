# Batch 5 · pages + feature-workspace

## 源文件（14）

- app/features/workspace/components/WorkspaceDashboard.vue
- app/features/workspace/index.ts
- app/pages/[[language]]/[...slug].vue
- app/pages/[[language]]/about.vue
- app/pages/[[language]]/help.vue
- app/pages/[[language]]/index.vue
- app/pages/[[language]]/news/[slug].vue
- app/pages/[[language]]/news/index.vue
- app/pages/[[language]]/news/page/[page].vue
- app/pages/[[language]]/pricing.vue
- app/pages/[[language]]/sign-in.vue
- app/pages/[[language]]/sign-up.vue
- app/pages/account.vue
- app/pages/workspace/index.vue

## 文档声明（2）

- **directory-002** feature 对外导出面为 index.ts，禁止跨 feature 深入 components
- **code-placement-002** feature 的 index.ts 是对外唯一出口且只放视图级入口：workspace 的 barrel 导出 WorkspaceDashboard 供路由壳挂载

## 声明与源码定位

| claim              | 文档                                  | evidenceHint                                             |
| ------------------ | ------------------------------------- | -------------------------------------------------------- |
| directory-002      | `docs-site/architecture/directory.md` | app/features/product-shell/config.ts:9 (productNavItems) |
| code-placement-002 | `docs/code-placement.md`              | app/features/workspace/index.ts:2 (WorkspaceDashboard)   |

请运行 `pnpm docs:sync:check --batch 5` 校验当前工作区。
