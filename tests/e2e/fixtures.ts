// 【文件职责】默认监听所有标签页。只有故障用例声明的具体地址和返回码可以放行。
import { test as base, expect } from '@playwright/test'
import { APP_ORIGIN, STUB_API_ORIGIN } from './support'
export { expect }

export const test = base.extend<{ allowFailure: (path: string, status: number) => void }>({
  allowFailure: [
    async ({ context }, use) => {
      const problems: string[] = []
      const allowed = new Set<string>()
      const expected = (url: string, status: number) =>
        allowed.has(status + ' ' + new URL(url).pathname)
      const local = (url: string) =>
        url.startsWith(APP_ORIGIN + '/') || url.startsWith(STUB_API_ORIGIN + '/')
      context.on('weberror', (event) => problems.push('pageerror ' + event.error().message))
      context.on('console', (message) => {
        if (message.type() !== 'error') return
        const status = message.text().match(/^Failed to load resource: .*?(\d{3})/)
        const url = message.location().url
        if (status && url && expected(url, Number(status[1]))) return
        problems.push('console ' + message.text() + ' ' + url)
      })
      context.on('request', (request) => {
        if (request.url() === APP_ORIGIN + '/api/telemetry/errors')
          problems.push('unexpected telemetry')
      })
      context.on('response', (response) => {
        if (
          local(response.url()) &&
          response.status() >= 500 &&
          !expected(response.url(), response.status())
        )
          problems.push('unexpected ' + response.status() + ' ' + response.url())
      })
      context.on('requestfailed', (request) => {
        if (local(request.url()) && request.failure()?.errorText !== 'net::ERR_ABORTED')
          problems.push('failed ' + request.url() + ' ' + request.failure()?.errorText)
      })
      await use((path, status) => {
        allowed.add(status + ' ' + path)
      })
      expect(problems, 'Unannounced browser failures').toEqual([])
    },
    { auto: true }
  ]
})
