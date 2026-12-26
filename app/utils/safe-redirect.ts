/*
  【文件职责】
    登录 redirect 开放重定向防护：仅允许站内相对 path，拒绝 //、协议、反斜杠、控制字符与空白。
    resolveSafeRedirectPath 在非法 redirect 时回退 fallback。

  【架构位置】
    共享层 — app/utils，被 sign-in 页面消费。

  【主要导出 / 路由】
    isSafeRedirectPath、resolveSafeRedirectPath

  【依赖关系】
    - 依赖：无
    - 被引用：app/pages/[[language]]/sign-in.vue
      （app/middleware/auth.ts 只负责带上 ?redirect=，校验发生在 sign-in 页）

  【渲染 / 数据】
    无

  【边界与注意】
    修改规则需同步 tests/unit/safe-redirect.test.ts。
*/
const ENCODED_SLASH_OR_BACKSLASH_PATTERN = /%(?:25|2f|5c|3f|23)/i

const hasControlOrSpace = (path: string) => {
  for (const char of path) {
    const code = char.charCodeAt(0)
    if (code <= 0x1f || code === 0x7f || char.trim() === '') {
      return true
    }
  }

  return false
}

const getFirstPathSegment = (path: string) => {
  const pathOnly = path.split(/[?#]/, 1)[0] ?? ''
  const [, firstSegment = ''] = pathOnly.split('/')
  return firstSegment
}

// 仅允许站内相对 path；query/hash 可含冒号，path 首段不可含冒号，避免协议伪装。
export const isSafeRedirectPath = (path: string) => {
  if (!path.startsWith('/') || path[1] === '/' || path[1] === '\\') {
    return false
  }

  if (
    path.includes('\\') ||
    hasControlOrSpace(path) ||
    ENCODED_SLASH_OR_BACKSLASH_PATTERN.test(path.split(/[?#]/, 1)[0]!)
  ) {
    return false
  }

  try {
    const decoded = decodeURIComponent(path.split(/[?#]/, 1)[0]!)
    return (
      !hasControlOrSpace(decoded) &&
      !decoded.split('/').some((segment) => segment === '.' || segment === '..') &&
      !getFirstPathSegment(decoded).includes(':')
    )
  } catch {
    return false
  }
}

export const resolveSafeRedirectPath = (redirect: string | undefined, fallback: string) => {
  if (typeof redirect === 'string' && isSafeRedirectPath(redirect)) {
    return redirect
  }

  return fallback
}
