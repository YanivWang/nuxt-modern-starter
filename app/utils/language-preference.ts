// 【文件职责】偏好读写失败时沿用当前应用内语言。SSR 只读取，不给缓存页面写入 Cookie。
import { LANGUAGE_COOKIE_MAX_AGE, resolveStoredLocale, STORAGE_KEY_LANGUAGE } from '../../i18n'
import type { SupportedLocale } from '../../config/site'
export function useLanguagePreference() {
  const memory = useState<SupportedLocale | undefined>('ui-language')
  return {
    read() {
      if (import.meta.client && memory.value) return memory.value
      try {
        return resolveStoredLocale(
          useCookie<string | undefined>(STORAGE_KEY_LANGUAGE, { readonly: true, watch: false })
            .value
        )
      } catch {
        return memory.value
      }
    },
    write(locale: SupportedLocale) {
      if (import.meta.server) return
      memory.value = locale
      try {
        document.cookie =
          STORAGE_KEY_LANGUAGE +
          '=' +
          encodeURIComponent(locale) +
          '; Path=/; SameSite=Lax; Max-Age=' +
          LANGUAGE_COOKIE_MAX_AGE
      } catch {
        // 禁用存储时不影响当前标签页。
      }
    }
  }
}
