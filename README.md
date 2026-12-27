# Nuxt Modern Starter

Nuxt Modern Starter is a Nuxt 4 foundation for multilingual SaaS applications. Its default journey covers registration, sign-in, a welcome workspace, profile editing and sign-out.

See [initialization and module options](docs/usage.md) before cloning. No private packages are required by the default lockfile. Keep the entire upstream API snapshot when adding downstream endpoints. Use HTTP locally and set the real HTTPS origins before building for production.

## Quick Start

```bash
corepack enable
pnpm install
pnpm dev
```

Start the matching API for interactive development. The base uses seven endpoints for registration, login, refresh, logout, user identity and profile reads and writes. See [the setup guide](docs/usage.md) before cloning.

The quick-start target is `pnpm install && pnpm dev`: a new project should be able to run locally within 30 minutes after cloning, excluding full quality gates and Docker/Nginx validation.

## Verified Versions

| Tool                 | Version |
| -------------------- | ------- |
| Node                 | 22.22.3 |
| pnpm                 | 11.25.0 |
| Nuxt                 | 4.7.1   |
| vue-i18n             | 11.4.29 |
| @pinia/nuxt          | 0.11.3  |
| ant-design-vue       | 4.2.6   |
| @ant-design-vue/nuxt | 1.4.6   |
| Vitest               | 4.1.12  |

When upgrading dependencies, update this section and run at least:

```bash
pnpm lint
pnpm stylelint
pnpm typecheck
pnpm test
pnpm build
```

## Core Features

- Nuxt 4, TypeScript, pnpm, Pinia, Ant Design Vue, SCSS, and `vue-i18n`.
- 15 built-in locales: the default language (`zh-CN`) has no URL prefix, other locales use their own prefix (`/en`, `/kr`, `/zh-hk`, …) from `SITE_LOCALE_PREFIX_MAP`.
- Shared `useLocalePath`, `usePageSeo`, `useTheme`, and scenario-specific API clients.
- Prerendered landing pages, client-rendered account and workspace, optional news with SWR.
- On-demand SWR invalidation: `POST /api/revalidate` with `NUXT_REVALIDATE_SECRET` (webhook from the API after news changes).
- Language-neutral product URLs. A localized workspace link redirects to the canonical path.
- Feature-level views, shared layout and an empty private dependency allowlist.
- Opt-in Bearer Token auth module with sign-in, sign-up, logout, user menu, safe redirect handling, and protected-route examples.
- Cache-safe sessions: tokens live in `app/utils/auth-session.ts` and never enter Pinia state (which is serialized into the SSR payload), auth bootstrap is client-only, and session-dependent UI stays inside `<ClientOnly>`. Prerendered and SWR-cached HTML is therefore identical for every visitor, and `tests/unit/ssr-cache-safety.test.ts` enforces both invariants.
- Welcome workspace with account access and a slot for downstream content.
- Product account at `/account`: dedicated account layout, profile payload, and logout (via user menu).
- Authenticated business responses use the shared `{ code, message, data }` envelope with automatic `code === 200` validation in the HTTP client.
- The backend OpenAPI contract is vendored at `contracts/openapi.yaml` and checked by `tests/unit/api-contract.test.ts` at two levels. Paths: every environment layer must point at the versioned API prefix, every consumed endpoint must exist in the contract, and the E2E stub must serve the same prefix. Fields: every consumed response must describe a real payload shape, the top-level `data` keys must match the declared set exactly (so a new required backend field cannot be silently dropped), and every field of the frontend domain types must exist in the contract with a matching JSON type. The E2E stub is held to the same contract: `tests/unit/stub-api-contract.test.ts` boots it on an ephemeral port and validates every response against the spec with ajv, so E2E can never pass against a response shape the real backend would not produce. `contracts/SOURCE.json` records the upstream commit and a checksum, and `pnpm contract:check` verifies the checksum even when the backend repo is absent. Error responses are covered too: every consumed endpoint's declared non-2xx statuses must match a registered set exactly, and every authenticated endpoint must declare 401 so the client's refresh-and-retry path has contract backing. Run `pnpm contract:sync` after the backend changes its contract; never edit the vendored copy by hand.
- Home, sign-in, sign-up and error pages are included. About, help, news and pricing are opt-in at build time.
- Canonical, hreflang, OG metadata, Twitter Card metadata, noindex handling, Article JSON-LD, and home-page WebPage / Organization JSON-LD opt-ins.
- Client-only channel attribution persistence (opt-in via `ATTRIBUTION_CONSUMER`, never merged into register payloads) and deferred analytics plugin slot.
- `BasePicture` provides a reusable responsive `<picture>` component with optional WebP source and `fetchpriority` support for marketing pages.
- Docker image, Compose samples, and Nginx reverse-proxy sample for Nitro node-server.

## Documentation

Full architecture handbook (VitePress, recommended for newcomers):

```bash
pnpm docs:dev      # http://localhost:5173
pnpm docs:build
pnpm docs:preview
pnpm docs:sync:check   # 校验 manifest / 头注释 / doc-claims 与源码一致
pnpm docs:sync:manifest # 新增或删除源文件后重新生成 manifest / batches / COVERAGE
```

Source lives in `docs-site/`. Pushing changes under `docs-site/` to `main` triggers `.github/workflows/deploy-docs.yml` and publishes to GitHub Pages (`Settings → Pages → Source: GitHub Actions`).

Repository reference docs (linked from README / help page):

- `docs/architecture.md`: directory responsibilities, rendering strategy, and runtime flow.
- `docs/code-placement.md`: Chinese placement criteria, directory map, and dependency boundaries shared with downstream repositories.
- `docs/usage.md` covers setup, requests, SEO, languages, themes and authentication.
- `docs/conventions.md`: config boundaries, design tokens (`tokens/` + `patterns/`), request, test, safety, and accessibility conventions.
- `docs/deployment.md`: local, Docker, Nginx deployment, and full-stack API pairing validation.

## Scripts

```bash
pnpm dev
pnpm dev:test
pnpm dev:prod
pnpm build
pnpm build:dev
pnpm build:test
pnpm build:prod
pnpm build:e2e
pnpm preview
pnpm lint
pnpm check:registry
pnpm format
pnpm format:check
pnpm stylelint
pnpm typecheck
pnpm commitlint
pnpm depcruise
pnpm test
pnpm test:unit
pnpm test:component
pnpm test:coverage
pnpm test:watch
pnpm test:e2e
pnpm test:e2e:only
pnpm i18n:check
pnpm i18n:diff
pnpm i18n:scan
pnpm i18n:unused
pnpm generate:theme
pnpm quality
pnpm docs:dev
pnpm docs:build
pnpm docs:preview
pnpm docs:sync:check
pnpm docs:sync:manifest
pnpm docs:sync:extract
pnpm docs:sync:enrich
pnpm docs:sync:reports
pnpm contract:sync
pnpm contract:check
pnpm docker:build
pnpm docker:run
pnpm docker:up
pnpm docker:up:dev
pnpm docker:down
pnpm docker:down:dev
```

## Environment Layers

Environment files follow the Nuxt `--dotenv` convention:

- `.env.dev`: default local development layer, used by `pnpm dev` and `pnpm build:dev`.
- `.env.test`: test/staging layer, used by `pnpm dev:test` and `pnpm build:test`.
- `.env.prod`: production layer, used by `pnpm build`, `pnpm build:prod`, and `pnpm dev:prod`.
- `.env.e2e`: Playwright end-to-end test layer, used by `pnpm build:e2e` and `pnpm test:e2e`.

The four environment files are intentionally tracked as starter baselines. Keep them as non-secret defaults, and inject final `NUXT_*` values from the platform, container, or process manager when deploying real environments.

Key public and runtime variables:

```bash
NUXT_PUBLIC_SITE_URL=
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION=
NUXT_PUBLIC_BAIDU_SITE_VERIFICATION=
NUXT_PUBLIC_ANALYTICS_ENABLED=false
NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC=
NUXT_PUBLIC_ANALYTICS_DEFER_MS=3000
NUXT_PUBLIC_ERROR_REPORTING_ENABLED=true
NUXT_REVALIDATE_SECRET=
NUXT_TRUSTED_PROXY_DEPTH=0
NUXT_LOG_LEVEL=info
```

Docker Compose also sets `NUXT_PUBLIC_APP_ENV=production` or `NUXT_PUBLIC_APP_ENV=development`, which controls auth cookie `secure` behavior. See `docs/deployment.md` for the full variable table.

## Verification

Run the full local quality gate:

```bash
pnpm quality
```

Run `pnpm quality` before committing. Also run `pnpm test:coverage`, `pnpm docs:build` and `pnpm test:e2e` for delivery. The browser command rebuilds the application.

Then verify deployment samples:

```bash
pnpm docker:build
pnpm docker:run
```

For Nginx, run a reverse proxy with `docker/nginx/gateway.docker.conf` pointing at the Nuxt node-server and verify `/_nuxt/` responses include the long-cache rule. This Docker/Nginx validation is not included in the 30-minute quick-start target.
