# Usage

## Release Quality Gate

Before tagging, deploying, or running `pnpm docker:up`, run the full local quality gate:

```bash
pnpm quality
```

`pnpm quality` runs `lint`, `format:check`, `stylelint`, `typecheck`, `i18n:check`, `build`, and `test`. Build runs before test so output-budget tests inspect the latest `.output` assets. Husky pre-commit runs `lint-staged` only. The full gate belongs to CI (`.github/workflows/quality.yml` runs `pnpm docs:sync:check` and `pnpm quality`); duplicating it in the commit hook costs tens of seconds per commit without catching anything CI would miss.

Typical release flow:

```bash
pnpm quality
pnpm docker:up
```

`pnpm build` reads the tracked `.env.prod` baseline. Sitemap generation falls back to local slugs when the content API is unavailable, so the quality gate does not depend on a live backend.

## Add a Page

Create public SEO pages directly under `app/pages/[[language]]`. Use `localePath()` for internal links and call `usePageSeo()` with the unprefixed canonical path.

Declare public paths and rendering in `config/routes.ts` using `pageRules`. Check `OPTIONAL_PAGES`, `ACTIVE_LOCALES` and `CONTENT_LOCALES` before exposing localized content. Authentication pages remain noindex.

Create authenticated pages under `app/pages/`, set `middleware: 'auth'`, use a product or account layout and pass `noindex: true` to `usePageSeo`. Mount a single feature view.

Do not add product pages beside public marketing pages under `app/pages/[[language]]`. Product routes are client-rendered by default through `csrRouteRules` in `config/routes.ts`.

Register sidebar entries in `app/features/product-shell/config.ts` through `productNavItems` and `productFooterNavItems` before adding workspace links. Account settings use `app/features/account-shell/config.ts` through `accountNavItems` when extending the account layout. Do not create localized product links such as `/en/workspace`; locale middleware and server middleware redirect those back to canonical product paths. Account access belongs in `UserAccountMenu`, not the product sidebar.

The starter opens a welcome workspace with an account link. Add domain views in the downstream repository.

## Add A Feature Module

Create complex product behavior under `app/features/<feature>`.

```txt
app/features/example/
  components/
  composables/
  stores/
  api.ts
  types/
  constants/
  utils/
  index.ts
```

Use the feature `index.ts` as the public export surface for Nuxt pages. Features should not import other feature modules; cross-feature adapters and types belong in shared `app/api/*` and `app/types/*`.

Keep top-level `app/components`, `app/composables`, and `app/stores` for shared primitives only.

Request implementation and endpoint types belong in `app/api/`. A feature can re-export the subset it needs through its own facade.

## Add Requests

Choose the request entrypoint by page and data ownership:

- Public SEO, marketing, help, pricing, news, and FAQ data belongs in `~/api/public`. Use local typed content there (`getFaqItems()` reads `config/content/faq.ts`), or call `createPublicApiClient()` inside the adapter for token-free backend requests such as `fetchNewsArticles()`, `fetchLocalizedNewsArticle()`, and `fetchPricingPage()`.
- Sign-in, sign-up, refresh, logout, `/me`, and profile requests belong in `~/api/auth` (`fetchProfileApi()`, `updateProfileApi()`).
- Use `createProductApiClient()` for authenticated domain requests. The API prefix already belongs to the configured base.

- Do not add a generic catch-all request composable. Add a named public, auth, product, or feature client when a new request scenario appears.

All request helpers use `runtimeConfig.public.apiBase` in both SSR and browser code, so `NUXT_PUBLIC_API_BASE` should point directly to the real backend API origin, for example `https://api.example.com/api`.

Local full-stack development with `nuxt-modern-starter-api` Docker defaults to:

- Nuxt app: `http://localhost:3000`
- API gateway: `http://localhost:2027/api/v1`
- Backend CORS_ORIGINS must include the Nuxt origin, for example `http://localhost:3000`.

The app-level API contract uses `{ code, message, data }` for every business response. `message` is the only human-readable status field, and business payloads must live under `data`. The shared HTTP client validates `code === 200` through `assertApiSuccess()` and throws a normalized failure otherwise.

Sensitive `authorization` and `cookie` values are redacted from error logs.

Public adapters must stay free of token cookies and refresh behavior. This keeps prerender, SWR, crawlers, and CDN caches from being coupled to a visitor's session.

## Add SEO

Use `usePageSeo({ path, title, description })`. The composable adds title, description, canonical, Open Graph metadata, Twitter Card metadata, and alternate links for every locale in `SUPPORTED_LOCALES`.

Automatic enhancements (no extra page props required):

- Twitter Card: `twitter:card=summary_large_image`, plus `twitter:title`, `twitter:description`, and `twitter:image`.
- Open Graph: `og:type` (`website` by default, `article` when `article` is passed), and `og:site_name` from `SITE_NAME`.
- Resolved titles: `og:title` and `twitter:title` always use the resolved title (`${title} · ${SITE_NAME}` when a page title is provided).
- Default OG image: `public/og-default.png` via `DEFAULT_SEO.ogImage` in `config/site.ts`.

Opt-in JSON-LD and verification:

| Parameter                                       | Default | Behavior                                                             |
| ----------------------------------------------- | ------- | -------------------------------------------------------------------- |
| `webPage?: boolean`                             | `false` | Emits WebPage JSON-LD                                                |
| `includeOrganization?: boolean`                 | `false` | Emits Organization JSON-LD (home page only in the starter)           |
| `article?: { title, description, publishedAt }` | —       | Emits Article JSON-LD and sets `og:type=article`                     |
| `siteVerification?: { baidu?, google? }`        | —       | Emits search-console verification meta tags when tokens are provided |

Home page example:

```typescript
const runtimeConfig = useRuntimeConfig()

usePageSeo({
  path: '/',
  title: t('home.title'),
  description: t('home.lead'),
  webPage: true,
  includeOrganization: true,
  siteVerification: {
    google: runtimeConfig.public.googleSiteVerification || undefined,
    baidu: runtimeConfig.public.baiduSiteVerification || undefined
  }
})
```

News detail example:

```typescript
usePageSeo({
  path: `/news/${slug}`,
  title: article.title,
  description: article.description,
  article: {
    title: article.title,
    description: article.description,
    publishedAt: article.publishedAt
  }
})
```

`WebPage` and `Organization` JSON-LD are implemented. WebSite JSON-LD remains a future addition when a real brand domain and richer site metadata are available.

`noindex` product pages keep canonical, OG, and Twitter metadata but skip alternate links.

`server/routes/sitemap.xml.ts` and `server/routes/robots.txt.ts` are generated from public route/content configuration. Keep product routes, sign-in, and sign-up pages out of sitemap and blocked in robots rules.

Environment placeholders for search-console verification:

```bash
NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION=
NUXT_PUBLIC_BAIDU_SITE_VERIFICATION=
```

Read these from `runtimeConfig.public` and pass them into `usePageSeo`. Do not hardcode verification tokens in page source.

## Channel Attribution

The client plugin is disabled by default. Enabling collection permits local storage for supported campaign keys. Review consent requirements first. The registration adapter sends only the fields defined by the upstream contract. Analytics is a separate opt-in.

## Analytics Plugin Slot

Analytics is disabled by default and loaded only on the client through `app/plugins/analytics.client.ts`.

Environment variables:

```bash
NUXT_PUBLIC_ANALYTICS_ENABLED=false
NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC=
NUXT_PUBLIC_ANALYTICS_DEFER_MS=3000
```

v1 supports one external script URL injected after a timeout defer. It does **not** support a full GTM container bootstrap, inline `dataLayer` setup, or multi-script queues.

Guard behavior:

| Condition                                       | Result                                |
| ----------------------------------------------- | ------------------------------------- |
| `analyticsEnabled !== true`                     | Silent skip                           |
| enabled but `analyticsScriptSrc` is blank       | Silent skip                           |
| enabled with a valid script URL and relaxed CSP | Script loads after `analyticsDeferMs` |

When enabling analytics, update `script-src` in `nuxt.config.ts`. The default CSP blocks external scripts:

```txt
script-src 'self' 'unsafe-inline' https://www.googletagmanager.com;
```

Single-file GA4 scripts such as `https://www.googletagmanager.com/gtag/js?id=...` can use `NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC`. A complete GTM container still requires inline bootstrap work outside v1.

Load failures caused by CSP or network errors are caught and logged with `console.warn`; they do not throw uncaught client errors.

## Add Languages

The starter ships all locales listed in `SUPPORTED_LOCALES`. To add a language, update `SUPPORTED_LOCALES`, `SITE_LOCALE_PREFIX_MAP`, `SITE_HREFLANG_MAP`, and `SITE_LOCALE_OPTIONS` in `config/site.ts`, register its resolver in `i18n/index.ts`, add `i18n/<locale>/modules/*.json`, then run the locale checks and routing/SEO tests.

Do not install `@nuxtjs/i18n` for this template. Language routing is intentionally handled by `locale.global.ts` and `useLocalePath.ts`. Public pages use URL prefixes such as `/en`; authenticated product pages stay language-neutral regardless of UI language. Use `useLanguageSwitch` or `UserAccountMenu` inside the product shell to change UI locale without changing product URLs.

## Theme Customization

The style system is split into Ant Design component tokens and page-level CSS variables:

| Layer           | Location                                             | Role                                                     |
| --------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| Palette source  | `config/theme-palette.json`                          | Single source for brand and semantic colors              |
| Ant Design      | `config/theme.ts`                                    | `getAntdThemeToken()` for ConfigProvider (reads palette) |
| Page CSS vars   | `app/assets/styles/tokens/_root.scss` + `_dark.scss` | `--app-*` variables for pages and components             |
| Sass build-time | `app/assets/styles/tokens/_variables.scss`           | `$spacing-*`, `$color-*` for SCSS (generated)            |
| Runtime JS      | `app/assets/styles/tokens.ts`                        | `cssVarTokens`, `getCssVar`, `setCssVar`                 |
| Public patterns | `app/assets/styles/patterns/_page.scss`              | `.page-panel`, `.page-faq`, etc.                         |
| Home patterns   | `app/assets/styles/patterns/_home.scss`              | `.hero`, `.feature-card`, `.workflow-panel`, etc.        |

When changing colors, edit `config/theme-palette.json` and run `pnpm generate:theme`. Do not hand-edit `_variables.scss` or `_dark.scss`. Add derived tokens (gradients, alpha, typography) in `_root.scss` when needed. CSS variables are the preferred page styling API; pages should not hardcode brand colors, background colors, body text colors, or borders. `stylelint` enforces `color-no-hex` under `app/components`, `app/features`, `app/pages`, and `app/layouts`.

Theme mode is applied with `html[data-theme='light'|'dark']` via `useTheme()`. On the client, `useTheme()` also calls `applyThemeCssVariables()` so Ant Design tokens and `--app-*` base colors share the same `theme-palette.json` source at runtime (already implemented). Global styles load from `app/assets/styles/main.scss`.

See `docs-site/tech-stack/styles.md` for the full `--app-*` token catalog and product pattern guide.

To disable dark mode, remove dark overrides from `tokens/index.scss`, set `DEFAULT_THEME_MODE` to `light`, and remove the theme toggle in `AppHeader.vue`.

## Environment Variables

Committed dotenv layers (`.env.dev`, `.env.test`, `.env.prod`) provide non-secret defaults. Runtime platforms should override them with `NUXT_*` values.

| Variable                               | Purpose                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| `NUXT_PUBLIC_SITE_URL`                 | Canonical site origin for SEO, sitemap, and robots                                    |
| `NUXT_PUBLIC_API_BASE`                 | Backend API origin including the `/api/v1` prefix                                     |
| `NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Google Search Console verification token                                              |
| `NUXT_PUBLIC_BAIDU_SITE_VERIFICATION`  | Baidu verification token                                                              |
| `NUXT_PUBLIC_ANALYTICS_ENABLED`        | Must be exactly `true` to enable analytics                                            |
| `NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC`     | Single deferred third-party script URL                                                |
| `NUXT_PUBLIC_ANALYTICS_DEFER_MS`       | Client defer before loading analytics script                                          |
| `NUXT_PUBLIC_APP_ENV`                  | Controls auth cookie `secure` flag; Docker Compose sets `production` or `development` |
| `NUXT_REVALIDATE_SECRET`               | Server-only secret for `POST /api/revalidate`; unset means the endpoint returns 503   |
| `NUXT_CACHE_DRIVER`                    | SWR page-cache driver, `memory` (default) or `fs`; read at **build** time             |
| `NUXT_CACHE_FS_BASE`                   | Storage directory for the `fs` driver (default `./.data/cache`)                       |

See `docs/deployment.md` for deployment-specific notes and full-stack pairing defaults.

## Extend the workspace

The `WorkspaceDashboard` view displays the signed-in name inside `WorkspacePanel` and accepts a default content slot. Keep domain views in their own features and compose them in a layout or downstream page. Use the `private:` key prefix for user-specific Nuxt data so logout can clear it. Check direct links, expiry, retry, keyboard access and navigation after a language switch.

## Auth Extension Contract

Auth is implemented as an opt-in Bearer Token module for the current application API.

- Backend endpoints live under the `/api/v1` prefix and return the standard `{ code, message, data }` envelope. Auth calls use `~/api/auth` through `createAuthApiClient()`, and stores/pages consume token, user, and profile payloads from `data`.
- HTTP endpoint paths are centralized in `config/auth.ts`: `/register`, `/login`, `/refresh`, `/logout`, `/me`, and `/me/profile`. Frontend auth pages use `/sign-in` and `/sign-up`; `AUTH_REDIRECTS.login = '/sign-in'`.
- `POST /api/v1/register` creates an account but does not log the user in. The sign-up page redirects users to sign-in after success.
- `POST /api/v1/login` and `POST /api/v1/refresh` return `accessToken` and `refreshToken`. Tokens are stored in JS-readable Nuxt cookies for client-side product workflows.
- `createAuthApiClient()` and `createProductApiClient()` may attach the access token for authenticated business requests. Product requests and session restoration share one refresh per active session. A failed request retries at most once. Temporary errors preserve credentials. A new login cancels previous session work even for the same user.
- `app/stores/auth.ts` owns `user`, `status`, `login`, `register`, `logout`, `fetchMe`, `refresh`, and `reset`. It never holds the tokens themselves: Pinia state is serialized into the SSR payload, so credentials stay in `app/utils/auth-session.ts` and are reached through `useAuthSession()`.
- `app/composables/useAuth.ts` exposes the store plus `ensureSession()`, `can()`, and `hasRole()` for pages and middleware.
- `app/plugins/auth.client.ts` hydrates `/api/v1/me` on startup when token cookies are present. It is client-only on purpose: prerendered and SWR-cached HTML must not depend on who is signed in.
- Protected routes opt in with `definePageMeta({ middleware: 'auth' })`. Optional `route.meta.auth.roles` and `route.meta.auth.permissions` are already checked by the middleware.
- Login redirect targets must stay on same-origin relative paths. Use `resolveSafeRedirectPath()` from `app/utils/safe-redirect.ts` on the sign-in page instead of passing raw `route.query.redirect` to `router.push()`.
- The backend has account roles (`Users.role`: `user` / `admin`) but deliberately keeps them out of the JWT and `/api/v1/me`: shipping roles to the browser invites the frontend to treat them as authorization, while the real check happens server-side per request. `normalizeAuthUser()` therefore leaves `roles` and `permissions` empty, so `route.meta.auth.roles` never matches and such a page would 403 for everyone. This is the agreed split, not a gap waiting to be filled — if the UI ever needs to hide admin-only affordances, request a purpose-built capability signal and treat it as presentation only.
- Development and production both use `NUXT_PUBLIC_API_BASE` to call the backend directly. Configure CORS on the backend or gateway when the API origin differs from the frontend origin.
- Auth cookies use `secure: true` when `runtimeConfig.public.appEnv === 'production'` **or** `runtimeConfig.public.siteUrl` starts with `https://`, so an HTTPS staging environment does not silently drop the flag. Docker Compose sets `NUXT_PUBLIC_APP_ENV=production` for the production stack.
