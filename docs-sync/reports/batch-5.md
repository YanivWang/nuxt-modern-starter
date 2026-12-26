# Batch 5 Report: pages + feature-workspace

Generated: 2026-12-26（深度审阅 + doc-claims 证据）

## 已读文件（14/14）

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

## 代码-文档对齐说明

- 「/docs/new 仅写首次保存创建」→ 补充 `WORKSPACE_NEW_PROJECT_ID`、`ensureDraftProject` 草稿流程
- 「2s 自动保存无常量名」→ `EDITOR_AUTOSAVE_DEBOUNCE_MS` = 2000 写入 routing/deployment/index
- 「测试规模 23/84」→ **32 文件 / 116 用例**（含 `doc-claims.test.ts`，与 `pnpm test` 一致）

## 文档变更

- docs-site/development/add-feature.md → workspace idle 预加载 editor
- docs-site/architecture/routing.md → WORKSPACE_NEW_PROJECT_ID、ensureDraftProject、EDITOR_AUTOSAVE_DEBOUNCE_MS
- docs-site/deployment/overview.md → 联调表补充草稿/自动保存符号
- docs-site/index.md → EDITOR_AUTOSAVE_DEBOUNCE_MS

## 注释变更

- pages/index.vue: WebPage + Organization JSON-LD
- pages/help.vue、about.vue、[...slug].vue 404
- pages/pricing.vue、news/*、sign-in/sign-up、docs/[id].vue
- editor/workspace composables 状态机
- WorkspaceDashboard.vue: idle 预加载 editor route

## doc-claims 证据（本批源码关联 2 条）

| claim              | 文档                                  | evidenceHint                                              |
| ------------------ | ------------------------------------- | --------------------------------------------------------- |
| directory-002      | `docs-site/architecture/directory.md` | app/features/product-shell/config.ts:10 (productNavItems) |
| code-placement-002 | `docs/code-placement.md`              | app/features/workspace/index.ts:2 (WorkspaceDashboard)    |

## 代码-文档不一致项

- 无（以代码为准；上表 claim 均已 enrich 行号校验）

## 完成标准

- [x] 已读文件数量 = 14
- [x] doc-claims 关联符号可在源码定位（见上表 evidenceHint）
- [x] `pnpm docs:sync:check --batch 5`
