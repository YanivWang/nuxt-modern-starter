/*
  【文件职责】
    全局路由中间件：每次导航前规范化 URL 并解析 UI locale。
    resolveLocaleRouteDecision 集中处理尾斜杠、默认语言前缀 /zh、本地化产品 URL 301、
    不支持语言前缀 404；通过后同步 languageStore 与 i18n 文案。

  【架构位置】
    共享层 — app/middleware，全局注册，在命名 auth 中间件之前执行。
    与 server/middleware/canonical-path.ts 构成双层 canonical（SSR 首请求 + 客户端导航），
    尾斜杠 / 默认前缀 / 产品 URL 三条规则同源于 config/routes.ts。

  【主要导出 / 路由】
    resolveLocaleRouteDecision、LocaleRouteDecision；作用于全部路由（公开 SEO 区 + 产品 CSR 区）。

  【依赖关系】
    - 依赖：config/site.ts、config/routes.ts（localizedProductPathToCanonical、hasTrailingSlash、
      withoutTrailingSlash）、i18n（loadLocaleMessages、localeFromPrefix）
    - 被引用：Nuxt 全局 middleware 自动注册；tests/unit/locale-routing.test.ts 直接测决策函数

  【渲染 / 数据】
    全局 middleware，SSR 与 CSR 导航均执行；不拉 API，仅解析 path 并加载 i18n messages。

  【边界与注意】
    产品 URL 语言中性（/workspace、/docs/**、/account）；/en/workspace 等 301 到 canonical。
    /sign-in、/sign-up 不在 PUBLIC_PAGE_PATHS，但仍走 locale 解析（默认 zh-CN 或 /en 前缀）。
    不支持的语言前缀（如 /xx/*）返回 404（error.unsupportedLanguage）。
*/
import type { SupportedLocale } from '../../config/site'
import { canonicalRequestPath } from '../../config/routes'
import { localeFromPrefix, resolvePreferredLocale } from '../../i18n'

/** 形如 en、kr、zh-hk 的路径段但不在 SUPPORTED_LOCALES 时用于判定 unsupportedLanguage 404 */
const isLocaleLikePrefix = (segment?: string) =>
  Boolean(segment && /^[a-z]{2}(-[a-z]{2})?$/i.test(segment))

export type LocaleRouteDecision =
  | {
      type: 'redirect'
      path: string
      redirectCode: 301
    }
  | {
      type: 'error'
      statusCode: 404
      statusMessage: string
    }
  | {
      type: 'locale'
      locale: SupportedLocale
    }

/**
 * 纯函数决策树（按优先级）：
 * 1. 尾斜杠 301 → 2. /zh 前缀 301 → 3. 本地化产品 URL 301 → 4. 不支持语言 404 → 5. 解析 locale
 */
export const resolveLocaleRouteDecision = (
  path: string,
  persistedLocale?: string | null
): LocaleRouteDecision => {
  const target = canonicalRequestPath(path)
  if (target) return { type: 'redirect', path: target, redirectCode: 301 }
  const firstSegment = path.split('/').filter(Boolean)[0]
  const locale = firstSegment ? localeFromPrefix(firstSegment) : undefined

  // 形如 /xx/pricing 的两字母前缀但不在 SUPPORTED_LOCALES → 404
  // （注意 /fr 等已是受支持前缀，见 config/site.ts SUPPORTED_LOCALES）
  if (!locale && isLocaleLikePrefix(firstSegment)) {
    return {
      type: 'error',
      statusCode: 404,
      statusMessage: 'error.unsupportedLanguage'
    }
  }

  const resolvedLocale = resolvePreferredLocale(path, persistedLocale) as SupportedLocale

  return {
    type: 'locale',
    locale: resolvedLocale
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  // SSR 已经选好 404 错误页。水合时重复抛错会把正常的缺页变成初始化错误。
  if (import.meta.client && useNuxtApp().isHydrating && useError().value?.statusCode === 404) return
  if (to.params.language && !localeFromPrefix(String(to.params.language)))
    throw createError({ statusCode: 404, statusMessage: 'error.unsupportedLanguage' })
  const persistedLocale = useLanguagePreference().read()
  const decision = resolveLocaleRouteDecision(to.path, persistedLocale)

  if (decision.type === 'redirect') {
    // 301 时保留 query 与 hash，仅规范化 path
    return navigateTo(
      {
        path: decision.path,
        query: to.query,
        hash: to.hash
      },
      { redirectCode: decision.redirectCode }
    )
  }

  if (decision.type === 'error') {
    throw createError({
      statusCode: decision.statusCode,
      statusMessage: decision.statusMessage
    })
  }

  const languageStore = useLanguageStore()
  await languageStore.chooseLanguage(decision.locale)
})
