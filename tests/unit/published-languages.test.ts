// 【文件职责】独立于母版默认值，验证两种语言和英文默认语言的实际加载。
import { it, vi, expect } from 'vitest'
import { createAppI18n, localeFromPrefix } from '../../i18n'
import { localizedPath, seoLocale, resolveRule } from '../../config/routes'
import english from '../../i18n/en-US'
vi.mock('../../config/site', async (load) => ({
  ...(await load<typeof import('../../config/site')>()),
  DEFAULT_LOCALE: 'en-US',
  ACTIVE_LOCALES: ['en-US', 'zh-CN']
}))
it('resolves the configured default messages and excludes unpublished locale prefixes', async () => {
  const { i18n, loadLocaleMessages } = createAppI18n()
  await loadLocaleMessages('en-US')
  expect(i18n.global.t('common.retry')).toBe(english.common.retry)
  expect(localeFromPrefix('fr')).toBeUndefined()
  expect(seoLocale('/help', 'zh-HK')).toBe('zh-CN')
  expect(seoLocale('/news', 'fr-FR')).toBe('en-US')
  expect(seoLocale('/news', 'en-US')).toBe('en-US')
  expect(resolveRule('account')?.authenticated).toBe(true)
  expect(localizedPath('/sign-in', 'en-US')).toBe('/sign-in')
  expect(localizedPath('/sign-in', 'zh-CN')).toBe('/zh/sign-in')
})
