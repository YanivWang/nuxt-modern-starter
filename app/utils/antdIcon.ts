/*
  【文件职责】
    Ant Design 图标按需导出：从 @ant-design/icons-svg 逐图标 tree-shake，避免全量注册。
    createAntdIcon 包装为 Vue 组件，供页面与 feature 组件直接使用。

  【架构位置】
    共享层 — app/utils，替代全局 icons 注册。

  【主要导出 / 路由】
    createAntdIcon、ArrowRightOutlined、CheckOutlined、FolderOutlined、GlobalOutlined、
    LogoutOutlined、MoonOutlined、RightOutlined、SunOutlined、TagOutlined、
    TranslationOutlined、UserOutlined

  【依赖关系】
    - 依赖：@ant-design/icons-vue、@ant-design/icons-svg
    - 被引用：app/pages/*、app/features/*、app/components/*

  【渲染 / 数据】
    无 — 纯 UI 组件工厂。

  【边界与注意】
    新增图标须在此文件显式 import + export，保持 tree-shaking。
*/
import AntdIcon from '@ant-design/icons-vue/es/components/AntdIcon'
import ArrowRightOutlinedSvg from '@ant-design/icons-svg/es/asn/ArrowRightOutlined'
import CheckOutlinedSvg from '@ant-design/icons-svg/es/asn/CheckOutlined'
import FolderOutlinedSvg from '@ant-design/icons-svg/es/asn/FolderOutlined'
import GlobalOutlinedSvg from '@ant-design/icons-svg/es/asn/GlobalOutlined'
import LogoutOutlinedSvg from '@ant-design/icons-svg/es/asn/LogoutOutlined'
import MoonOutlinedSvg from '@ant-design/icons-svg/es/asn/MoonOutlined'
import RightOutlinedSvg from '@ant-design/icons-svg/es/asn/RightOutlined'
import SunOutlinedSvg from '@ant-design/icons-svg/es/asn/SunOutlined'
import TagOutlinedSvg from '@ant-design/icons-svg/es/asn/TagOutlined'
import TranslationOutlinedSvg from '@ant-design/icons-svg/es/asn/TranslationOutlined'
import UserOutlinedSvg from '@ant-design/icons-svg/es/asn/UserOutlined'
import type { IconDefinition } from '@ant-design/icons-svg/es/types'
import { defineComponent, h } from 'vue'

/** 将 icons-svg 定义包装为 Vue 组件；inheritAttrs: false 避免 attrs 与 icon prop 冲突 */
export const createAntdIcon = (displayName: string, icon: IconDefinition) =>
  defineComponent({
    name: displayName,
    inheritAttrs: false,
    setup(_props, { attrs }) {
      return () => h(AntdIcon, { ...attrs, icon })
    }
  })

// 具名导出供 tree-shaking；新增图标须同步在此 import + export
export const ArrowRightOutlined = createAntdIcon('ArrowRightOutlined', ArrowRightOutlinedSvg)
export const CheckOutlined = createAntdIcon('CheckOutlined', CheckOutlinedSvg)
export const FolderOutlined = createAntdIcon('FolderOutlined', FolderOutlinedSvg)
export const GlobalOutlined = createAntdIcon('GlobalOutlined', GlobalOutlinedSvg)
export const LogoutOutlined = createAntdIcon('LogoutOutlined', LogoutOutlinedSvg)
export const MoonOutlined = createAntdIcon('MoonOutlined', MoonOutlinedSvg)
export const RightOutlined = createAntdIcon('RightOutlined', RightOutlinedSvg)
export const SunOutlined = createAntdIcon('SunOutlined', SunOutlinedSvg)
export const TagOutlined = createAntdIcon('TagOutlined', TagOutlinedSvg)
export const TranslationOutlined = createAntdIcon('TranslationOutlined', TranslationOutlinedSvg)
export const UserOutlined = createAntdIcon('UserOutlined', UserOutlinedSvg)
