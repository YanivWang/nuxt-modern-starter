/*
  【文件职责】
    营销归因参数持久化：从 URL query 捕获 utm_* / gclid 等，localStorage last-touch 按 key 合并。
    纯客户端能力：本模块只负责采集与保存，不往任何请求里注入字段。

  【架构位置】
    共享层 — app/utils，被 app/plugins/attribution.client.ts、app/stores/auth.ts 消费。

  【主要导出 / 路由】
    saveAttributionParams、getAttributionParams、clearAttributionParams、
    ATTRIBUTION_STORAGE_KEY、ATTRIBUTION_TTL、ATTRIBUTION_KEY_PATTERNS

  【依赖关系】
    - 依赖：config/site.ts（PROJECT_ID）；浏览器 localStorage（client-only）
    - 被引用：app/plugins/attribution.client.ts、app/stores/auth.ts

  【渲染 / 数据】
    仅客户端；SSR 时 read/write 均为 no-op；无渠道 key 时不写 storage。

  【边界与注意】
    last-touch 按 key：本次 query 中的 key 覆盖 storage 同 key，其他 key 保留。
    修改 ATTRIBUTION_KEY_PATTERNS 需同步 tests/unit/attribution-params.test.ts。

    归因只留在浏览器里。此前 registerApi 会把这些字段合并进注册请求 body，
    但它们既不在 OpenAPI 的 /register 请求体里、后端也不消费，是一条从未接通的暗管。
    要做服务端归因，应当新建带契约与存储的独立功能，不要再从这里往请求里塞字段。
*/
import { PROJECT_ID } from '../../config/site'
export const ATTRIBUTION_STORAGE_KEY =
  PROJECT_ID === 'nuxt-modern-starter' ? 'attribution_params' : PROJECT_ID + '-attribution'
export const ATTRIBUTION_TTL = 7 * 24 * 60 * 60 * 1000

/** 精确匹配或正则；任意命中即视为渠道参数 */
export const ATTRIBUTION_KEY_PATTERNS: Array<string | RegExp> = [
  /^utm_/,
  'bd_vid',
  'clickid',
  'gclid',
  'msclkid',
  'fbclid',
  'ttclid'
]

const isAttributionKey = (key: string) =>
  ATTRIBUTION_KEY_PATTERNS.some((pattern) =>
    typeof pattern === 'string' ? pattern === key : pattern.test(key)
  )

const normalizeQueryValue = (value: unknown): string | null => {
  if (typeof value === 'string') {
    return value
  }

  if (Array.isArray(value)) {
    const first = value[0]
    return typeof first === 'string' ? first : null
  }

  return null
}

const readStoredParams = (): Record<string, string> => {
  if (import.meta.server) {
    return {}
  }

  try {
    const raw = localStorage.getItem(ATTRIBUTION_STORAGE_KEY)
    if (!raw) {
      return {}
    }

    const stored = JSON.parse(raw)
    if (!Number.isFinite(stored?.expiresAt) || stored.expiresAt <= Date.now()) {
      localStorage.removeItem(ATTRIBUTION_STORAGE_KEY)
      return {}
    }
    const parsed = stored.params as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    )
  } catch {
    return {}
  }
}

const writeStoredParams = (params: Record<string, string>) => {
  if (import.meta.server) {
    return
  }

  try {
    if (Object.keys(params).length === 0) {
      localStorage.removeItem(ATTRIBUTION_STORAGE_KEY)
      return
    }

    localStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify({ params, expiresAt: Date.now() + ATTRIBUTION_TTL })
    )
  } catch {
    return
  }
}

/** 从 query 提取渠道 key；按 key last-touch：本次 query 中的 key 覆盖 storage 同 key；无渠道 key 时不写 storage */
export const saveAttributionParams = (query: Record<string, unknown>): void => {
  const incoming: Record<string, string> = {}

  for (const [key, value] of Object.entries(query)) {
    if (!isAttributionKey(key)) {
      continue
    }

    const normalized = normalizeQueryValue(value)
    if (normalized !== null) {
      incoming[key] = normalized
    }
  }

  if (Object.keys(incoming).length === 0) {
    return
  }

  // last-touch 按 key 合并：incoming 覆盖同 key，保留 storage 中其他 key
  writeStoredParams({ ...readStoredParams(), ...incoming })
}

export const getAttributionParams = (): Record<string, string> => readStoredParams()

export const clearAttributionParams = () => writeStoredParams({})
