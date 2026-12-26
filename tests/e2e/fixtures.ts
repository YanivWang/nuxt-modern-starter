// 【文件职责】所有标签页共用一个按当前用例隔离的运行时错误守卫。
import { test as base, expect } from '@playwright/test'
import { APP_ORIGIN, STUB_API_ORIGIN } from './support'
import { watchRequests, type AllowFailure } from './runtime-guard'
export { expect }
export const test = base.extend<{ allowFailure: AllowFailure }>({
  allowFailure: [
    async ({ context }, use) => {
      const guard = watchRequests(context, APP_ORIGIN, new URL(STUB_API_ORIGIN).origin)
      await use(guard.allow)
      expect(await guard.finish(), 'Unannounced browser failures').toEqual([])
    },
    { auto: true }
  ]
})
