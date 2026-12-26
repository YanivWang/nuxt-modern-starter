<!-- 【文件职责】HelpView 对应的公开路由。 -->
<script setup lang="ts">
import { HelpView } from '~/features/help'
import { useI18n } from 'vue-i18n'
const languageStore = useLanguageStore()
const { t } = useI18n()
usePageSeo({
  path: '/help',
  locale: languageStore.currentLanguage,
  title: t('help.title'),
  description: t('help.lead')
})
</script>
<template>
  <!-- 由视图管理内容和交互。 -->
  <HelpView />
</template>
