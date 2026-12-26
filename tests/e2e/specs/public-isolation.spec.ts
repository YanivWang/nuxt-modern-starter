// 【文件职责】交替预热两位测试用户和访客的 SSR 页面及其外置数据。
import { expect, test } from '../fixtures'
import { APP_ORIGIN, CREDENTIALS, STUB_API_ORIGIN, resetStub, waitForHydration } from '../support'
import { AUTH_COOKIE_KEYS } from '../../../config/auth'
import { OPTIONAL_PAGES } from '../../../config/site'

test('keeps authenticated fields out of public HTML and extracted payloads in either order', async ({
  page,
  request,
  context
}) => {
  await resetStub(request)
  const other = { username: 'second-private-user', password: 'second-pass-123' }
  expect(
    (await (await request.post(STUB_API_ORIGIN + '/register', { data: other })).json()).code
  ).toBe(200)
  const paths = OPTIONAL_PAGES.news
    ? ['/', '/news', '/news/page/2', '/news/starter-release']
    : ['/', '/en']
  const privateData =
    /e2e-(access|refresh)-token|Alice|second-private-user|Quarterly plan|private-session-/i
  for (const [index, user] of [CREDENTIALS, other, null].entries()) {
    await context.clearCookies()
    if (user) {
      const result = await (await request.post(STUB_API_ORIGIN + '/login', { data: user })).json()
      expect(result.code).toBe(200)
      const { accessToken, refreshToken } = result.data
      await context.addCookies([
        { name: AUTH_COOKIE_KEYS.accessToken, value: accessToken, url: APP_ORIGIN },
        { name: AUTH_COOKIE_KEYS.refreshToken, value: refreshToken, url: APP_ORIGIN },
        { name: AUTH_COOKIE_KEYS.sessionId, value: 'private-session-' + index, url: APP_ORIGIN }
      ])
      await page.goto('/account')
      await expect(page.locator('.account-settings')).toContainText(user.username)
    }
    for (const path of paths) {
      const dataPath = path.replace(/\/$/, '') + '/_payload.json'
      for (const resource of index === 1 ? [dataPath, path] : [path, dataPath]) {
        const response = await context.request.get(APP_ORIGIN + resource)
        expect(response.status(), resource).toBe(200)
        expect(response.headers()['content-type']).toContain(
          resource === dataPath ? 'json' : 'html'
        )
        const body = await response.text()
        expect(body, resource).not.toMatch(privateData)
        if (path === '/news' || path === '/news/starter-release')
          expect(body).toContain('Starter release')
      }
    }
    await page.goto(OPTIONAL_PAGES.news ? '/news' : '/')
    await waitForHydration(page)
    if (OPTIONAL_PAGES.news) {
      await page.locator('a[href="/news/starter-release"]').first().click()
      await expect(page).toHaveURL(/\/news\/starter-release$/)
      await expect(page.locator('main')).toContainText('Starter release')
    }
    await page.reload()
    await waitForHydration(page)
    await expect(page.locator('main')).not.toContainText(privateData)
  }
})

if (OPTIONAL_PAGES.news)
  test('reports a missing article as 404 on the server and on a payload request', async ({
    request
  }) => {
    for (const suffix of ['', '/_payload.json']) {
      const res = await request.get(APP_ORIGIN + '/news/not-published' + suffix)
      expect(res.status()).toBe(404)
    }
  })
