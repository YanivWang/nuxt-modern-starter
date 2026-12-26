// 【文件职责】示例配置可在本地构建，生产探针必须拒绝占位地址和未满足的模块依赖。
import { describe, expect, it } from 'vitest'
import { readinessIssues } from '../../server/utils/readiness'
const live = {
  appEnv: 'production',
  siteUrl: 'https://portal.acme.internal',
  apiBase: 'https://service.acme.internal/api/v1',
  analyticsEnabled: false,
  analyticsScriptSrc: ''
}
describe('readiness', () => {
  it('checks production URLs without sending requests or disclosing values', () => {
    for (const host of [
      'example.com',
      'api.example.org',
      '127.0.0.1',
      'localhost',
      '[::1]',
      'preview.invalid',
      'example.com.'
    ]) {
      expect(
        readinessIssues(
          { ...live, siteUrl: 'https://' + host, apiBase: 'https://' + host + '/api/v1' },
          '',
          live,
          false
        )
      ).toEqual(['NUXT_PUBLIC_SITE_URL', 'NUXT_PUBLIC_API_BASE'])
    }
    for (const apiBase of [
      '',
      'invalid',
      'http://backend.acme.internal/api/v1',
      'https://api.acme.internal/api',
      'https://api.acme.internal/api/v1?query=x',
      'https://user:pass@host/api/v1'
    ]) {
      expect(readinessIssues({ ...live, apiBase }, '', live, false)).toEqual([
        'NUXT_PUBLIC_API_BASE'
      ])
    }
    expect(readinessIssues(live, '', live, false)).toEqual([])
  })
  it('requires credentials and URLs only for enabled production modules', () => {
    const enabled = { ...live, analyticsEnabled: true }
    expect(readinessIssues(enabled, 'replace_me', live, true)).toEqual([
      'NUXT_PUBLIC_ANALYTICS_SCRIPT_SRC',
      'NUXT_REVALIDATE_SECRET'
    ])
    expect(
      readinessIssues(
        { ...enabled, analyticsScriptSrc: 'https://metrics.acme.internal/app.js' },
        'injected-value',
        live,
        true
      )
    ).toEqual([])
  })
  it('allows HTTP development and rejects missing local endpoints', () => {
    const local = {
      ...live,
      appEnv: 'development',
      siteUrl: 'http://localhost:3000',
      apiBase: 'http://localhost:2027/api/v1'
    }
    expect(readinessIssues(local, '', live, true)).toEqual([])
    expect(readinessIssues({ ...local, apiBase: '', siteUrl: '' }, '', live, false)).toHaveLength(2)
  })
})

it('keeps the production probe unready if runtime overrides disagree with rendered HTML', () => {
  expect(
    readinessIssues(
      live,
      '',
      { siteUrl: 'https://example.com', apiBase: 'https://api.example.com/api/v1' },
      false
    )
  ).toEqual(['NUXT_PUBLIC_SITE_URL', 'NUXT_PUBLIC_API_BASE'])
})
