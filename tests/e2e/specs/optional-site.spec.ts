// 【文件职责】启用内容模块时独立验证 SSR、SWR 和收录规则。
import { expect, test } from '../fixtures'
import { OPTIONAL_PAGES } from '../../../config/site'
import { APP_ORIGIN } from '../support'
if (OPTIONAL_PAGES.pricing)
  test('renders SSR pricing content fetched from the backend contract', async ({ page }) => {
    await page.goto('/pricing')

    await expect(page.getByText('Simple pricing')).toBeVisible()
    await expect(page.locator('.pricing-card')).toHaveCount(3)
    await expect(page.locator('.pricing-card--featured')).toHaveCount(1)
  })

if (OPTIONAL_PAGES.news)
  test('renders the SWR news list and article detail', async ({ page }) => {
    await page.goto('/news')
    await expect(page.getByText('Starter release')).toBeVisible()

    await page.goto('/news/starter-release')
    const articleLd = await page.locator('script[type="application/ld+json"]').first().textContent()

    expect(JSON.parse(articleLd || '{}')).toMatchObject({
      '@type': 'Article',
      headline: 'Starter release'
    })
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article')
  })

if (OPTIONAL_PAGES.news)
  test('paginates the news archive with crawlable server-rendered pages', async ({ page }) => {
    await page.goto('/news')

    // 按类名而不是文案定位：默认语言是 zh-CN，按 'Next' 选会在默认语言下找不到
    const nextLink = page.locator('.news-pagination__link--next')
    await expect(nextLink).toHaveAttribute('href', '/news/page/2')

    await nextLink.click()
    await expect(page).toHaveURL('/news/page/2')

    // 归档页是服务端渲染的：canonical 自指，且能被直接访问而不是只在客户端存在
    const response = await page.goto('/news/page/2')
    expect(response?.status()).toBe(200)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/news\/page\/2$/)
    await expect(page.locator('.news-pagination__link--prev')).toHaveAttribute('href', '/news')
  })

if (OPTIONAL_PAGES.news)
  test('sends the first archive page back to the news index', async ({ page }) => {
    // /news 与 /news/page/1 是同一份内容，两个都可达就会被当作重复内容收录
    await page.goto('/news/page/1')
    await expect(page).toHaveURL('/news')

    await page.goto('/en/news/page/1')
    await expect(page).toHaveURL('/en/news')
  })

if (OPTIONAL_PAGES.news)
  test('returns 404 for archive pages that do not exist', async ({ page, allowFailure }) => {
    allowFailure('/news/page/9999', 404)
    allowFailure('/news/page/abc', 404)

    // 夹到最近一页会让任意 /news/page/9999 都返回 200，等于制造无限份重复内容
    const beyondEnd = await page.goto('/news/page/9999')
    expect(beyondEnd?.status()).toBe(404)

    const malformed = await page.goto('/news/page/abc')
    expect(malformed?.status()).toBe(404)
  })

if (OPTIONAL_PAGES.pricing)
  test('redirects the default-language prefix to the unprefixed canonical path', async ({
    page
  }) => {
    const response = await page.goto('/zh/pricing')

    expect(new URL(page.url()).pathname).toBe('/pricing')
    expect(response?.status()).toBe(200)
  })

if (OPTIONAL_PAGES.about)
  test('strips a trailing slash on a prerendered route', async ({ page }) => {
    // 回归用例：/about 是 prerender 产物，Nitro 会把 /about/ 当静态资源直接命中，
    // 客户端 middleware 的规范化对首屏无效 —— 必须由 server/middleware/canonical-path.ts 兜住
    await page.goto('/about/')

    expect(new URL(page.url()).pathname).toBe('/about')
  })

if (OPTIONAL_PAGES.pricing)
  test('collapses a stacked trailing slash and locale prefix in one redirect', async ({ page }) => {
    await page.goto('/zh/pricing/')

    expect(new URL(page.url()).pathname).toBe('/pricing')
  })

test('only indexes valid news and pricing translations', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  if (OPTIONAL_PAGES.pricing) {
    expect(sitemap).toContain(`<loc>${APP_ORIGIN}/pricing</loc>`)
    expect(sitemap).toContain(`<loc>${APP_ORIGIN}/en/pricing</loc>`)
  } else expect(sitemap).not.toContain('/pricing')
  if (OPTIONAL_PAGES.news)
    // 新闻 slug 来自桩后端，证明 sitemap 真的走了动态拉取而不是 fallback
    expect(sitemap).toContain('/news/deployment-guide')
  else expect(sitemap).not.toContain('/news')
  expect(sitemap).not.toContain('/kr/news')
  expect(sitemap).not.toContain('/kr/pricing')
})

for (const [pageName, enabled] of Object.entries(OPTIONAL_PAGES)) {
  if (!enabled)
    test('does not ship links or a route for ' + pageName, async ({ request }) => {
      const response = await request.get('/' + pageName)
      expect(response.status()).toBe(404)
      const home = await (await request.get('/')).text()
      expect(home).not.toContain('href="/' + pageName + '"')
    })
}
