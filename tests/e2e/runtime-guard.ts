// 【文件职责】按用例跟踪本地浏览器请求，等待收尾，并逐次消费明确声明的故障。
import type { BrowserContext, Request, Frame } from '@playwright/test'

export type AllowFailure = (path: string, status: number, method?: string) => void

export function watchRequests(context: BrowserContext, app: string, api: string) {
  const problems: string[] = []
  const rules: { origin: string; path: string; status: number; method: string; used: boolean }[] =
    []
  const allowedLogs: string[] = []
  const resourceErrors: string[] = []
  const local = (url: string) => url.startsWith(app + '/') || url.startsWith(api + '/')
  const pending = new Map<Request, Frame | undefined>()
  // Chromium 切换文档时可能不再上报旧文档预取的完成事件。只释放该帧旧静态资源的等待，
  // 不释放业务 API，后续 response、requestfailed 和 console 事件仍全部核对。
  context.on('page', (page) => {
    page.on('framenavigated', (frame) => {
      for (const [request, owner] of pending) {
        if (owner === frame) pending.delete(request)
      }
    })
  })
  const allow: AllowFailure = (path, status, method = 'GET') => {
    const url = new URL(path, path.startsWith('/api/v1/') ? api : app)
    if (!local(url.href)) throw new Error('Expected a local failure')
    rules.push({ origin: url.origin, path: url.pathname, status, method, used: false })
  }
  context.on('weberror', (event) => problems.push('pageerror ' + event.error().message))
  context.on('console', (message) => {
    if (message.type() !== 'error') return
    const status = message.text().match(/^Failed to load resource: .*?(\d{3})/)
    const url = message.location().url
    if (status && url) resourceErrors.push(status[1] + ' ' + url)
    else problems.push('console ' + message.text() + ' ' + url)
  })
  context.on('request', (request) => {
    if (!local(request.url())) return
    if (new URL(request.url()).pathname === '/api/telemetry/errors')
      problems.push('unexpected telemetry')
    if (['document', 'fetch', 'xhr', 'script', 'stylesheet'].includes(request.resourceType())) {
      const path = new URL(request.url()).pathname
      const asset =
        request.url().startsWith(app + '/') &&
        (path.startsWith('/_nuxt/') || path.endsWith('/_payload.json'))
      pending.set(request, asset && !request.serviceWorker() ? request.frame() : undefined)
    }
  })
  context.on('response', (response) => {
    const raw = response.url(),
      status = response.status()
    if (!local(raw) || status < 400) return
    const url = new URL(raw)
    const method = response.request().method()
    const rule = rules.find(
      (r) =>
        !r.used &&
        r.origin === url.origin &&
        r.path === url.pathname &&
        r.status === status &&
        r.method === method
    )
    if (rule) {
      rule.used = true
      allowedLogs.push(status + ' ' + raw)
    } else if (status >= 500 || rules.some((r) => r.path === url.pathname && r.status === status))
      problems.push('unexpected ' + status + ' ' + method + ' ' + raw)
  })
  context.on('requestfinished', (request) => pending.delete(request))
  context.on('requestfailed', (request) => {
    pending.delete(request)
    if (!local(request.url())) return
    const failure = request.failure()?.errorText
    // 唯一自动豁免是浏览器中断的文档导航。业务 fetch 和 XHR 不能据此消失。
    if (
      failure === 'net::ERR_ABORTED' &&
      request.isNavigationRequest() &&
      request.resourceType() === 'document'
    )
      return
    problems.push('failed ' + request.method() + ' ' + request.url() + ' ' + failure)
  })
  async function finish() {
    const deadline = Date.now() + 5000
    do {
      await new Promise((resolve) => setTimeout(resolve, 50))
    } while (pending.size && Date.now() < deadline)
    for (const request of pending.keys()) problems.push('unfinished ' + request.url())
    for (const rule of rules)
      if (!rule.used) problems.push('unused ' + rule.method + ' ' + rule.path + ' ' + rule.status)
    for (const key of resourceErrors) {
      const index = allowedLogs.indexOf(key)
      if (index < 0) problems.push('console ' + key)
      else allowedLogs.splice(index, 1)
    }
    return problems
  }
  return { allow, finish }
}
