# Batch 6 · account, auth, shell and other features

## 源文件（28）

- app/features/about/components/AboutView.vue
- app/features/about/index.ts
- app/features/account-shell/components/AccountShell.vue
- app/features/account-shell/config.ts
- app/features/account-shell/index.ts
- app/features/account/components/AccountPage.vue
- app/features/account/index.ts
- app/features/auth/components/SignInView.vue
- app/features/auth/components/SignUpView.vue
- app/features/auth/composables/useLoginRedirect.ts
- app/features/auth/index.ts
- app/features/help/components/HelpView.vue
- app/features/help/index.ts
- app/features/home/components/GuestActions.vue
- app/features/home/components/HomeView.vue
- app/features/home/index.ts
- app/features/news/components/NewsArchiveView.vue
- app/features/news/components/NewsArticleList.vue
- app/features/news/components/NewsDetailView.vue
- app/features/news/components/NewsView.vue
- app/features/news/index.ts
- app/features/not-found/components/NotFoundView.vue
- app/features/not-found/index.ts
- app/features/pricing/components/PricingView.vue
- app/features/pricing/index.ts
- app/features/product-shell/components/ProductShell.vue
- app/features/product-shell/config.ts
- app/features/product-shell/index.ts

## 文档声明（1）

- **directory-002** feature 对外导出面为 index.ts，禁止跨 feature 深入 components

## 声明与源码定位

| claim         | 文档                                  | evidenceHint                                             |
| ------------- | ------------------------------------- | -------------------------------------------------------- |
| directory-002 | `docs-site/architecture/directory.md` | app/features/product-shell/config.ts:9 (productNavItems) |

请运行 `pnpm docs:sync:check --batch 6` 校验当前工作区。
