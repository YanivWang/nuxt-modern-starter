/*
  【文件职责】
    帮助页 FAQ 静态内容单一来源：多语言 question / answer 对，按 locale 过滤后返回。
    后续可替换为 CMS 或后台 API，页面通过 app/api/public.ts 消费，组件无需大改。

  【架构位置】
    config/content — 公开 SEO 区静态内容；独立于 i18n 文案包（独立内容域）。

  【主要导出 / 路由】
    FaqItem、LocalizedContent、faqItems、resolveLocalizedContent

  【依赖关系】
    - 依赖：config/site.ts（SupportedLocale 类型）
    - 被引用：app/api/public.ts（getFaqItems）、app/pages/[[language]]/help.vue

  【渲染 / 数据】
    帮助页 SSR；getFaqItems(currentLanguage) 本地读取，不经远程 API。

  【边界与注意】
    新增 FAQ 条目只需扩展 faqItems；每条至少提供 zh-CN 与 en-US，其余语言可按需补译。
*/
import { SITE_CONTENT_LOCALE_MAP, type SupportedLocale } from '../site'

/** 至少提供 zh-CN / en-US；其余 locale 可后续补译，读取时回退到 en-US → zh-CN */
export type LocalizedContent = Partial<Record<SupportedLocale, string>> & {
  'zh-CN': string
  'en-US': string
}

export type FaqItem = {
  key: string
  question: LocalizedContent
  answer: LocalizedContent
}

export const resolveLocalizedContent = (content: LocalizedContent, locale: SupportedLocale) =>
  content[locale] ?? content[SITE_CONTENT_LOCALE_MAP[locale]] ?? content['en-US']

export const faqItems: FaqItem[] = [
  {
    key: 'start',
    question: { 'zh-CN': '如何进入工作台？', 'en-US': 'How do I open my workspace?' },
    answer: {
      'zh-CN': '创建账户后，用注册时的用户名和密码登录。',
      'en-US': 'Create an account and sign in with your username and password.'
    }
  },
  {
    key: 'nickname',
    question: {
      'zh-CN': '更改昵称会影响登录吗？',
      'en-US': 'Does changing my nickname affect sign-in?'
    },
    answer: {
      'zh-CN': '不会。登录时请继续使用原来的用户名。',
      'en-US': 'No. Keep signing in with your original username.'
    }
  }
]
