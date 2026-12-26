<!-- 【文件职责】AboutView 对应的公开路由。 -->
<script setup lang="ts">
import { SITE_NAME } from '~~/config/site'
import { AboutView } from '~/features/about'
import { useI18n } from 'vue-i18n'
const languageStore = useLanguageStore()
const { t } = useI18n()
usePageSeo({
  path: '/about',
  locale: languageStore.currentLanguage,
  title: t('about.title'),
  description: t('about.lead', { siteName: SITE_NAME })
})
</script>
<template>
  <!-- 由视图管理内容和交互。 -->
  <AboutView />
</template>
