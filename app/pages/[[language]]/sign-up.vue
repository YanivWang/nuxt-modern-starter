<!-- 【文件职责】认证路由、页面元数据与 SignUpView 挂载。 -->
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SignUpView } from '~/features/auth'
const languageStore = useLanguageStore()
const { t } = useI18n()
// 注册及登录表单不参与公开内容索引。
usePageSeo({
  path: '/sign-up',
  locale: languageStore.currentLanguage,
  title: t('auth.register.title'),
  description: t('auth.register.title'),
  noindex: true
})
</script>
<template><SignUpView /></template>
