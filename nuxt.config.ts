/*
  【文件职责】
    Nuxt 主配置：modules、runtimeConfig（服务端 revalidateSecret + public）、
    routeRules（prerender/SWR/CSR）、CSP headers、nitro.storage（SWR 缓存驱动）、vite manualChunks。
    routeRules 数据来自 config/routes.ts 单一来源；缓存驱动来自 config/cache.ts；
    日志级别由 NUXT_LOG_LEVEL 在运行时读取，见 config/observability.ts。

  【架构位置】
    根配置 — 构建与 SSR/CSR 策略入口。

  【主要导出 / 路由】
    defineNuxtConfig default export

  【依赖关系】
    - 依赖：config/routes.ts（prerenderRoutes、swrRouteRules、csrRouteRules）、
      config/cache.ts（resolveCacheStorage → nitro.storage）
    - 被引用：Nuxt CLI、Docker build、tests/nuxt/smoke、tests/unit/build-config.test.ts

  【渲染 / 数据】
    prerender / SWR 3600s / 产品区 ssr:false；/** CSP 含 script-src（启用 analytics 需放宽）。
    css 挂载 ~/assets/styles/main.scss；vite 向 SFC 注入 tokens/_variables.scss。

  【边界与注意】
    测试环境追加 @nuxt/test-utils/module；修改 routeRules 须同步 config/routes 与单测。
*/
import { defineNuxtConfig } from 'nuxt/config'
import { enabledPageFile, csrRouteRules, prerenderRoutes, swrRouteRules } from './config/routes'
import { resolveCacheStorage } from './config/cache'

const enableDevTools =
  process.env.NUXT_DEVTOOLS === 'true' && process.env.NODE_ENV === 'development'
const isTest = process.env.NODE_ENV === 'test' || process.env.VITEST

const resolveVendorChunk = (id: string) => {
  if (!id.includes('node_modules')) {
    return undefined
  }

  if (id.includes('ant-design-vue') || id.includes('@ant-design/icons-vue')) {
    return 'vendor-ant-design'
  }

  if (
    id.includes('/vue/') ||
    id.includes('/@vue/') ||
    id.includes('/pinia/') ||
    id.includes('/vue-router/')
  ) {
    return 'vendor-vue'
  }

  return undefined
}

// 预渲染时写入 HTML 的公开地址。运行时单独覆盖 public 不能更新已生成的文件。
const renderedUrls = {
  // 必须带 /api/v1：后端已下线无版本别名，兜底值少了版本段的话，
  // 没配 NUXT_PUBLIC_API_BASE 的运行方式（裸 node .output/server/index.mjs、
  // vitest 的 nuxt 环境）会对每个业务请求拿到 404。
  // tests/unit/api-contract.test.ts 拿 spec 里的前缀比对这个字面量。
  apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:2027/api/v1',
  siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000'
}

export default defineNuxtConfig({
  hooks: {
    'pages:extend'(pages) {
      // 同时过滤嵌套文件路由，防止关闭列表后详情仍可直达。
      function filter(routes: typeof pages) {
        for (let i = routes.length - 1; i >= 0; i--) {
          const page = routes[i]!
          if (page.file && !enabledPageFile(page.file)) routes.splice(i, 1)
          else if (page.children) filter(page.children)
        }
      }
      filter(pages)
    }
  },
  compatibilityDate: '2026-07-04',
  devtools: { enabled: enableDevTools },
  modules: [
    '@pinia/nuxt',
    '@ant-design-vue/nuxt',
    ...(isTest ? ['@nuxt/test-utils/module'] : []),
    '@nuxt/eslint'
  ],
  components: [{ path: '~/components', pathPrefix: false }],
  css: ['~/assets/styles/main.scss'],
  vite: {
    // DevTools 的虚拟入口在启动后才引入此模块，会触发 Vite 重载并中断入口脚本。
    ...(enableDevTools ? { optimizeDeps: { include: ['@vue/devtools-core'] } } : {}),
    build: {
      // 沿用全局单块 JS 预算，实际产物由构建测试校验。
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        output: {
          manualChunks: resolveVendorChunk
        }
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: '@use "~/assets/styles/tokens/variables" as *;'
        }
      }
    }
  },
  runtimeConfig: {
    renderedUrls,
    revalidateSecret: process.env.NUXT_REVALIDATE_SECRET || '',
    public: {
      appEnv: process.env.NUXT_PUBLIC_APP_ENV || 'development',
      ...renderedUrls,
      googleSiteVerification: process.env.NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '',
      baiduSiteVerification: process.env.NUXT_PUBLIC_BAIDU_SITE_VERIFICATION || '',
      analyticsEnabled: process.env.NUXT_PUBLIC_ANALYTICS_ENABLED === 'true',
      analyticsScriptSrc: process.env.NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC || '',
      analyticsDeferMs: (() => {
        const parsed = Number(process.env.NUXT_PUBLIC_ANALYTICS_DEFER_MS)
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 3000
      })(),
      // 默认开启：上报走第一方 /api/telemetry/errors，不引入第三方服务，
      // CSP 的 connect-src 'self' 已覆盖。显式设为 'false' 可关闭。
      errorReportingEnabled: process.env.NUXT_PUBLIC_ERROR_REPORTING_ENABLED !== 'false'
    }
  },
  antd: {
    extractStyle: true
  },
  nitro: {
    // SWR 页面缓存的存储驱动。默认进程内存 —— 单进程部署够用，
    // 但横向扩容后 POST /api/revalidate 只会清掉收到请求的那个进程。
    // 见 config/cache.ts 与 docs-site/deployment/overview.md。
    storage: resolveCacheStorage(),
    prerender: {
      // 预渲染产物写成 about.html 而不是 about/index.html。
      // 这不是排版偏好，是尾斜杠 canonical 的前提：Nitro 把静态资源中间件注册在
      // 用户中间件之前，只要 /about/ 能命中目录索引 about/index.html，请求就在
      // server/middleware/canonical-path.ts 之前被短路，301 永远不会发生，
      // /about 与 /about/ 变成两个都返回 200 的重复 URL。
      // 关掉目录索引后 /about/ 不再命中静态资源，才会落到中间件被规范化。
      autoSubfolderIndex: false
    }
  },
  typescript: {
    strict: true,
    typeCheck: true
  },
  // 按路由区分渲染策略：
  // - 未单独配置的路由：默认 SSR
  // - prerenderRoutes：构建时生成静态 HTML
  // - swrRouteRules：SSR 结果缓存，并通过 stale-while-revalidate 后台刷新
  // - csrRouteRules：登录后的产品区仅客户端渲染，适合编辑器、账户中心等强交互页面
  // CSP 保留 script-src 'unsafe-inline' 是 prerender/SWR 缓存策略下的显式约束：
  // app/app.vue 的 theme-init 和 Nuxt runtime config 都会生成可执行内联脚本。
  // nonce 需要每个响应唯一，会和缓存 HTML 冲突；若要移除 unsafe-inline，需单独实现构建期 hash 注入。

  routeRules: {
    ...Object.fromEntries(prerenderRoutes.map((route) => [route, { prerender: true }])),
    ...Object.fromEntries(swrRouteRules.map((route) => [route, { swr: 3600 }])),
    ...Object.fromEntries(
      csrRouteRules.map((route) => [
        route,
        { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow' } }
      ])
    ),
    // 全局安全响应头同时作用于 Nuxt/Nitro 页面与 server API。
    '/**': {
      headers: {
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'content-security-policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http://localhost:* http://127.0.0.1:*; media-src 'self' https: http://localhost:* http://127.0.0.1:* blob:; font-src 'self' data:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      }
    }
  }
})
