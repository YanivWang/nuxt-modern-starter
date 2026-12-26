<!-- 【文件职责】NewsArchiveView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import NewsArticleList from './NewsArticleList.vue'
import { useI18n } from 'vue-i18n'
import { fetchNewsArticles } from '~/api/public'
import { resolveUpstreamPageStatus, throwPublicPageError } from '~/lib/http/error'
import { NEWS_PAGE_SIZE, newsArchivePath, newsTotalPages } from '~~/config/routes'

const route = useRoute()
const languageStore = useLanguageStore()
const { t } = useI18n()
const nuxtApp = useNuxtApp()

const rawPage = route.params.page as string

/** 只接受不带前导零的正整数：'01'、'1.0'、'1e2' 都不是合法页码，也不该各自成为一个可收录 URL。 */
const parsedPage = /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : null

if (parsedPage === null) {
  throw createError({ statusCode: 404, statusMessage: 'news.notFound' })
}

const currentPage = parsedPage

const { data: newsList, error } = await useAsyncData(
  () => `news-articles:${languageStore.currentLanguage}:${currentPage}`,
  () =>
    fetchNewsArticles(languageStore.currentLanguage, {
      limit: NEWS_PAGE_SIZE,
      offset: (currentPage - 1) * NEWS_PAGE_SIZE
    })
      .catch(throwPublicPageError)
      .then((response) => response.data),
  {
    watch: [() => languageStore.currentLanguage, () => currentPage],
    getCachedData(key) {
      return nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
    }
  }
)

if (error.value) {
  // 与详情页同一判据：区分「这一页不存在」与「后端此刻挂了」
  const statusCode = resolveUpstreamPageStatus(error.value)

  throw createError({
    statusCode,
    statusMessage: statusCode === 404 ? 'news.notFound' : 'error.title'
  })
}

const totalPages = computed(() => newsTotalPages(newsList.value?.pagination.total ?? 0))

// 超出总页数的页码是死链，不是空列表页。返回 200 空页会让 /news/page/9999 这类 URL
// 全部变成可收录的重复内容。
if (currentPage > totalPages.value) {
  throw createError({ statusCode: 404, statusMessage: 'news.notFound' })
}

usePageSeo({
  path: newsArchivePath(currentPage),
  locale: languageStore.currentLanguage,
  title: t('news.archiveTitle', { page: currentPage }),
  description: t('news.lead')
})
</script>

<template>
  <PageContainer>
    <h1 class="page-title">{{ $t('news.archiveTitle', { page: currentPage }) }}</h1>
    <p class="page-lead">{{ $t('news.lead') }}</p>

    <NewsArticleList
      :articles="newsList?.articles ?? []"
      :locale="languageStore.currentLanguage"
      :current-page="currentPage"
      :total="newsList?.pagination.total ?? 0"
    />
  </PageContainer>
</template>
