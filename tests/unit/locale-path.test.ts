/*
  【文件职责】
    单测：localizedPath、getSwitchLanguageUrl 公开页前缀与产品 path 语言中性。

  【架构位置】
    tests/unit — config/routes + i18n helper。

  【主要导出 / 路由】
    describe locale path utilities

  【依赖关系】
    - 依赖：config/routes.ts、i18n/index.ts
    - mock：无

  【渲染 / 数据】
    无

  【边界与注意】
    不覆盖 useLocalePath composable；不测 middleware 301。
*/
import { describe, expect, it, vi } from 'vitest'
import { createSwitchLocalePath } from '../../app/composables/useLocalePath'
import { localizedPath } from '../../config/routes'
import { getSwitchLanguageUrl, relativeLangPath } from '../../i18n'
// 这一组固定打开可选页面，关闭组合由 site-policy 和独立构建覆盖。
vi.mock('../../config/site', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../config/site')>()),
  OPTIONAL_PAGES: { news: true, help: true, pricing: true, about: true }
}))

describe('locale path utilities', () => {
  it('keeps default language without prefix', () => {
    expect(localizedPath('/', 'zh-CN')).toBe('/')
    expect(localizedPath('/pricing', 'zh-CN')).toBe('/pricing')
  })

  it('adds prefix for non-default language', () => {
    expect(localizedPath('/', 'en-US')).toBe('/en')
    expect(localizedPath('/pricing', 'en-US')).toBe('/en/pricing')
  })

  it('does not add language prefixes to authenticated product paths', () => {
    expect(localizedPath('/workspace', 'en-US')).toBe('/workspace')
    expect(localizedPath('/account', 'en-US')).toBe('/account')
    expect(localizedPath('/account', 'en-US')).toBe('/account')
  })

  it('keeps relative path when switching language', () => {
    expect(relativeLangPath('/en/news/starter-release')).toBe('/news/starter-release')
    expect(getSwitchLanguageUrl('/en/pricing', 'zh-CN', '?plan=growth#faq')).toBe(
      '/pricing?plan=growth#faq'
    )
    expect(getSwitchLanguageUrl('https://example.com/en/pricing?plan=growth#faq', 'zh-CN')).toBe(
      '/pricing?plan=growth#faq'
    )
    expect(getSwitchLanguageUrl('/pricing', 'en-US')).toBe('/en/pricing')
    expect(getSwitchLanguageUrl('/workspace', 'en-US')).toBe('/workspace')
    expect(getSwitchLanguageUrl('/en/workspace', 'zh-CN')).toBe('/workspace')
  })

  it('preserves the route fullPath query string and hash when switching language', () => {
    expect(createSwitchLocalePath('/en/pricing?tag=a&tag=b&empty=&flag#faq', 'zh-CN')).toBe(
      '/pricing?tag=a&tag=b&empty=&flag#faq'
    )
  })
})
