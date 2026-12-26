<!-- 【文件职责】需要登录的工作台，业务内容由视图提供。 -->
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { WorkspaceDashboard } from '~/features/workspace'

// CSR 产品页；用户信息与主操作在 WorkspaceDashboard + composables
definePageMeta({
  layout: 'product',
  middleware: 'auth'
})

const languageStore = useLanguageStore()
const { t } = useI18n()

usePageSeo({
  path: '/workspace',
  locale: languageStore.currentLanguage,
  title: t('productNav.workspace'),
  description: t('productNav.workspace'),
  noindex: true
})
</script>

<template>
  <WorkspaceDashboard />
</template>
