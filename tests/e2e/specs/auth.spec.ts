/*
  【文件职责】
    E2E：鉴权闭环 —— 受保护路由拦截、登录跳转、会话恢复、退出，以及产品 URL 的语言中性 301。

  【架构位置】
    tests/e2e/specs — Playwright，对 .output preview 服务运行。

  【依赖关系】
    - 依赖：app/middleware/auth.ts、app/stores/auth.ts、app/utils/safe-redirect.ts
    - mock：tests/e2e/stub-api 提供 /login、/me

  【边界与注意】
    产品区是 CSR（ssr: false），首屏是空壳 + 客户端鉴权，因此断言必须等客户端跳转完成，
    不能只看首个响应的状态码。
*/
import { expect, test } from '../fixtures'
import {
  APP_ORIGIN,
  STUB_API_ORIGIN,
  CREDENTIALS,
  resetStub,
  signIn,
  signInToWorkspace,
  waitForHydration
} from '../support'

test.describe('authentication', () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request)
  })

  test('renews a session in a mounted nickname editor and commits once', async ({ page }) => {
    await page.clock.install()
    const calls: string[] = []
    page.on('request', (r) => {
      if (r.url().endsWith('/refresh') || r.method() === 'PATCH') calls.push(r.method())
    })
    await signIn(page, '/sign-in?redirect=/account')
    await page.getByTestId('edit').click()
    await page.locator('.account-settings input').fill('Still here')
    await page.clock.fastForward(901000)
    await page.getByTestId('save').click()
    await expect(page.locator('.user-account-menu__trigger')).toHaveAttribute(
      'aria-label',
      'Still here'
    )
    expect(calls).toEqual(['POST', 'PATCH'])
  })
  test('a fresh signup action still works after login in another tab', async ({
    page,
    context
  }) => {
    await page.goto('/sign-up')
    await waitForHydration(page)
    const other = await context.newPage()
    await signInToWorkspace(other)
    await page.bringToFront()
    await page.locator('input[autocomplete=username]').fill('another-user')
    for (const input of await page.locator('input[autocomplete=new-password]').all())
      await input.fill(CREDENTIALS.password)
    const result = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/register')
    )
    await page.locator('form button[type=submit]').click()
    expect((await result).status()).toBe(200)
    await expect(page).toHaveURL(/sign-in.*username=another-user/)
  })
  test('translates a login rate limit', async ({ page, allowFailure }) => {
    allowFailure('/api/v1/login', 429, 'POST')
    await page.route('**/api/v1/login', (route) =>
      route.fulfill({ status: 429, json: { code: 429, message: 'Too many requests', data: null } })
    )
    await signIn(page)
    await expect(page.locator('.ant-message')).toContainText('请求过于频繁')
  })
  test('preserves a deep link through registration and persists a nickname independently of credentials', async ({
    page
  }) => {
    const target = '/account?tab=profile#name'
    await page.goto(target)
    const switchForm = () => page.locator('.auth-card__footer a').click()
    await switchForm()
    await expect(page.locator('input[autocomplete="new-password"]')).toHaveCount(2)
    await switchForm()
    await expect(page.locator('input[autocomplete="current-password"]')).toBeVisible()
    await switchForm()
    await expect(page.locator('input[autocomplete="new-password"]')).toHaveCount(2)
    const username = page.locator('input[autocomplete="username"]')
    await username.fill('newuser')
    for (const field of await page.locator('input[autocomplete="new-password"]').all())
      await field.fill(CREDENTIALS.password)
    const submit = () => page.locator('form button[type="submit"]').click()
    await submit()
    await expect(page).toHaveURL(/\/sign-in\?/)
    await expect(username).toHaveValue('newuser')
    await page.locator('input[autocomplete="current-password"]').fill(CREDENTIALS.password)
    await submit()
    await expect(page).toHaveURL(APP_ORIGIN + target)
    await page.getByTestId('edit').click()
    await page.locator('.account-settings input').fill('  Nora  ')
    await page.getByTestId('save').click()
    await expect(page.locator('.account-settings')).toContainText('Nora')
    await expect(page.locator('.user-account-menu__trigger')).toHaveAttribute('aria-label', 'Nora')
    await page.reload()
    await expect(page.locator('.account-settings')).toContainText('Nora')
    await page.locator('.account-settings__logout').click()
    await expect(page).toHaveURL(APP_ORIGIN + '/')
    await signIn(page, '/sign-in?redirect=/account')
    await expect(page.locator('.account-settings')).toContainText('Alice')
    await expect(page.locator('.account-settings')).not.toContainText('Nora')
  })
  test('sends an anonymous visitor from a protected route to sign-in with a redirect back', async ({
    page
  }) => {
    await page.goto('/workspace')

    await expect(page).toHaveURL(`${APP_ORIGIN}/sign-in?redirect=/workspace`)
  })

  test('signs in and lands on the workspace', async ({ page }) => {
    await signIn(page)

    await expect(page).toHaveURL(/\/workspace$/)
    await expect(page.locator('.user-account-menu__trigger')).toHaveAttribute('aria-label', 'Alice')
  })

  test('returns to the originally requested route after signing in', async ({ page }) => {
    await page.goto('/account')
    await expect(page).toHaveURL(/\/sign-in\?redirect=/)

    await page.locator('input[autocomplete="username"]').fill(CREDENTIALS.username)
    await page.locator('input[autocomplete="current-password"]').fill(CREDENTIALS.password)
    await page.locator('form button[type="submit"]').click()

    await expect(page).toHaveURL(/\/account$/)
  })

  test('refuses an off-site redirect target', async ({ page }) => {
    await signIn(page, '/sign-in?redirect=https%3A%2F%2Fevil.example.com')

    // 开放重定向必须被 resolveSafeRedirectPath 挡掉并回退到默认目标
    await expect(page).toHaveURL(`${APP_ORIGIN}/workspace`)
  })

  test('rejects bad credentials without creating a session', async ({ page }) => {
    const login = page.waitForResponse(
      (res) => res.request().method() === 'POST' && res.url() === STUB_API_ORIGIN + '/login'
    )
    await signIn(page, '/sign-in', 'wrong')
    expect((await (await login).json()).code).toBe(401)
    await expect(page).toHaveURL(/\/sign-in/)
    await page.goto('/workspace')
    await expect(page).toHaveURL(/\/sign-in\?redirect=/)
  })

  test(
    'restores the session across a full page reload',
    { tag: '@auth-latency' },
    async ({ page }) => {
      await signInToWorkspace(page)

      // 令牌只存在 cookie 里，重载后由 auth.client.ts 的 bootstrap 恢复
      await page.reload()
      await expect(page).toHaveURL(/\/workspace$/)
      await expect(page.locator('.user-account-menu__trigger')).toHaveAttribute(
        'aria-label',
        'Alice'
      )
    }
  )

  test(
    'redirects localized product URLs to the language-neutral canonical path',
    { tag: '@auth-latency' },
    async ({ page }) => {
      await signInToWorkspace(page)
      await page.goto('/en/workspace')

      await expect(page).toHaveURL(`${APP_ORIGIN}/workspace`)
    }
  )

  test(
    'keeps the public header anonymous for cache safety while signed in',
    { tag: '@auth-latency' },
    async ({ page }) => {
      await signInToWorkspace(page)
      await page.goto('/')

      // 客户端渲染后应显示进入工作台的 CTA
      await expect(page.locator('.app-header__workspace')).toBeVisible()

      // 但服务端返回的 HTML（缓存的那一份）必须是匿名形态
      const html = await (await page.request.get('/')).text()
      expect(html).toContain('app-header__sign-in')
      expect(html).not.toContain('app-header__workspace')
    }
  )

  test(
    'signs out from the user menu and returns to the public home page',
    { tag: '@auth-latency' },
    async ({ page }) => {
      await signInToWorkspace(page)
      await page.goto('/account')

      await waitForHydration(page)
      await page.locator('.user-account-menu__trigger').click()
      // 账户页正文里也有一个「退出登录」按钮，必须限定在用户菜单内，否则命中两个元素
      await page
        .locator('.user-account-menu__flyout')
        .getByText(/退出登录|Sign out/i)
        .click()

      await expect(page).toHaveURL(`${APP_ORIGIN}/`)
      await page.goto('/workspace')
      await expect(page).toHaveURL(/\/sign-in\?redirect=/)
    }
  )
})

for (const width of [1440, 1024, 390]) {
  test(`registration, keyboard navigation and account logout at ${width}px`, async ({
    page,
    request
  }) => {
    await resetStub(request)
    await page.setViewportSize({ width, height: 840 })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const prefix = width === 1024 ? '/de' : ''
    await page.goto(prefix || '/')
    await waitForHydration(page)
    await expect(page.locator('.app-header__sign-in').first()).toBeAttached()
    await page.goto(prefix + '/sign-up')
    await waitForHydration(page)
    await page.locator('input[autocomplete="username"]').fill(CREDENTIALS.username)
    for (const input of await page.locator('input[autocomplete="new-password"]').all()) {
      await input.fill(CREDENTIALS.password)
    }
    await page.locator('form button[type="submit"]').press('Enter')
    await expect(page).toHaveURL(/sign-in\?username=alice/)
    await expect(page.locator('input[autocomplete="username"]')).toHaveValue('alice')
    await page.locator('input[autocomplete="current-password"]').fill(CREDENTIALS.password)
    await page.locator('form button[type="submit"]').press('Enter')
    await expect(page).toHaveURL(/\/workspace$/)
    const menu = page.locator('.user-account-menu__trigger')
    await menu.press('Enter')
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
    await menu.press('Enter')
    await expect(menu).toBeFocused()
    await menu.press('Enter')
    await page.locator('.user-account-menu__item--link').press('Enter')
    await expect(page).toHaveURL(/\/account$/)
    await expect(page.locator('.account-settings')).toContainText('alice')
    if (width === 390) await page.addStyleTag({ content: 'html { zoom: 1.25; }' })
    const editName = page.getByTestId('edit')
    await editName.press('Enter')
    const field = page.locator('.account-settings input')
    await expect(field).toBeFocused()
    await field.fill('Adele')
    await field.press('Escape')
    await expect(editName).toBeFocused()
    await editName.press('Enter')
    await field.fill('Adele')
    await field.press('Enter')
    await expect(menu).toHaveAttribute('aria-label', 'Adele')
    await expect(editName).toBeFocused()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    ).toBe(true)
    const logout = page.locator('.account-settings__logout')
    await logout.scrollIntoViewIfNeeded()
    await expect(logout).toBeInViewport()
    await logout.press('Enter')
    await expect(page).toHaveURL(APP_ORIGIN + (prefix || '/'))
    await expect(page.locator('.app-header__workspace')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
const ok = (data: unknown) => ({ json: { code: 200, message: 'ok', data } })
const rotated = {
  accessToken: 'rotated-access',
  refreshToken: 'rotated-refresh',
  accessTokenExpiresIn: 900,
  refreshTokenExpiresIn: 2592000
}

test.describe('session boundaries', () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request)
  })

  test(
    'two tabs rotate once and both keep the same signed-in identity',
    { tag: '@auth-latency' },
    async ({ context, page }) => {
      await signInToWorkspace(page)
      const second = await context.newPage()
      const before = (await context.cookies()).find((c) => c.name.endsWith('-session-id'))?.value
      expect(before).toBeTruthy()
      expect(await page.evaluate(() => !!navigator.locks)).toBe(true)
      let seen = 0
      let release!: () => void
      const both = new Promise<void>((resolve) => {
        release = resolve
      })
      await context.route('**/api/v1/me', async (route) => {
        if (route.request().headers().authorization === 'Bearer ' + rotated.accessToken) {
          await route.fulfill(
            ok({ user: { id: 1, username: 'alice', nickname: 'Alice', avatar: null } })
          )
          return
        }
        if (++seen === 2) release()
        await both
        await route.fulfill({ json: { code: 401, message: 'expired', data: null } })
      })
      await context.route('**/api/v1/me/profile', (route) => route.fulfill(ok({ profile: null })))
      let rotations = 0
      await context.route('**/api/v1/refresh', async (route) => {
        rotations++
        await route.fulfill(ok(rotated))
      })
      await Promise.all([page.goto('/account'), second.goto('/account')])
      for (const tab of [page, second]) {
        await expect(tab.locator('.user-account-menu__trigger')).toBeVisible()
        await expect(tab).toHaveURL(/\/account$/)
      }
      expect(seen).toBe(2)
      expect(rotations).toBe(1)
      const cookies = await context.cookies()
      expect(cookies.find((c) => c.name.endsWith('-refresh-token'))?.value).toBe(
        rotated.refreshToken
      )
      expect(cookies.find((c) => c.name.endsWith('-session-id'))?.value).toBe(before)
    }
  )

  test('a remote logout failure still returns home and explains the local sign-out', async ({
    page,
    allowFailure
  }) => {
    allowFailure('/api/v1/logout', 503, 'POST')
    await signInToWorkspace(page)
    await page.route('**/api/v1/logout', (route) =>
      route.fulfill({ status: 503, json: { code: 503, message: 'unavailable', data: null } })
    )
    await page.locator('.user-account-menu__trigger').click()
    await page
      .locator('.user-account-menu__flyout')
      .getByText(/退出登录|Sign out/i)
      .click()
    await expect(page).toHaveURL(APP_ORIGIN + '/')
    await expect(page.getByText(/已在本机退出|Signed out on this device/)).toBeVisible()
    await page.goto('/account')
    await expect(page).toHaveURL(/\/sign-in\?redirect=/)
  })
})

test('keeps the welcome workspace useful without product APIs', async ({ page, request }) => {
  await resetStub(request)
  await page.goto('/?utm_source=probe')
  await waitForHydration(page)
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('attribution')))
  ).toEqual([])
  await signIn(page)
  await expect(page.locator('.workspace-dashboard h2')).toBeVisible()
  await page.locator('.workspace-dashboard a[href="/account"]').click()
  await expect(page).toHaveURL(/\/account$/)
  for (const retired of ['/docs/new', '/workspace/templates'])
    expect((await request.get(retired)).status()).toBe(404)
})

for (const path of ['/sign-in?redirect=https%3A%2F%2Fevil.example.com', '/sign-up']) {
  test('protects early input until the form is mounted on ' + path, async ({ page }) => {
    let release!: () => void
    const paused = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/_nuxt/*.js', async (route) => {
      await paused
      await route.continue()
    })
    const username = page.locator('input[autocomplete="username"]')
    try {
      await page.goto(path, { waitUntil: 'commit' })
      await expect(username).toBeVisible()
      await expect(username).toBeDisabled()
      await expect(page.locator('input[type="password"]').first()).toBeDisabled()
      await expect(page.locator('form button[type="submit"]')).toBeDisabled()
    } finally {
      release()
    }
    await expect(username).toBeEnabled()
    await username.fill('firstinput')
    await page.locator('input[type="password"]').first().focus()
    await expect(username).toHaveValue('firstinput')
  })
}

test('wraps a long saved nickname inside the welcome card on mobile', async ({ page, request }) => {
  await resetStub(request)
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page)
  await page.locator('.workspace-dashboard a[href="/account"]').click()
  await page.getByTestId('edit').click()
  const field = page.locator('.account-settings input')
  const name = 'W'.repeat(64)
  await field.fill(name)
  await field.press('Enter')
  await expect(page.locator('.user-account-menu__trigger')).toHaveAttribute('aria-label', name)
  await page.goto('/workspace')
  const greeting = page.locator('.workspace-dashboard h2')
  await expect(greeting).toContainText(name)
  expect(await greeting.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
