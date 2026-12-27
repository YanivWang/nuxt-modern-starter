# Architecture

The Nuxt 4 starter separates anonymous rendering, authentication, and private application views. Site identity, preference keys and the enabled feature set are defined by `PROJECT_ID`, `preferenceKey` and `OPTIONAL_PAGES` in `config/site.ts`.

## Directory Responsibilities

- `app/pages/[[language]]`: localized public route entries. The default language (`zh-CN`) has no prefix; each of the other 14 locales uses its own prefix from `SITE_LOCALE_PREFIX_MAP` (`/en`, `/kr`, `/zh-hk`, …). Current pages include home, pricing, about, help, news list/detail, sign-in, sign-up, and the catch-all 404 handler.
- `app/pages/workspace/index.vue` mounts the authenticated workspace.
- `app/pages/account.vue`: account settings at `/account`, reached from `UserAccountMenu`.
- The language-neutral product paths are `/workspace` and `/account`.
- `app/features/product-shell`: sidebar-backed product shell. Navigation is centralized in `config.ts` through `productNavItems` and `productFooterNavItems`. Account is not a sidebar item; it lives in `UserAccountMenu`.
- `app/features/account-shell`: account settings shell with top bar and compact sidebar via `accountNavItems`.
- `app/features/account`: account settings UI (`AccountPage`) for profile display, nickname editing, and logout.
- `app/features/workspace` provides a welcome screen and a default slot for downstream content.
- `app/features/auth`, `app/features/home`, `app/features/about`, `app/features/help`, `app/features/news`, `app/features/pricing`, `app/features/not-found`: public, auth, and 404 feature views mounted by thin page shells under `app/pages/[[language]]`.
- `app/features`: other SaaS product modules. Complex product UI, feature composables, feature stores, feature types, and feature API facades grow here instead of top-level Nuxt folders.
- `app/lib/http`: shared HTTP wrapper, response types, header helpers, envelope validation (`assertApiSuccess`), error normalization, and typed `$fetch` client creation.
- `app/api` owns all request implementations and endpoint types.
- `app/types` contains shared domain types.
- `app/composables`: shared runtime APIs — `useAuth`, `useAuthSession` consumers, `useLocalePath`, `usePageSeo`, `useTheme`, `useLanguageSwitch`, `useUserAvatar`, and `useCoarsePointer`. Feature-specific composables belong under `app/features/<feature>/composables`; feature-only request adapters belong under `app/features/<feature>/api.ts`.
- `app/api/public.ts`: SEO-safe public content adapters. Public adapters must not depend on auth state or trigger token refresh.
- `app/api/auth.ts`: Bearer Token auth adapter. It owns login, register, refresh, logout, `/me`, profile requests, response normalization, single-flight token refresh, and `createProductApiClient()`.
- `app/utils`: small shared runtime utilities such as `antdIcon.ts` for on-demand Ant Design SVG icons, `auth-session.ts` as the single owner of the auth tokens (`useAuthSession`; tokens never enter Pinia state, which is serialized into the SSR payload), `attribution-params.ts` for client-only marketing attribution capture (never merged into request bodies), `error-report.ts` for client error normalization and deduplication, `formatDate.ts` for UTC date formatting, `language-preference.ts` for locale cookie persistence, `navigate-safely.ts` for guarded post-action routing, `safe-redirect.ts` for login redirect validation, and `load-script.ts` for deferred external script injection.
- `app/stores`: Pinia stores for language state, theme state, and opt-in auth state. Feature-specific stores belong under `app/features/<feature>/stores`.
- `app/components/base`: reusable low-level examples such as `AppContainer`, `PageContainer`, `BaseLogo`, `BaseButton`, and `BasePicture`.
- `app/components/layout`: shell components including `AppHeader`, `AppHeaderSignedOutActions`, `AppFooter`, `AppShellHeader`, `WorkspacePanel`, `LanguageSwitcher`, `LanguageOptionList`, `ThemeSwitch`, and `UserAccountMenu`. `LanguageOptionList` is shared by the public switcher and the product user menu.
- `app/layouts` owns default, product, account and empty layouts.
- `app/middleware/locale.global.ts`: global locale normalization before page rendering, including product canonical 301 redirects via `localizedProductPathToCanonical`.
- `app/middleware/auth.ts`: named auth middleware for protected product routes (session, login redirect, RBAC). Does not handle product canonical redirects.
- `app/plugins`: startup hooks such as `auth.client.ts` session hydration (client-only so prerendered and SWR-cached HTML never depends on who is signed in), `i18n.ts` setup, `attribution.client.ts` opt-in attribution capture, `error-reporter.client.ts` first-party error telemetry, and `analytics.client.ts` deferred third-party script loading behind env guards.
- `app/assets/styles` contains shared tokens and page patterns.
- `config`: site metadata, route lists, auth constants, theme tokens, Ant Design locale loaders (`antd-locale.ts`), observability defaults (`observability.ts`), SWR cache driver selection (`cache.ts`), and typed local content.
- `config/site.ts` owns identity, locale selection, optional modules, legal links and login destination. `config/routes.ts` derives `PUBLIC_PAGE_PATHS`, `NAV_ITEMS`, rendering and indexing from `pageRules`.
- `config/auth.ts`: auth endpoint paths, cookie keys, token max ages, auth route meta types, and frontend redirect constants (`AUTH_REDIRECTS.login = '/sign-in'`).
- `config/routes.ts`: public/product path helpers, prerender/SWR/CSR route rule sources, and localized product URL canonicalization (`isProductPath`, `localizedProductPathToCanonical`).
- `config/content/faq.ts`: typed local FAQ content consumed by `~/api/public`.
- `server/middleware/canonical-path.ts`: early server-side 301 redirect to the canonical request path. It covers trailing slashes (`/about/` to `/about`), the default-locale prefix (`/zh/pricing` to `/pricing`), localized product URLs (`/en/workspace` to `/workspace`), and news archive first-page collapse (`/news/page/1` to `/news`). `nuxt.config.ts` sets `nitro.prerender.autoSubfolderIndex: false` so prerendered output is emitted as flat HTML (`about.html` instead of `about/index.html`), ensuring `/about/` falls through to this middleware instead of being short-circuited by Nitro static assets.
- `server/middleware/request-id.ts` and `server/plugins/error-capture.ts`: request correlation (`x-request-id`) and structured server error capture via `server/utils/logger.ts`.
- `server/routes/healthz.get.ts` and `server/routes/readyz.get.ts`: liveness and runtime readiness probes backed by `server/utils/readiness.ts`.
- `server/routes/robots.txt.ts` and `server/routes/sitemap.xml.ts`: SEO server routes. They include public localized pages and content detail pages while excluding sign-in, sign-up, and product routes.
- `server/api/revalidate.post.ts` and `server/utils/revalidate.ts`: protected on-demand SWR cache invalidation. The backend webhook calls `POST /api/revalidate` with `x-revalidate-secret` after news changes; valid callbacks also purge localized news variants, cached archive pages, and the local sitemap news index.
- `server/api/telemetry/errors.post.ts`: size-capped, IP-rate-limited first-party client error ingestion endpoint backed by `server/utils/client-ip.ts` and `server/utils/rate-limit.ts`.
- `i18n`: `vue-i18n` setup, locale message resolvers, and language-switch URL helpers. Locale metadata lives in `config/site.ts`.
- `docker`: Dockerfiles, Compose layers, and the Nginx gateway sample for the default Node server path.

## Rendering Strategy

Route rendering is centralized in `nuxt.config.ts` through `config/routes.ts`:

- Default public routes: SSR.
- `prerenderRoutes` includes the home page for selected markets. About and help join the static set when enabled.
- `swrRouteRules` is empty by default. Enabling news registers the base route and subtree for each active UI locale with a one-hour TTL. Only translated content URLs are indexed.
- `csrRouteRules` covers the workspace and account.

News SWR pages can also be invalidated on demand through `POST /api/revalidate` when `NUXT_REVALIDATE_SECRET` is configured. This avoids waiting for the 1-hour TTL after CMS/API content changes.

This keeps SEO pages cache-friendly while logged-in product pages stay session-aware and interaction-heavy.

## Runtime Flow

`locale.global.ts` normalizes routes before page rendering. It removes trailing slashes, redirects `/zh` and `/zh/*` to default-language paths, redirects localized product paths such as `/en/workspace` to language-neutral `/workspace`, returns 404 for unsupported language prefixes such as `/xx/pricing` (note `/fr` is a supported prefix for `fr-FR`), loads locale messages, and updates the language store.

`auth.ts` runs on protected product pages. It ensures session, redirects unauthenticated users to localized `/sign-in?redirect=` (via `localizedPath(AUTH_REDIRECTS.login, currentLanguage)`), and enforces optional role/permission meta. Product canonical redirects are handled only by locale middleware and server middleware.

Use `usePageSeo` on page shells. Public paths, canonical links, indexability and navigation derive from `pageRules` and active content languages.

Business requests use the app-level `{ code, message, data }` contract through scenario-specific API entrypoints:

- Public SEO/content pages use `~/api/public` and `createPublicApiClient()` when a backend request is needed. These requests strip `authorization` and `cookie` headers so they stay safe for SSR, prerender, SWR, and CDN caching.
- Auth requests use `~/api/auth`. The adapter targets the current application API contract directly: `{ code, message, data }`; pages and stores read business payloads from `data`.
- `fetchProfileApi` and `updateProfileApi` in `app/api/auth.ts` own profile reads and writes. Session changes invalidate private data.
