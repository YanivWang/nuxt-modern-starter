// 【文件职责】下游显式配置本地消费方后才监听归因参数，注册请求始终不携带这些字段。
import {
  saveAttributionParams,
  getAttributionParams,
  clearAttributionParams
} from '../utils/attribution-params'
import { ATTRIBUTION_CONSUMER } from '../../config/site'
export default defineNuxtPlugin(() => {
  const consume = ATTRIBUTION_CONSUMER
  if (!consume) return
  const router = useRouter()
  // 消费成功即清除，未消费的数据仅保留七天。
  const capture = (query: Record<string, unknown>) => {
    saveAttributionParams(query)
    const params = getAttributionParams()
    if (Object.keys(params).length && consume(params)) clearAttributionParams()
  }
  capture(router.currentRoute.value.query)
  router.afterEach((to) => capture(to.query))
})
