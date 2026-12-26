/*
  【文件职责】
    单测：SWR 缓存失效路径解析、路径白名单、缓存清除结果与 revalidate 鉴权工具。

  【架构位置】
    tests/unit — server/utils/revalidate.ts 纯函数。
*/
import './support/stub-nuxt-fetch'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchNewsSlugs, resetNewsSlugsCacheForTests } from '../../server/utils/seo'
import { SUPPORTED_LOCALES } from '../../config/site'
import {
  buildRouteCacheKey,
  getNewsRevalidatePaths,
  isRevalidatablePath,
  purgeRouteCaches,
  resolveRevalidatePaths,
  resolveRevalidateStatus
} from '../../server/utils/revalidate'
import {
  consumeRevalidateRateLimit,
  isAuthorizedRevalidateSecret,
  resetRevalidateRateLimitForTests
} from '../../server/api/revalidate.post'
// 这一组固定打开可选页面，关闭组合由 site-policy 和独立构建覆盖。
vi.mock('../../config/site', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../config/site')>()),
  ACTIVE_LOCALES: (await importOriginal<typeof import('../../config/site')>()).SUPPORTED_LOCALES,
  OPTIONAL_PAGES: { news: true, help: true, pricing: true, about: true }
}))

const createCacheStorage = (items: Iterable<string>) => {
  const cacheKeys = new Set(items)

  return {
    hasItem: vi.fn(async (key: string) => cacheKeys.has(key)),
    removeItem: vi.fn(async (key: string) => {
      cacheKeys.delete(key)
    }),
    getKeys: async () => [...cacheKeys],
    keys: () => [...cacheKeys]
  }
}

describe('revalidate helpers', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    resetRevalidateRateLimitForTests()
  })

  // cache key 的正确性由 tests/unit/revalidate-nitro-contract.test.ts 对着 nitropack 真实算法断言，
  // 此处不再重复「前缀 + 幂等」这类与 Nitro 无关的弱断言。

  it('allows only configured SWR news routes to be revalidated', () => {
    expect(isRevalidatablePath('/news')).toBe(true)
    expect(isRevalidatablePath('/news/starter-release')).toBe(true)
    expect(isRevalidatablePath('/en/news/starter-release')).toBe(true)
    expect(isRevalidatablePath('/workspace')).toBe(false)
    expect(isRevalidatablePath('/account')).toBe(false)
  })

  it('expands slug into localized news paths', () => {
    const paths = getNewsRevalidatePaths('starter-release')

    expect(paths).toContain('/news')
    expect(paths).toContain('/news/starter-release')
    expect(paths).toContain('/en/news')
    expect(paths).toContain('/en/news/starter-release')
    expect(paths).toContain('/kr/news/starter-release')
    expect(paths).toHaveLength(SUPPORTED_LOCALES.length * 2)
  })

  it('resolves explicit paths and slug shortcuts from request body', () => {
    const resolved = resolveRevalidatePaths({
      paths: ['/news', '/en/news/foo'],
      slug: 'starter-release'
    })

    expect(resolved).toContain('/news')
    expect(resolved).toContain('/en/news/foo')
    expect(resolved).toContain('/news/starter-release')
    expect(resolved).toContain('/en/news/starter-release')
    expect(resolved).toHaveLength(SUPPORTED_LOCALES.length * 2 + 1)
  })

  it('treats a cache miss as success, not as a failed revalidation', () => {
    // 清缓存是幂等的：没有条目时目标状态已经达成。而「全部未命中」恰恰是最常见的正常情况——
    // 新文章详情页从没被访问过、进程刚重启、缓存刚过期。
    // 这里一度返回 500，于是后端每次正常发布都记一条 revalidate_failed 告警，
    // 一条几乎总在响的告警等于没有告警。
    expect(resolveRevalidateStatus({ purged: ['/news'], missed: [] })).toBe(200)
    expect(resolveRevalidateStatus({ purged: ['/news'], missed: ['/en/news'] })).toBe(207)
    expect(resolveRevalidateStatus({ purged: [], missed: ['/news', '/en/news'] })).toBe(207)
  })

  it('invalidates warm alias, archive and sitemap with the API callback paths', async () => {
    let loads = 0
    const fetch = vi.fn().mockImplementation(async () => ({
      code: 200,
      data: {
        articles: [{ slug: ++loads === 1 ? 'old' : 'new' }],
        pagination: { total: 1, hasMore: false }
      }
    }))
    vi.stubGlobal('$fetch', fetch)
    resetNewsSlugsCacheForTests()
    const paths = ['/news', '/news/old', '/en/news', '/en/news/old']
    const untouched = buildRouteCacheKey('/other')
    const store = createCacheStorage(
      [...paths, '/news/page/2', '/en/news/page/20', '/de/news', '/de/news/old']
        .flatMap((path) =>
          [path, path + '/_payload.json'].flatMap((url) => {
            const key = buildRouteCacheKey(url)
            return [key, key.replace(/\.json$/, ':HEAD.json')]
          })
        )
        .concat(untouched)
    )
    vi.stubGlobal('useStorage', () => store)
    expect((await fetchNewsSlugs('local')).slugs).toEqual(['old'])
    await purgeRouteCaches(resolveRevalidatePaths({ paths }))
    expect(store.keys()).toEqual([untouched])
    expect((await fetchNewsSlugs('local')).slugs).toEqual(['new'])
    resetNewsSlugsCacheForTests()
  })
  it('counts a payload-only cache hit even before the HTML route is visited', async () => {
    const path = '/news/only-data'
    const storage = createCacheStorage([buildRouteCacheKey(path + '/_payload.json')])
    vi.stubGlobal('useStorage', () => storage)
    await expect(purgeRouteCaches([path])).resolves.toEqual({ purged: [path], missed: [] })
    expect(storage.keys()).toEqual([])
  })

  it('reports purged and missed cache paths explicitly', async () => {
    const existingPath = '/news/starter-release'
    const missedPath = '/news/missing'
    const storage = createCacheStorage([buildRouteCacheKey(existingPath)])

    vi.stubGlobal(
      'useStorage',
      vi.fn(() => storage)
    )

    await expect(purgeRouteCaches([existingPath, missedPath])).resolves.toEqual({
      purged: [existingPath],
      missed: [missedPath]
    })
    expect(storage.keys()).toEqual([])
  })

  it('compares revalidate secrets through fixed-length digests', () => {
    expect(isAuthorizedRevalidateSecret('secret', 'secret')).toBe(true)
    expect(isAuthorizedRevalidateSecret('wrong', 'secret')).toBe(false)
    expect(isAuthorizedRevalidateSecret('short', 'much-longer-secret')).toBe(false)
  })

  it('limits revalidate attempts per source key', () => {
    for (let index = 0; index < 10; index += 1) {
      expect(consumeRevalidateRateLimit('127.0.0.1', 1_000)).toBe(true)
    }

    expect(consumeRevalidateRateLimit('127.0.0.1', 1_000)).toBe(false)
    expect(consumeRevalidateRateLimit('127.0.0.1', 61_001)).toBe(true)
  })
})
