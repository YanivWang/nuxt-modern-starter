<!-- 【文件职责】PricingView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import { OPTIONAL_PAGES } from '~~/config/site'
import { resolveUpstreamPageStatus, throwPublicPageError } from '~/lib/http/error'
import { CheckOutlined } from '~/utils/antdIcon'
import { fetchPricingPage } from '~/api/public'

const languageStore = useLanguageStore()
const { localePath } = useLocalePath()
const nuxtApp = useNuxtApp()

const { data: pricing, error } = await useAsyncData(
  () => `pricing-page:${languageStore.currentLanguage}`,
  () =>
    fetchPricingPage(languageStore.currentLanguage)
      .catch(throwPublicPageError)
      .then((response) => response.data.pricing),
  {
    watch: [() => languageStore.currentLanguage],
    // SSR payload 水合复用，避免客户端重复请求 /content/pricing
    getCachedData(key) {
      return nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
    }
  }
)

if (error.value || !pricing.value)
  throw createError({
    statusCode: resolveUpstreamPageStatus(error.value),
    statusMessage: 'common.loadFailed',
    fatal: true
  })

usePageSeo({
  path: '/pricing',
  locale: languageStore.currentLanguage,
  title: pricing.value?.title,
  description: pricing.value?.lead
})
</script>

<template>
  <PageContainer v-if="pricing">
    <h1 class="page-title">{{ pricing.title }}</h1>
    <p class="page-lead">{{ pricing.lead }}</p>

    <div class="pricing-grid">
      <a-card
        v-for="plan in pricing.plans"
        :key="plan.key"
        class="page-surface-card pricing-card"
        :class="{ 'pricing-card--featured': plan.featured }"
        :bordered="false"
      >
        <span v-if="plan.featured" class="pricing-card__ribbon">{{ plan.badge }}</span>

        <p v-if="!plan.featured" class="page-badge pricing-card__badge">{{ plan.badge }}</p>

        <div class="pricing-card__price-block">
          <p class="pricing-card__price">{{ plan.price }}</p>
          <p class="pricing-card__period">{{ plan.period }}</p>
        </div>

        <h2 class="pricing-card__name">{{ plan.name }}</h2>
        <p class="pricing-card__description">{{ plan.description }}</p>

        <ul class="page-check-list pricing-card__features">
          <li v-for="feature in plan.features" :key="feature">
            <CheckOutlined class="page-check-list__icon" aria-hidden="true" />
            <span>{{ feature }}</span>
          </li>
        </ul>

        <div class="pricing-card__footer">
          <NuxtLink
            v-if="plan.ctaPath === '/sign-up' || (plan.ctaPath === '/help' && OPTIONAL_PAGES.help)"
            :to="localePath(plan.ctaPath)"
            class="pricing-card__cta"
          >
            <BaseButton
              :type="plan.featured ? 'primary' : 'default'"
              class="page-cta-btn page-cta-btn--block"
            >
              {{ plan.cta }}
            </BaseButton>
          </NuxtLink>
        </div>
      </a-card>
    </div>

    <section class="page-panel pricing-includes">
      <h2 class="pricing-includes__title">{{ pricing.includes.title }}</h2>
      <ul class="page-check-list page-check-list--2col pricing-includes__list">
        <li v-for="item in pricing.includes.items" :key="item">
          <CheckOutlined class="page-check-list__icon" aria-hidden="true" />
          <span>{{ item }}</span>
        </li>
      </ul>
    </section>

    <p class="page-note">{{ pricing.note }}</p>
  </PageContainer>
</template>
