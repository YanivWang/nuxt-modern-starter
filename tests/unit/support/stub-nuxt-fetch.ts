// 【文件职责】Nuxt 4.7 的自动导入会在建模块时捕获 $fetch。按调用读取每条测试的独立桩，禁止外发。
import { vi } from 'vitest'

vi.mock('#build/fetch', () => ({
  $fetch: (...args: unknown[]) => {
    const stub = globalThis.$fetch
    if (!vi.isMockFunction(stub)) throw new Error('Expected a local $fetch stub')
    return stub(...args)
  }
}))
