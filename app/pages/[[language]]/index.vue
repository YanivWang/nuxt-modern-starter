<!-- 【文件职责】HomeView 对应的公开路由。 -->
<script setup lang="ts">
import { HomeView } from '~/features/home'
import { useI18n } from 'vue-i18n'
const languageStore = useLanguageStore()
const { t } = useI18n()
const runtimeConfig = useRuntimeConfig()

usePageSeo({
  path: '/',
  locale: languageStore.currentLanguage,
  title: t('home.title'),
  description: t('home.lead'),
  // 首页输出 WebPage + Organization JSON-LD；站点验证 token 来自 runtimeConfig
  webPage: true,
  includeOrganization: true,
  siteVerification: {
    google: runtimeConfig.public.googleSiteVerification || undefined,
    baidu: runtimeConfig.public.baiduSiteVerification || undefined
  }
})
</script>
<template>
  <!-- 由视图管理内容和交互。 -->
  <HomeView />
</template>
