<!-- 【文件职责】NewsDetailView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import { ArrowRightOutlined } from '~/utils/antdIcon'
import { isNewsSlug } from '~~/config/routes'
import { fetchLocalizedNewsArticle } from '~/api/public'
import { resolveUpstreamPageStatus, throwPublicPageError } from '~/lib/http/error'
import { formatPublishedDate } from '~/utils/formatDate'

const route = useRoute()
const languageStore = useLanguageStore()
const { localePath } = useLocalePath()
const nuxtApp = useNuxtApp()
// 只允许上游声明的 slug 格式。
const slug = route.params.slug as string
if (!isNewsSlug(slug)) throw createError({ statusCode: 404, statusMessage: 'news.notFound' })

const { data: article, error } = await useAsyncData(
  () => `news-article:${slug}:${languageStore.currentLanguage}`,
  () =>
    fetchLocalizedNewsArticle(slug, languageStore.currentLanguage)
      .catch(throwPublicPageError)
      .then((response) => response.data.article),
  {
    watch: [() => languageStore.currentLanguage, () => slug],
    getCachedData(key) {
      return nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
    }
  }
)

if (error.value) {
  // 「这篇文章不存在」和「后端此刻挂了」必须区分开，判据见 resolveUpstreamPageStatus
  const statusCode = resolveUpstreamPageStatus(error.value)

  throw createError({
    statusCode,
    statusMessage: statusCode === 404 ? 'news.notFound' : 'error.title'
  })
}

if (!article.value) {
  // 后端返回成功但没有这篇：确实是死链
  throw createError({
    statusCode: 404,
    statusMessage: 'news.notFound'
  })
}

usePageSeo({
  path: `/news/${slug}`,
  locale: languageStore.currentLanguage,
  title: article.value.title,
  description: article.value.description,
  // article 参数触发 Article JSON-LD 与 og:type=article
  article: {
    title: article.value.title,
    description: article.value.description,
    publishedAt: article.value.publishedAt
  }
})
</script>

<template>
  <PageContainer v-if="article">
    <p class="page-meta page-meta--article">
      {{ formatPublishedDate(article.publishedAt, languageStore.currentLanguage) }}
    </p>
    <h1 class="page-title">{{ article.title }}</h1>
    <p class="page-lead">{{ article.description }}</p>

    <article class="page-content-block news-article">
      <p v-for="(paragraph, index) in article.body" :key="index">{{ paragraph }}</p>
    </article>

    <NuxtLink :to="localePath('/news')" class="page-back-link">
      <ArrowRightOutlined class="page-icon--flip" aria-hidden="true" />
      {{ $t('nav.news') }}
    </NuxtLink>
  </PageContainer>
</template>
