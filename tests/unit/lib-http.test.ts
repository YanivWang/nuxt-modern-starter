/*
  【文件职责】
    单测：app/lib/http 信封校验、401 判定、Bearer header、401 重试一次、header 脱敏。

  【架构位置】
    tests/unit — 纯 lib，mock fetcher。

  【主要导出 / 路由】
    describe lib/http

  【依赖关系】
    - 依赖：app/lib/http/*
    - mock：fetcher vi.fn、onUnauthorized

  【渲染 / 数据】
    无

  【边界与注意】
    不覆盖真实网络；401 重试仅断言调用一次 refresh 回调。
*/
import { describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  createApiError,
  assertApiSuccess,
  failureMessageKey,
  getApiErrorMessage,
  isUnauthorizedError,
  normalizeApiError,
  throwPublicPageError,
  resolveUpstreamPageStatus
} from '../../app/lib/http/error'
import { createApiClient } from '../../app/lib/http/client'
import { createBearerHeaders, sanitizeHeaders } from '../../app/lib/http/headers'

describe('lib/http', () => {
  it.each([undefined, 123])(
    'combines the final timeout %s with caller cancellation',
    async (timeout) => {
      const deadline = new AbortController()
      const clock = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
      try {
        const caller = new AbortController()
        const fetcher = vi.fn().mockResolvedValue({ code: 200, message: 'ok', data: null })
        const client = createApiClient({ baseURL: '/api', fetcher })
        await client.request('/login', { signal: caller.signal, ...(timeout && { timeout }) })
        expect(clock).toHaveBeenCalledWith(timeout ?? 15000)
        const signal = fetcher.mock.calls[0]![1].signal
        expect(signal.aborted).toBe(false)
        deadline.abort(new DOMException('timeout', 'TimeoutError'))
        expect(signal.aborted).toBe(true)
        expect(caller.signal.aborted).toBe(false)
        const second = new AbortController()
        clock.mockReturnValue(second.signal)
        await client.request('/profile', { signal: caller.signal })
        caller.abort()
        expect(fetcher.mock.calls[1]![1].signal.aborted).toBe(true)
        expect(second.signal.aborted).toBe(false)
      } finally {
        clock.mockRestore()
      }
    }
  )
  it('creates bearer headers and redacts sensitive headers for logs', () => {
    const headers = createBearerHeaders('access-token', {
      cookie: 'sid=secret',
      'x-request-id': 'req_1'
    })

    expect(headers.get('authorization')).toBe('Bearer access-token')
    expect(headers.get('cookie')).toBe('sid=secret')

    expect(sanitizeHeaders(headers)).toEqual({
      authorization: '[redacted]',
      cookie: '[redacted]',
      'x-request-id': 'req_1'
    })
  })

  it('uses ApiError as the only error model outside the HTTP boundary', () => {
    const error = createApiError({ statusCode: 503, message: 'Unavailable' })

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      statusCode: 503,
      message: 'Unavailable'
    })
    expect(getApiErrorMessage(error, 'default')).toBe('Unavailable')
    expect(getApiErrorMessage({ data: { message: 'legacy shape' } }, 'default')).toBe('default')
    expect(isUnauthorizedError(createApiError({ statusCode: 401 }))).toBe(true)
    expect(isUnauthorizedError({ response: { status: 401 } })).toBe(false)
  })

  it('normalizes backend HTTP failures once at the HTTP boundary', () => {
    const cause = {
      response: {
        status: 503,
        statusText: 'Service Unavailable',
        _data: { code: 503, message: 'Backend unavailable', data: null }
      }
    }
    const error = normalizeApiError(cause)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ statusCode: 503, message: 'Backend unavailable' })
    expect(error.cause).toBe(cause)
  })

  it('throws when the API envelope reports a non-200 business code', () => {
    expect(() =>
      assertApiSuccess({
        code: 422,
        message: 'Validation failed',
        data: null
      })
    ).toThrow(
      expect.objectContaining({
        statusCode: 422,
        message: 'Validation failed'
      })
    )
  })

  it('rejects non-200 API envelopes from typed fetch clients', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      code: 500,
      message: 'Server error',
      data: null
    })
    const client = createApiClient({
      baseURL: 'https://api.example.com',
      fetcher
    })

    await expect(client.request('/me/profile')).rejects.toMatchObject({
      statusCode: 500,
      message: 'Server error'
    })
  })

  it('rejects responses that do not use the standard API envelope', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      id: 'legacy_raw_payload'
    })
    const client = createApiClient({
      baseURL: 'https://api.example.com',
      fetcher
    })

    await expect(client.request('/legacy')).rejects.toMatchObject({
      statusCode: 500,
      message: 'Invalid API response envelope'
    })
  })

  it('creates typed fetch clients with default baseURL and headers', async () => {
    const fetcher = vi.fn().mockResolvedValue({ code: 200, message: 'ok', data: { id: 'doc_1' } })
    const client = createApiClient({
      baseURL: 'https://api.example.com',
      headers: { 'x-request-id': 'req_1' },
      fetcher
    })

    await expect(client.request('/documents/doc_1')).resolves.toEqual({
      code: 200,
      message: 'ok',
      data: { id: 'doc_1' }
    })
    expect(fetcher).toHaveBeenCalledWith(
      '/documents/doc_1',
      expect.objectContaining({
        baseURL: 'https://api.example.com',
        method: 'GET',
        headers: expect.any(Headers)
      })
    )
    expect(fetcher.mock.calls[0][1].headers.get('x-request-id')).toBe('req_1')
  })

  it('invokes unauthorized handler once before retrying a failed request', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce({ response: { status: 401 } })
      .mockResolvedValueOnce({ code: 200, message: 'ok', data: { saved: true } })
    const onUnauthorized = vi.fn().mockResolvedValue({ authorization: 'Bearer next-token' })
    const client = createApiClient({
      baseURL: 'https://api.example.com',
      fetcher,
      onUnauthorized
    })

    await expect(client.request('/documents/doc_1', { method: 'PATCH' })).resolves.toEqual({
      code: 200,
      message: 'ok',
      data: { saved: true }
    })

    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[1][1].headers.get('authorization')).toBe('Bearer next-token')
  })

  it('uses the same 401 retry path for a failed business envelope', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ code: 401, message: 'Session expired', data: null })
      .mockResolvedValueOnce({ code: 200, message: 'ok', data: { saved: true } })
    const onUnauthorized = vi.fn().mockResolvedValue({ authorization: 'Bearer next-token' })
    const client = createApiClient({
      baseURL: 'https://api.example.com',
      fetcher,
      onUnauthorized
    })

    await expect(client.request('/documents/doc_1')).resolves.toEqual({
      code: 200,
      message: 'ok',
      data: { saved: true }
    })
    expect(onUnauthorized).toHaveBeenCalledOnce()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

describe('resolveUpstreamPageStatus', () => {
  it.each([
    [404, 404],
    [401, 503],
    [500, 503]
  ])('only exposes a safe public status for upstream %i', (statusCode, expected) => {
    const upstream = createApiError({
      statusCode,
      message: 'internal-only',
      cause: { request: 'private-endpoint' }
    })
    try {
      throwPublicPageError(upstream)
    } catch (error) {
      expect(error).toMatchObject({ statusCode: expected })
      expect(JSON.stringify(error)).not.toMatch(/internal-only|private-endpoint/)
      return
    }
    expect.fail('expected a page error')
  })
  it('keeps a genuine 404 as 404', () => {
    expect(resolveUpstreamPageStatus(createApiError({ statusCode: 404 }))).toBe(404)
    // useAsyncData 会把原始错误包一层，真实状态码在 cause 上
    expect(resolveUpstreamPageStatus({ cause: createApiError({ statusCode: 404 }) })).toBe(404)
  })

  it('reports a backend outage as 503 instead of 404', () => {
    // 404 对搜索引擎是「永久没有了，删掉」，503 才是「稍后再来」。
    // 后端抖一下就把有效内容 URL 报成 404，等于主动请求把它们移出索引。
    for (const statusCode of [500, 502, 503, 429]) {
      expect(resolveUpstreamPageStatus(createApiError({ statusCode }))).toBe(503)
    }

    // 传输层失败没有响应可读，同样归到「暂时不可用」
    expect(resolveUpstreamPageStatus(new Error('Failed to fetch'))).toBe(503)
    expect(resolveUpstreamPageStatus(null)).toBe(503)
    expect(resolveUpstreamPageStatus(undefined)).toBe(503)
  })
})

it('maps normalized and wrapped failures to translated recovery messages', () => {
  for (const [status, key] of [
    [403, 'error.forbidden'],
    [404, 'error.title'],
    [429, 'common.rateLimit'],
    [408, 'common.timeout'],
    [504, 'common.timeout'],
    [503, 'common.loadFailed']
  ] as const) {
    expect(failureMessageKey({ cause: { statusCode: status } })).toBe(key)
  }
  expect(failureMessageKey(normalizeApiError(new DOMException('slow', 'TimeoutError')))).toBe(
    'common.timeout'
  )
})
