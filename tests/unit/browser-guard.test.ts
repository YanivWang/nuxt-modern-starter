// 【文件职责】浏览器守卫反例。覆盖迟到响应、错误豁免范围、取消与用例结束。
import { EventEmitter } from 'node:events'
import { describe, it, expect } from 'vitest'
import type { BrowserContext } from '@playwright/test'
import { watchRequests } from '../e2e/runtime-guard'

const app = 'http://localhost:3000',
  api = 'http://localhost:3001'
function setup() {
  const context = new EventEmitter()
  const guard = watchRequests(context as unknown as BrowserContext, app, api)
  function start(origin = api, method = 'POST', navigation = false) {
    const r = {
      url: () => origin + '/api/v1/login',
      method: () => method,
      resourceType: () => (navigation ? 'document' : 'fetch'),
      isNavigationRequest: () => navigation,
      failure: () => ({ errorText: 'net::ERR_ABORTED' })
    }
    context.emit('request', r)
    return (status = 500) => {
      if (!status) {
        context.emit('requestfailed', r)
        return
      }
      context.emit('response', { url: r.url, request: () => r, status: () => status })
      context.emit('requestfinished', r)
    }
  }
  return { ...guard, start, context }
}
describe('browser request guard', () => {
  it('observes an unexpected 500 after the test body', async () => {
    const { start, context, finish } = setup()
    const page = new EventEmitter()
    context.emit('page', page)
    const frame = {}
    context.emit('request', {
      url: () => app + '/_nuxt/previous.js',
      resourceType: () => 'script',
      serviceWorker: () => null,
      frame: () => frame
    })
    setTimeout(start(), 100)
    page.emit('framenavigated', frame)
    expect(await finish()).toEqual([expect.stringContaining('unexpected 500')])
  })
  it('permits one matching request and rejects missing, repeated and mismatched failures', async () => {
    const { allow, start, finish } = setup()
    allow('/api/v1/login', 500, 'POST')
    allow('/api/v1/missing', 500)
    start(api, 'GET')()
    start(app)()
    start()()
    start()()
    const errors = await finish()
    expect(errors.filter((x) => x.includes('unexpected'))).toHaveLength(3)
    expect(errors).toContain('unused GET /api/v1/missing 500')
  })
  it('ignores a canceled document navigation but flags an aborted API request', async () => {
    const { start, finish } = setup()
    start(app, 'GET', true)(0)
    start()(0)
    expect(await finish()).toEqual([expect.stringContaining('failed POST')])
  })
  it('accepts the declared fault and its browser log', async () => {
    const { allow, start, context, finish } = setup()
    allow('/api/v1/login', 500, 'POST')
    start()()
    context.emit('console', {
      type: () => 'error',
      text: () => 'Failed to load resource: 500',
      location: () => ({ url: api + '/api/v1/login' })
    })
    expect(await finish()).toEqual([])
  })
})
