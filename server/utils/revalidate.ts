/*
  【文件职责】
    SWR 路由缓存失效工具：校验可失效路径，按公开路径计算 Nitro cache key 并清除条目。

  【架构位置】
    server/utils — 被 server/api/revalidate.post.ts 消费。

  【主要导出 / 路由】
    normalizeRevalidatePath、isRevalidatablePath、buildRouteCacheKey、getNewsRevalidatePaths、
    purgeRouteCache、purgeRouteCaches、resolveRevalidateStatus、resolveRevalidatePaths

  【边界与注意】
    routeRules SWR 使用 group `nitro/routes`；key 算法需与 Nitro cachedEventHandler 保持一致。
    哈希必须用 nitroCacheHash，不能用 ohash 的 hash()，原因见该函数注释。
    算法漂移由 tests/unit/revalidate-nitro-contract.test.ts 拦截。
*/
import { invalidateNewsIndex } from './seo'
import { digest } from 'ohash'
import { parseURL } from 'ufo'
import { ACTIVE_LOCALES, OPTIONAL_PAGES } from '../../config/site'
import { isNewsSlug, localizedPath, swrRouteRules } from '../../config/routes'

const ROUTE_CACHE_GROUP = 'nitro/routes'
const ROUTE_CACHE_NAME = '_'

function escapeCacheKey(key: string) {
  return String(key).replace(/\W/g, '')
}

/**
 * 复刻 Nitro 的缓存 key 哈希（nitropack/dist/runtime/internal/hash.mjs）：
 *   digest(value).replace(/[-_]/g, '').slice(0, 10)
 *
 * 不能改用 ohash 的 hash()。对字符串输入，两者有两处不同：
 *   1. ohash.hash 会先 serialize 再 digest，Nitro 对字符串是直接 digest
 *   2. ohash.hash 返回完整摘要，Nitro 会去掉 -_ 并截断到 10 位
 * 用错的后果是静默的：算出的 key 永远匹配不到真实条目，
 * /api/revalidate 每次都报「全部未命中」，缓存实际从未被清除。
 * 这条风险由 tests/unit/revalidate-nitro-contract.test.ts 在 CI 里拦 ——
 * 它拿 nitropack 自己的算法比对，而不是靠运行时的未命中来推断。
 */
function nitroCacheHash(value: string) {
  return digest(value).replace(/[-_]/g, '').slice(0, 10)
}

export function normalizeRevalidatePath(path: string) {
  const trimmed = path.trim()
  if (!trimmed) {
    return ''
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

const getPathname = (path: string) => parseURL(normalizeRevalidatePath(path)).pathname || '/'

const routeRuleMatchesPath = (rule: string, path: string) => {
  if (rule.endsWith('/**')) {
    const basePath = rule.slice(0, -3)
    return path === basePath || path.startsWith(`${basePath}/`)
  }

  return path === rule
}

export function isRevalidatablePath(path: string) {
  const normalizedPath = normalizeRevalidatePath(path)

  if (!normalizedPath) {
    return false
  }

  try {
    const pathname = getPathname(normalizedPath)
    return swrRouteRules.some((rule) => routeRuleMatchesPath(rule, pathname))
  } catch {
    return false
  }
}

export function buildRouteCacheKey(path: string) {
  const normalizedPath = normalizeRevalidatePath(path)
  let pathname: string

  try {
    pathname =
      escapeCacheKey(decodeURI(parseURL(normalizedPath).pathname || '')).slice(0, 16) || 'index'
  } catch {
    pathname = '-'
  }

  const hashedPath = `${pathname}.${nitroCacheHash(normalizedPath)}`
  return `${ROUTE_CACHE_GROUP}:${ROUTE_CACHE_NAME}:${hashedPath}.json`
}

export function getNewsRevalidatePaths(slug: string) {
  const normalizedSlug = slug.trim()

  // 列表和详情按当前发布语言展开。
  if (!OPTIONAL_PAGES.news || !isNewsSlug(normalizedSlug)) return []
  return ACTIVE_LOCALES.flatMap((locale) => [
    localizedPath('/news', locale),
    localizedPath(`/news/${normalizedSlug}`, locale)
  ])
}

export async function purgeRouteCache(path: string) {
  const normalizedPath = normalizeRevalidatePath(path)

  if (!normalizedPath) {
    return false
  }

  const storage = useStorage('cache')
  // Nuxt 4.7 为 SWR 页面和 _payload.json 注册独立缓存。Nitro 还为 HEAD 加独立后缀。
  const urls = [normalizedPath, normalizedPath.replace(/\/$/, '') + '/_payload.json']
  const keys = urls.flatMap((url) => {
    const key = buildRouteCacheKey(url)
    return [key, key.replace(/\.json$/, ':HEAD.json')]
  })
  let existed = false
  for (const key of keys) {
    if (await storage.hasItem(key)) existed = true
    await storage.removeItem(key)
  }
  return existed
}

// API 发来中英文路径。失效范围需覆盖本站的语言别名和已缓存的分页，
// 包括删除最后一条后已经超出当前页数的旧归档。只处理 Nitro route 缓存。
async function invalidateNewsVariants(paths: readonly string[]) {
  if (!OPTIONAL_PAGES.news) return
  const variants = new Set<string>()
  const roots = ACTIVE_LOCALES.map((locale) => localizedPath('/news', locale))
  for (const path of paths) {
    const match = getPathname(path).match(/^\/(?:[a-z-]+\/)?news(\/.*)?$/)
    if (!match) continue
    for (const root of roots) variants.add(root + (match[1] ?? ''))
  }
  if (!variants.size) return
  invalidateNewsIndex()
  for (const path of variants) if (!paths.includes(path)) await purgeRouteCache(path)
  const storage = useStorage('cache')
  const prefix = ROUTE_CACHE_GROUP.replaceAll('/', ':') + ':' + ROUTE_CACHE_NAME + ':'
  const archives = roots.map((path) => escapeCacheKey(path + '/page/'))
  for (const key of await storage.getKeys(prefix)) {
    const normalized = key.replaceAll('/', ':')
    if (!normalized.startsWith(prefix)) continue
    const name = normalized.slice(prefix.length)
    // Nitro 只保留可读路径的前 16 个字符，分页的 _payloadjson 后缀可能被截断。
    if (
      archives.some((base) => {
        if (!name.startsWith(base)) return false
        const match = /^\d+(\w*?)\./.exec(name.slice(base.length))
        return !!match && '_payloadjson'.startsWith(match[1] ?? '')
      })
    )
      await storage.removeItem(key)
  }
}

export async function purgeRouteCaches(paths: readonly string[]) {
  const normalizedPaths = [...new Set(paths.map(normalizeRevalidatePath).filter(Boolean))]
  const purged: string[] = []
  const missed: string[] = []

  for (const path of normalizedPaths) {
    const removed = await purgeRouteCache(path)
    if (removed) {
      purged.push(path)
    } else {
      missed.push(path)
    }
  }

  await invalidateNewsVariants(normalizedPaths)
  return {
    purged,
    missed
  }
}

/**
 * 清缓存结果对应的 HTTP 状态码。
 *
 * 未命中不是失败：清缓存是幂等操作，没有条目时目标状态（该路径没有陈旧缓存）已经达成。
 * 而未命中恰恰是最常见的正常情况 —— 新文章的详情页从没被访问过、进程刚重启、缓存刚过期。
 * 这里一度在全部未命中时返回 500，于是后端 revalidator 每次正常发布都记一条
 * revalidate_failed 告警；一条几乎总在响的告警等于没有告警。
 *
 * 200 = 全部清掉了；207 = 有路径当时无缓存可清，明细在响应体里。
 */
export function resolveRevalidateStatus(result: {
  purged: readonly string[]
  missed: readonly string[]
}) {
  return result.missed.length > 0 ? 207 : 200
}

export function resolveRevalidatePaths(body: unknown) {
  if (!body || typeof body !== 'object') {
    return []
  }

  const payload = body as { paths?: unknown; slug?: unknown }
  const paths = new Set<string>()

  if (Array.isArray(payload.paths)) {
    for (const path of payload.paths) {
      if (typeof path === 'string') {
        const normalized = normalizeRevalidatePath(path)
        if (normalized) {
          paths.add(normalized)
        }
      }
    }
  }

  if (typeof payload.slug === 'string' && payload.slug.trim()) {
    for (const path of getNewsRevalidatePaths(payload.slug)) {
      paths.add(path)
    }
  }

  return [...paths]
}
