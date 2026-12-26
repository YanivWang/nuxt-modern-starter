/*
  【文件职责】
    单测：通用 SaaS 默认产品流契约（路由与导航层，不重复 composable 细节）。
*/
import { describe, expect, it } from 'vitest'
import { resolveSafeRedirectPath } from '../../app/utils/safe-redirect'
import { localizedPath, resolveRule } from '../../config/routes'
import { productNavItems } from '../../app/features/product-shell/config'
import { LOGIN_DESTINATION } from '../../config/site'
describe('SaaS product flow contract', () => {
  it('opens the authenticated landing page or restores the requested account URL', () => {
    expect(resolveRule(LOGIN_DESTINATION)?.authenticated).toBe(true)
    expect(resolveSafeRedirectPath(undefined, localizedPath(LOGIN_DESTINATION, 'en-US'))).toBe(
      LOGIN_DESTINATION
    )
    expect(resolveSafeRedirectPath('/account?tab=profile#name', LOGIN_DESTINATION)).toBe(
      '/account?tab=profile#name'
    )
    expect(productNavItems.some((i) => i.path === LOGIN_DESTINATION)).toBe(true)
  })
})
