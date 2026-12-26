// 【文件职责】表单互链与登录完成时都按当前路由表校验回跳，避免兜底页和认证循环。
import { isSafeRedirectPath } from '~/utils/safe-redirect'
import { SITE_LOCALE_PREFIX_MAP } from '~~/config/site'

export function useLoginRedirect() {
  const router = useRouter()
  const route = useRoute()
  const resolveTarget = () => {
    const value = route.query.redirect
    if (typeof value !== 'string' || !isSafeRedirectPath(value)) return
    const { matched, params, path } = router.resolve(value)
    if (
      !matched.length ||
      matched.some((record) => record.path.includes('(.*)')) ||
      /\/sign-(in|up)\/?$/i.test(path)
    )
      return
    if (params.language && !Object.values(SITE_LOCALE_PREFIX_MAP).includes(String(params.language)))
      return
    return value
  }
  const redirectQuery = computed(() => ({ redirect: resolveTarget() }))
  return { resolveTarget, redirectQuery }
}
