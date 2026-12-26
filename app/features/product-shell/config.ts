// 【文件职责】当前产品导航。登录区只使用无语言前缀的路径。
import { OPTIONAL_PAGES } from '~~/config/site'
export type ProductNavItem = {
  path: string
  labelKey: string
  icon: string
}

export const productNavItems: ProductNavItem[] = [
  { path: '/workspace', labelKey: 'productNav.workspace', icon: 'FolderOutlined' }
]

export const productFooterNavItems: ProductNavItem[] = OPTIONAL_PAGES.pricing
  ? [
      // 定价为公开 SEO 页；localePath 会加 /en 前缀，产品 path 本身保持语言中性
      { path: '/pricing', labelKey: 'productNav.pricing', icon: 'TagOutlined' }
    ]
  : []
