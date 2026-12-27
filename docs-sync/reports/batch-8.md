# Batch 8 · docker + 构建脚本 + 测试配置 + doc-review

## 源文件（12）

- docker/docker-compose.base.yaml
- docker/docker-compose.dev.yaml
- docker/docker-compose.yaml
- docker/nginx/gateway.docker.conf
- playwright.config.ts
- scripts/check-private-registry.mjs
- scripts/generate-theme-scss.mjs
- scripts/i18n-manager-lib.mjs
- scripts/i18n-manager.mjs
- scripts/run-e2e.mjs
- scripts/sync-api-contract.mjs
- vitest.config.ts

## 文档声明（5）

- **guide-ov-001** Vitest 50 个测试文件、354 个用例
- **test-001** Vitest 默认 happy-dom、按文件 opt-in nuxt，扫描 tests/**/*.test.ts
- **nginx-001** Nginx 样例 gateway.docker.conf 代理 /_nuxt/ 长缓存
- **nginx-002** gateway 反向代理至 Nuxt node-server 3000
- **styles-001** 色值唯一源 config/theme-palette.json，pnpm generate:theme 生成 SCSS

## 声明与源码定位

| claim        | 文档                               | evidenceHint                                                                |
| ------------ | ---------------------------------- | --------------------------------------------------------------------------- |
| guide-ov-001 | `docs-site/guide/overview.md`      | vitest.config.ts:4 (include)                                                |
| test-001     | `docs-site/development/testing.md` | vitest.config.ts:10 (defineVitestConfig); vitest.config.ts:18 (environment) |
| nginx-001    | `docs-site/deployment/nginx.md`    | docker/nginx/gateway.docker.conf:2 (/_nuxt/)                                |
| nginx-002    | `docs-site/deployment/nginx.md`    | docker/nginx/gateway.docker.conf:8 (proxy_pass)                             |
| styles-001   | `docs-site/tech-stack/styles.md`   | package.json:39 (generate:theme)                                            |

请运行 `pnpm docs:sync:check --batch 8` 校验当前工作区。
