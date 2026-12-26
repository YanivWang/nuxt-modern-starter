<!-- 【文件职责】NotFoundView 对应的公开路由。 -->
<script setup lang="ts">
import { relativeLangPath } from '~~/i18n'
import { NotFoundView } from '~/features/not-found'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
setResponseStatus(404)
usePageSeo({
  path: relativeLangPath(useRoute().path),
  locale: useLanguageStore().currentLanguage,
  title: t('error.title'),
  description: t('error.message'),
  noindex: true
})
</script>
<template>
  <!-- 由视图管理内容和交互。 -->
  <NotFoundView />
</template>
