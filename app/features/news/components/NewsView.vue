<!-- 【文件职责】NewsView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import { SITE_NAME } from '~~/config/site'
import NewsArticleList from './NewsArticleList.vue'
import { resolveUpstreamPageStatus, throwPublicPageError } from '~/lib/http/error'
import { useI18n } from 'vue-i18n'
import { fetchNewsArticles } from '~/api/public'
import { NEWS_PAGE_SIZE } from '~~/config/routes'

const languageStore = useLanguageStore()
const { t } = useI18n()
const nuxtApp = useNuxtApp()

const { data: newsList, error } = await useAsyncData(
  () => `news-articles:${languageStore.currentLanguage}:1`,
  () =>
    fetchNewsArticles(languageStore.currentLanguage, {
      limit: NEWS_PAGE_SIZE,
      offset: 0
    })
      .catch(throwPublicPageError)
      .then((response) => response.data),
  {
    watch: [() => languageStore.currentLanguage],
    // 列表页走 SWR 1h；客户端导航复用 SSR payload
    getCachedData(key) {
      return nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
    }
  }
)

if (error.value || !newsList.value)
  throw createError({
    statusCode: resolveUpstreamPageStatus(error.value),
    statusMessage: 'common.loadFailed',
    fatal: true
  })

usePageSeo({
  path: '/news',
  locale: languageStore.currentLanguage,
  title: t('news.title', { siteName: SITE_NAME }),
  description: t('news.lead')
})
</script>

<template>
  <PageContainer>
    <h1 class="page-title">{{ $t('news.title', { siteName: SITE_NAME }) }}</h1>
    <p class="page-lead">{{ $t('news.lead') }}</p>

    <NewsArticleList
      :articles="newsList?.articles ?? []"
      :locale="languageStore.currentLanguage"
      :current-page="1"
      :total="newsList?.pagination.total ?? 0"
    />
  </PageContainer>
</template>
