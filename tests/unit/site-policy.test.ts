// 【文件职责】将 16 种模块组合与导航、产品鉴权及实际源码对照。
import './support/stub-nuxt-fetch'
import { readFileSync, readdirSync } from 'node:fs'
import { fetchNewsSlugs, buildRobotsTxt } from '../../server/utils/seo'
import { getNewsRevalidatePaths } from '../../server/utils/revalidate'
import { describe, it, expect, vi } from 'vitest'
import {
  enabledRules,
  publicLocalizedPaths,
  swrRouteRules,
  activeRules,
  navigationFor,
  resolveRule,
  localesFor,
  canonicalRequestPath,
  enabledPageFile
} from '../../config/routes'
import { OPTIONAL_PAGES, CONTENT_LOCALES, LOGIN_DESTINATION } from '../../config/site'
import { resolveLocaleRouteDecision } from '../../app/middleware/locale.global'
describe('publishing rules', () => {
  it('has no orphan links for any combination', () => {
    for (let mask = 0; mask < 16; mask++) {
      const options = {
        news: !!(mask & 1),
        help: !!(mask & 2),
        about: !!(mask & 4),
        pricing: !!(mask & 8)
      }
      const rules = enabledRules(options)
      expect(
        navigationFor(options)
          .map((i) => i.path)
          .sort()
      ).toEqual(
        [
          '/',
          ...Object.keys(options)
            .filter((k) => options[k as keyof typeof options])
            .map((k) => '/' + k)
        ].sort()
      )
      for (const item of navigationFor(options))
        expect(resolveRule(item.path, rules)?.indexed).toBe(true)
    }
    expect(enabledPageFile('app/pages/[[language]]/news/[slug].vue')).toBe(OPTIONAL_PAGES.news)
    expect(localesFor('/news/example')).toEqual(CONTENT_LOCALES)
    expect(localesFor('/pricing')).not.toContain('ko-KR')
  })
  it('respects segment boundaries and verifies actual authentication declarations', () => {
    const fixture = activeRules.map((r) => (r.path === '/account' ? { ...r, children: true } : r))
    expect(resolveRule('/account/security', fixture)?.authenticated).toBe(true)
    expect(resolveRule('/accounting', fixture)).toBeUndefined()
    expect(resolveRule(LOGIN_DESTINATION)?.authenticated).toBe(true)
    const pages = readdirSync('app/pages', { recursive: true, encoding: 'utf8' }).filter(
      (path) => path.endsWith('.vue') && !path.startsWith('[[language]]/')
    )
    const found = new Set<string>()
    for (const path of pages) {
      const url = '/' + path.replace(/(?:\/index)?\.vue$/, '').replace(/\[[^\]]+\]/g, 'sample')
      const rule = resolveRule(url)
      expect(rule, path).toMatchObject({
        authenticated: true,
        indexed: false,
        language: 'neutral',
        render: 'csr'
      })
      found.add(rule!.path)
      const page = readFileSync('app/pages/' + path, 'utf8').replace(
        /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
        ''
      )
      expect(page, path).toMatch(/definePageMeta\(\s*\{[^}]*middleware:\s*['"]auth['"]/)
      const seo = page
      expect(seo, path).toMatch(/noindex:\s*true/)
    }
    expect([...found].sort()).toEqual(
      activeRules
        .filter((rule) => rule.module === 'product')
        .map((rule) => rule.path)
        .sort()
    )
  })
  it('shares canonical paths between direct and in-app visits', () => {
    const path = '/en/news/page/1'
    const canonical = canonicalRequestPath(path)
    expect(canonical).toBe(OPTIONAL_PAGES.news ? '/en/news' : null)
    const decision = resolveLocaleRouteDecision(path)
    if (canonical) expect(decision).toMatchObject({ type: 'redirect', path: canonical })
    else expect(decision.type).not.toBe('redirect')
  })
})

it('does not publish retired routes or request disabled content', async () => {
  const paths = publicLocalizedPaths()
  for (const path of ['/workspace/templates', '/docs/new', '/docs/1']) {
    expect(resolveRule(path)).toBeUndefined()
    expect(paths).not.toContain(path)
  }
  expect(buildRobotsTxt('https://example.com')).not.toContain('Disallow: /docs/')
  for (const [name, enabled] of Object.entries(OPTIONAL_PAGES)) {
    expect(paths.includes('/' + name)).toBe(enabled)
  }
  if (!OPTIONAL_PAGES.news) {
    const fetchMock = vi.fn()
    vi.stubGlobal('$fetch', fetchMock)
    try {
      expect(swrRouteRules).toEqual([])
      expect(getNewsRevalidatePaths('example')).toEqual([])
      expect(await fetchNewsSlugs('https://example.com/api/v1')).toEqual({ slugs: [], total: 0 })
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  }
})
