// 【文件职责】在运行时检查生产站点、版本前缀和已启用模块的必要配置，不连接外部服务。
import { OPTIONAL_PAGES } from '../../config/site'

type Settings = {
  appEnv: string
  apiBase: string
  siteUrl: string
  analyticsEnabled: boolean
  analyticsScriptSrc: string
}

// 开发和测试允许本机 HTTP。生产模板里的示例域名不可接收真实流量。
function productionUrl(value: string) {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return
    if (
      /^(?:127\.|0\.0\.0\.0$|\[::1?\]$)/.test(host) ||
      /(?:^|\.)(?:localhost|local|example|invalid|test|example\.(?:com|org|net))$/.test(host)
    )
      return
    return url
  } catch {
    return
  }
}

export function readinessIssues(
  settings: Settings,
  secret: string,
  rendered: Pick<Settings, 'siteUrl' | 'apiBase'>,
  news = OPTIONAL_PAGES.news
) {
  const missing: string[] = []
  const production = settings.appEnv === 'production'
  const site = productionUrl(settings.siteUrl)
  const api = productionUrl(settings.apiBase)
  if (
    !settings.siteUrl?.trim() ||
    (production &&
      (!site || settings.siteUrl !== rendered.siteUrl || site.pathname !== '/' || site.search))
  )
    missing.push('NUXT_PUBLIC_SITE_URL')
  if (
    !settings.apiBase?.trim() ||
    (production &&
      (!api ||
        settings.apiBase !== rendered.apiBase ||
        api.search ||
        !/\/api\/v1\/?$/.test(api.pathname)))
  )
    missing.push('NUXT_PUBLIC_API_BASE')
  if (production && settings.analyticsEnabled && !productionUrl(settings.analyticsScriptSrc))
    missing.push('NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC')
  if (
    production &&
    news &&
    (!secret?.trim() ||
      /^(?:replace[-_]|change[-_]?me|example|(?:dev|test|e2e)_revalidate)/i.test(secret.trim()))
  )
    missing.push('NUXT_REVALIDATE_SECRET')
  return missing
}
