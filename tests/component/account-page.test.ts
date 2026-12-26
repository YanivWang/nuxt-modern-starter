// @vitest-environment nuxt
/*
  【文件职责】
    组件测试：AccountPage 的资料渲染、扩展字段隔离与退出登录跳转分工。

  【架构位置】
    tests/component — mountSuspended 真实挂载，需 Nuxt 运行时。

  【主要导出 / 路由】
    describe AccountPage

  【依赖关系】
    - 依赖：app/features/account/components/AccountPage.vue、app/stores/auth.ts
    - mock：~/api/auth（fetchProfileApi / logoutApi）

  【渲染 / 数据】
    CSR；useAsyncData('auth-profile') 数据来自 mock adapter，无 token 时返回 null。

  【边界与注意】
    authStore.logout() 只清 session，跳转由本组件负责 —— 断言必须同时覆盖两侧。
*/
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { resetComponentTestState, signInTestUser } from './support'

const fetchProfileApi = vi.fn()
const updateProfileApi = vi.fn()
const logoutApi = vi.fn()

vi.mock('~/api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/api/auth')>()),
  updateProfileApi: (...args: unknown[]) => updateProfileApi(...args),
  fetchProfileApi: (...args: unknown[]) => fetchProfileApi(...args),
  logoutApi: (...args: unknown[]) => logoutApi(...args)
}))

const importAccountPage = async () =>
  (await import('../../app/features/account/components/AccountPage.vue')).default

describe('AccountPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await resetComponentTestState()
    fetchProfileApi.mockResolvedValue({ data: { profile: null } })
    logoutApi.mockResolvedValue({ code: 200, message: 'ok', data: null })
  })

  it('renders username and falls back to a dash for a missing nickname', async () => {
    signInTestUser()
    const wrapper = await mountSuspended(await importAccountPage())
    const values = wrapper.findAll('.app-data-row__value').map((node) => node.text())

    expect(values).toContain('alice')
    expect(values).toContain('-')
  })

  it('shows avatar initials when the user has no avatar image', async () => {
    signInTestUser({ nickname: 'Alice Zhang' })
    const wrapper = await mountSuspended(await importAccountPage())

    expect(wrapper.get('.app-avatar-fallback').text()).toBe('A')
    expect(wrapper.find('.app-avatar-fallback img').exists()).toBe(false)
  })

  it('updates the menu from a confirmed profile read', async () => {
    const store = signInTestUser({ nickname: 'Old' })
    fetchProfileApi.mockResolvedValue({ data: { profile: { nickname: 'Current' } } })
    await mountSuspended(await importAccountPage())
    expect(store.user?.nickname).toBe('Current')
  })
  it('renews expired access before saving, preserving the draft on a temporary failure', async () => {
    const store = signInTestUser()
    const session = useAuthSession()
    const w = await mountSuspended(await importAccountPage())
    const click = (id: string) => w.get('[data-testid="' + id + '"]').trigger('click')
    await click('edit')
    await w.get('input').setValue('idle')
    session.accessToken.value = null
    const renew = vi
      .spyOn(store, 'refresh')
      .mockRejectedValueOnce(new Error('503'))
      .mockImplementationOnce(async () => {
        session.accessToken.value = 'renewed'
        return true
      })
    updateProfileApi.mockResolvedValue({ data: { profile: { nickname: 'idle' } } })
    await click('save')
    await vi.waitFor(() => expect(w.find('[role=alert]').exists()).toBe(true))
    expect(updateProfileApi).not.toHaveBeenCalled()
    expect(w.get('input').element.value).toBe('idle')
    await click('save')
    await vi.waitFor(() =>
      expect(updateProfileApi).toHaveBeenCalledWith('renewed', { nickname: 'idle' })
    )
    expect(updateProfileApi).toHaveBeenCalledOnce()
    renew.mockRestore()
  })
  it('hides extended profile fields returned by the API', async () => {
    signInTestUser()
    fetchProfileApi.mockResolvedValue({ data: { profile: { company: 'Acme', plan: 'growth' } } })
    const wrapper = await mountSuspended(await importAccountPage())

    expect(fetchProfileApi).toHaveBeenCalledWith('access')
    expect(wrapper.text()).not.toContain('Acme')
    expect(wrapper.text()).not.toContain('growth')
  })

  it('cancels edits, checks length, retries manually and applies only the confirmed nickname', async () => {
    const store = signInTestUser({ nickname: 'Original' })
    const w = await mountSuspended(await importAccountPage())
    const click = (id: string) => w.get('[data-testid="' + id + '"]').trigger('click')
    await click('edit')
    await w.get('input').setValue('discard')
    await click('cancel')
    await click('edit')
    expect((w.get('input').element as HTMLInputElement).value).toBe('Original')
    await w.get('input').setValue('x'.repeat(101))
    await click('save')
    expect(updateProfileApi).not.toHaveBeenCalled()
    updateProfileApi
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValueOnce({ data: { profile: { nickname: 'confirmed' } } })
    const limit = 'x'.repeat(100)
    await w.get('input').setValue(' ' + limit + ' ')
    await click('save')
    await vi.waitFor(() => expect(w.find('[role=alert]').exists()).toBe(true))
    expect((w.get('input').element as HTMLInputElement).value.trim()).toBe(limit)
    expect(updateProfileApi).toHaveBeenCalledWith('access', { nickname: limit })
    await click('save')
    await vi.waitFor(() => expect(store.user?.nickname).toBe('confirmed'))
    expect(store.user?.username).toBe('alice')
    expect(w.text()).toContain('confirmed')
    await click('edit')
    await w.get('input').setValue('   ')
    let finish!: () => void
    updateProfileApi.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ data: { profile: { nickname: null } } })
      })
    )
    await click('save')
    await click('save')
    expect(updateProfileApi).toHaveBeenCalledTimes(3)
    expect(updateProfileApi).toHaveBeenLastCalledWith('access', { nickname: null })
    store.setTokens({ code: 200, message: 'ok', data: { accessToken: 'bob', refreshToken: 'new' } })
    store.user = { id: 2, username: 'bob', nickname: 'Bob', roles: [], permissions: [] }
    finish()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.user.nickname).toBe('Bob')
  })
  it('clears the session and navigates home on logout', async () => {
    const authStore = signInTestUser()
    const wrapper = await mountSuspended(await importAccountPage())
    const router = useRouter()
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)

    const logoutButton = wrapper
      .findAll('button')
      .find((button) => button.classes().some((name) => name.includes('logout')))

    expect(logoutButton, '账户页必须有退出登录按钮').toBeTruthy()
    await logoutButton!.trigger('click')
    await vi.waitFor(() => expect(push).toHaveBeenCalled())

    expect(logoutApi).toHaveBeenCalled()
    expect(authStore.isAuthenticated).toBe(false)
    expect(push).toHaveBeenCalledWith('/')
  })

  it('leaves the protected page even when the server cannot log out', async () => {
    const store = signInTestUser()
    logoutApi.mockRejectedValueOnce(new Error('503'))
    const wrapper = await mountSuspended(await importAccountPage())
    const push = vi.spyOn(useRouter(), 'push').mockResolvedValue(undefined)
    await wrapper.get('.account-settings__logout').trigger('click')
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/'))
    expect(store.isAuthenticated).toBe(false)
  })

  it('does not navigate a second time when a previous logout fails after a new sign-in', async () => {
    const store = signInTestUser()
    let fail!: (error: Error) => void
    logoutApi.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject
      })
    )
    const wrapper = await mountSuspended(await importAccountPage())
    const push = vi.spyOn(useRouter(), 'push').mockResolvedValue(undefined)
    await wrapper.get('.account-settings__logout').trigger('click')
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/'))
    store.setTokens({ code: 200, message: 'ok', data: { accessToken: 'bob', refreshToken: 'new' } })
    store.user = { id: 2, username: 'bob', roles: [], permissions: [] }
    fail(new Error('503'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.isAuthenticated).toBe(true)
    expect(store.user?.username).toBe('bob')
    expect(push).toHaveBeenCalledOnce()
  })

  it('skips the profile request when there is no access token', async () => {
    const wrapper = await mountSuspended(await importAccountPage())

    expect(fetchProfileApi).not.toHaveBeenCalled()
    expect(wrapper.find('.account-settings__card').exists()).toBe(true)
  })
})
