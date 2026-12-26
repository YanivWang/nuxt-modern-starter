// 【文件职责】提供账户和可选内容桩。独立启动时仅开放测试配置指定的接口。
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const PORT = Number(process.env.STUB_API_PORT || 2127)

/** 与后端 API_VERSION_PREFIX 一致；无版本别名已下线，这里也不提供 */
const API_PREFIX = '/api/v1'

const ACCESS_TOKEN = 'e2e-access-token'
const REFRESH_TOKEN = 'e2e-refresh-token'
const VALID_USER = { username: 'alice', password: 'correct-horse' }

/**
 * 真实后端的 /login 与 /refresh 一定带这两个有效期字段（秒）。
 * 桩少返回它们，前端就会在一份现实中不存在的响应上被验证。
 */
const tokenPair = (id = 1) => ({
  accessToken: id === 1 ? ACCESS_TOKEN : ACCESS_TOKEN + '-' + id,
  refreshToken: id === 1 ? REFRESH_TOKEN : REFRESH_TOKEN + '-' + id,
  accessTokenExpiresIn: 900,
  refreshTokenExpiresIn: 2_592_000
})

/** 与后端 UserProfile 契约同形：未填写的列一律归一化成 null，字段本身始终存在 */
const userProfile = {
  id: 1,
  userId: 1,
  nickname: 'Alice',
  avatar: null,
  gender: null,
  birthday: null,
  bio: null,
  address: null,
  company: 'Acme',
  jobTitle: null,
  isMarried: null,
  mom: null,
  father: null,
  university: null,
  createdAt: '2026-07-09T00:00:00.000Z',
  updatedAt: '2026-07-09T00:00:00.000Z'
}

const DEFAULT_PAGE_LIMIT = 20
const MAX_PAGE_LIMIT = 100

/**
 * 非法取值按后端的方式**拒绝**，而不是静默钳制。
 *
 * 后端的 paginationQuerySchema 用 Zod 的 min/max 校验，limit=0 或 limit=500 直接 400。
 * 桩这边如果悄悄改成 20 或 100，前端写出越界请求时 E2E 依然全绿，
 * 而真实后端会 400 —— 桩比后端宽容，就等于给了一份现实中不存在的保证。
 * 返回 null 表示参数非法，由调用方回 400。
 */
const parsePagination = (searchParams) => {
  const parse = (name, fallback) => {
    const raw = searchParams.get(name)
    if (raw === null || raw === '') return fallback
    const value = Number(raw)
    return Number.isInteger(value) ? value : null
  }

  const limit = parse('limit', DEFAULT_PAGE_LIMIT)
  const offset = parse('offset', 0)

  if (limit === null || limit < 1 || limit > MAX_PAGE_LIMIT) return null
  if (offset === null || offset < 0) return null

  return { limit, offset }
}

const envelope = (data, code = 200, message = 'ok') => ({ code, message, data })

const send = (res, status, payload) => {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    // 前端与桩后端跨端口，CSR 请求需要 CORS
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization,content-type,accept-language,x-request-id',
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS'
  })
  res.end(body)
}

// 业务 code 401（而非 HTTP 401）：前端的 refresh 重试链对两者一视同仁，
// 这里用业务 code 顺带验证 assertApiSuccess 的信封校验路径。
const unauthorized = (res) => send(res, 200, envelope(null, 401, 'Unauthorized'))

const readBody = (req) =>
  new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        resolve({})
      }
    })
  })

const seedAccounts = () => [{ ...VALID_USER, profile: { ...userProfile }, ...tokenPair() }]
let accounts = seedAccounts()
const accountFor = (req) =>
  accounts.find((a) => req.headers.authorization === 'Bearer ' + a.accessToken)
const isAuthorized = (req) => Boolean(accountFor(req))

/**
 * 新闻桩数据。
 *
 * 条数刻意超过一页（前端 NEWS_PAGE_SIZE = 20），否则 /news/page/2 这类归档页
 * 在 E2E 里根本不存在，翻页链路等于没被覆盖。
 * 前两篇保持固定 slug 与标题，既有用例按它们断言。
 */
const newsArticles = [
  {
    slug: 'starter-release',
    title: 'Starter release',
    description: 'The first public build of the starter.',
    publishedAt: '2026-07-25T00:00:00.000Z'
  },
  {
    slug: 'deployment-guide',
    title: 'Deployment guide',
    description: 'Docker, Compose and Nginx samples.',
    publishedAt: '2026-07-24T00:00:00.000Z'
  },
  // 补足到 23 篇：第 1 页 20 篇、第 2 页 3 篇，两页都有内容可断言。
  ...Array.from({ length: 21 }, (_, index) => {
    const ordinal = index + 1
    return {
      slug: `archive-note-${ordinal}`,
      title: `Archive note ${ordinal}`,
      description: `Filler article ${ordinal} used to exercise news pagination.`,
      // 日期递减，与后端 publishedAt DESC 的排序一致
      publishedAt: `2026-07-${String(23 - index).padStart(2, '0')}T00:00:00.000Z`
    }
  })
]

const pricingPage = {
  eyebrow: 'Pricing',
  title: 'Simple pricing',
  lead: 'Start free, upgrade when the product needs it.',
  note: 'Prices exclude tax.',
  plans: [
    {
      key: 'starter',
      featured: false,
      ctaPath: '/sign-up',
      name: 'Starter',
      badge: '',
      price: '$0',
      period: '/mo',
      description: 'For evaluating the foundation.',
      cta: 'Get started',
      features: ['Public site', 'SEO', 'i18n']
    },
    {
      key: 'growth',
      featured: true,
      ctaPath: '/sign-up',
      name: 'Growth',
      badge: 'Popular',
      price: '$29',
      period: '/mo',
      description: 'For a shipping product team.',
      cta: 'Start trial',
      features: ['Workspace', 'Profile', 'Support']
    },
    {
      key: 'custom',
      featured: false,
      ctaPath: '/help',
      name: 'Custom',
      badge: '',
      price: 'Talk to us',
      period: '',
      description: 'For bespoke deployments.',
      cta: 'Contact',
      features: ['Dedicated support']
    }
  ],
  includes: {
    eyebrow: 'Included',
    title: 'Every plan includes',
    items: ['SSR + prerender + SWR', 'Bearer auth', 'Docker samples']
  }
}

/**
 * 每条路由用 contract 标注它实现的是契约里的哪个端点（去掉 /api/v1 前缀）。
 * tests/unit/stub-api-contract.test.ts 据此反查：新增桩路由却没给它写契约用例时直接失败，
 * 否则桩可以悄悄多出一条谁也没校验过的响应。
 */
const routes = [
  {
    contract: null,
    method: 'GET',
    match: (p) => p === '/__ready',
    handle: (_req, res) => send(res, 200, { ready: true })
  },
  {
    // 桩自己的测试夹具，真实后端没有；contract 为 null 表示不参与契约校验
    contract: null,
    method: 'POST',
    match: (p) => p === '/__reset',
    handle: async (req, res) => {
      await readBody(req)
      resetStubState()
      send(res, 200, envelope(null))
    }
  },
  {
    contract: 'POST /login',
    method: 'POST',
    match: (p) => p === '/login',
    handle: async (req, res) => {
      const body = await readBody(req)

      const account = accounts.find(
        (a) => a.username === body.username && a.password === body.password
      )
      if (!account) {
        return send(res, 200, envelope(null, 401, 'Invalid username or password'))
      }

      if (process.env.E2E_AUTH_LATENCY === '1') await delay(690)
      send(res, 200, envelope(tokenPair(account.profile.id)))
    }
  },
  {
    contract: 'POST /register',
    method: 'POST',
    match: (p) => p === '/register',
    handle: async (req, res) => {
      const { username, password } = await readBody(req)
      if (!accounts.some((a) => a.username === username)) {
        const id = accounts.length + 1
        accounts.push({
          username,
          password,
          profile: { ...userProfile, id, userId: id, nickname: null, company: null },
          ...tokenPair(id)
        })
      }
      send(res, 200, envelope(null))
    }
  },
  {
    contract: 'POST /refresh',
    method: 'POST',
    match: (p) => p === '/refresh',
    handle: async (req, res) => {
      const body = await readBody(req)

      const account = accounts.find((a) => a.refreshToken === body.refreshToken)
      if (!account) {
        return send(res, 200, envelope(null, 401, 'Unauthorized'))
      }

      send(res, 200, envelope(tokenPair(account.profile.id)))
    }
  },
  {
    contract: 'POST /logout',
    method: 'POST',
    match: (p) => p === '/logout',
    handle: (_req, res) => send(res, 200, envelope(null))
  },
  {
    contract: 'GET /me',
    method: 'GET',
    match: (p) => p === '/me',
    handle: (req, res) =>
      isAuthorized(req)
        ? send(
            res,
            200,
            // 后端 /me 不返回 roles / permissions，前端由 normalizeAuthUser 兜底成空数组。
            // 桩若发出它们，等于在一份现实中不存在的响应上验证角色链路。
            envelope({
              user: {
                id: accountFor(req).profile.id,
                username: accountFor(req).username,
                nickname: accountFor(req).profile.nickname,
                avatar: null
              }
            })
          )
        : unauthorized(res)
  },
  {
    contract: 'PATCH /me/profile',
    method: 'PATCH',
    match: (p) => p === '/me/profile',
    handle: async (req, res) => {
      const account = accountFor(req)
      if (!account) return unauthorized(res)
      const body = await readBody(req)
      if (
        !body ||
        Object.keys(body).length !== 1 ||
        (body.nickname !== null &&
          (typeof body.nickname !== 'string' || body.nickname.trim().length > 100))
      ) {
        return send(res, 400, envelope(null, 400, 'Invalid nickname'))
      }
      account.profile.nickname = body.nickname?.trim() || null
      send(res, 200, envelope({ profile: account.profile }))
    }
  },
  {
    contract: 'GET /me/profile',
    method: 'GET',
    match: (p) => p === '/me/profile',
    handle: (req, res) =>
      isAuthorized(req)
        ? send(res, 200, envelope({ profile: accountFor(req).profile }))
        : unauthorized(res)
  },
  {
    contract: 'GET /content/news',
    method: 'GET',
    match: (p) => p === '/content/news',
    handle: (_req, res, { searchParams }) => {
      const page = parsePagination(searchParams)

      if (!page) {
        return send(res, 400, envelope(null, 400, 'limit 或 offset 不合法'))
      }

      const { limit, offset } = page
      // 与后端一致按 publishedAt DESC 排序后再切片，否则翻页会重复或漏项
      const ordered = [...newsArticles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      const rows = ordered.slice(offset, offset + limit)

      send(
        res,
        200,
        envelope({
          articles: rows,
          pagination: {
            total: ordered.length,
            limit,
            offset,
            hasMore: offset + rows.length < ordered.length
          }
        })
      )
    }
  },
  {
    contract: 'GET /content/news/{slug}',
    method: 'GET',
    match: (p) => /^\/content\/news\/[^/]+$/.test(p),
    handle: (_req, res, { pathname }) => {
      const slug = pathname.split('/').pop()
      const article = newsArticles.find((item) => item.slug === slug)

      return article
        ? send(res, 200, envelope({ article: { ...article, body: ['First paragraph.'] } }))
        : send(res, 200, envelope(null, 404, 'Article not found'))
    }
  },
  {
    contract: 'GET /content/pricing',
    method: 'GET',
    match: (p) => p === '/content/pricing',
    handle: (_req, res) => send(res, 200, envelope({ pricing: pricingPage }))
  }
]

/** 路由表：供契约测试反查覆盖面。 */
export const stubRoutes = routes

/** 重置进程内内存状态；POST /__reset 与单测共用同一份逻辑。 */
export const resetStubState = () => {
  accounts = seedAccounts()
}

/**
 * 只建服务器、不监听：契约单测用 listen(0) 拿一个空闲端口，
 * 不去抢开发机上可能已被占用的固定端口。
 */
export const createStubApiServer = ({ news = true, pricing = true } = {}) =>
  createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      return send(res, 204, null)
    }

    // 只用于解析 pathname / query，host 部分不参与任何判定
    const { pathname, searchParams } = new URL(req.url, 'http://stub.invalid')

    // 前缀不匹配直接 404：这正是真实后端下线 /api 别名后的行为，
    // 前端一旦把 base 写回旧前缀，E2E 必须立刻红，而不是照常通过。
    if (pathname !== API_PREFIX && !pathname.startsWith(`${API_PREFIX}/`)) {
      return send(res, 200, envelope(null, 404, `No stub route for ${req.method} ${pathname}`))
    }

    const apiPath = pathname.slice(API_PREFIX.length) || '/'
    const route = routes.find((item) => item.method === req.method && item.match(apiPath))

    const disabled =
      (!news && apiPath.startsWith('/content/news')) || (!pricing && apiPath === '/content/pricing')
    if (!route || disabled) {
      if (runAsScript) {
        console.error('Unexpected API request', req.method, apiPath)
        return send(res, 500, envelope(null, 500, 'Unexpected API request'))
      }
      return send(res, 200, envelope(null, 404, `No stub route for ${req.method} ${apiPath}`))
    }

    await route.handle(req, res, { pathname: apiPath, searchParams })
  })

// 只有被 node 直接运行时才监听。被 import 时监听会让单测一加载就占住 2127，
// 而那个端口此刻可能正被另一轮 E2E 用着。
const runAsScript =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (runAsScript) {
  createStubApiServer({
    news: process.env.E2E_NEWS === '1',
    pricing: process.env.E2E_PRICING === '1'
  }).listen(PORT, '127.0.0.1', () => {
    console.log(`[stub-api] listening on http://127.0.0.1:${PORT}`)
  })
}
