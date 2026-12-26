<!-- 【文件职责】HomeView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
// 首页仅使用本地文案，预渲染不依赖内容 API。
import { OPTIONAL_PAGES } from '~~/config/site'
import { useI18n } from 'vue-i18n'
import {
  AppstoreOutlined,
  GlobalOutlined,
  ReadOutlined,
  RocketOutlined,
  SearchOutlined,
  UserOutlined
} from '~/utils/antdIcon'

const { localePath } = useLocalePath()
const { t } = useI18n()

const stats = computed(() => [
  {
    value: t('home.stats.pages.value'),
    label: t('home.stats.pages.label')
  },
  {
    value: t('home.stats.modules.value'),
    label: t('home.stats.modules.label')
  },
  {
    value: t('home.stats.deploy.value'),
    label: t('home.stats.deploy.label')
  }
])

const featureCards = computed(() => [
  {
    title: t('home.features.design.title'),
    description: t('home.features.design.description'),
    icon: AppstoreOutlined
  },
  {
    title: t('home.features.i18n.title'),
    description: t('home.features.i18n.description'),
    icon: GlobalOutlined
  },
  {
    title: t('home.features.seo.title'),
    description: t('home.features.seo.description'),
    icon: SearchOutlined
  },
  {
    title: t('home.features.auth.title'),
    description: t('home.features.auth.description'),
    icon: UserOutlined
  },
  {
    title: t('home.features.content.title'),
    description: t('home.features.content.description'),
    icon: ReadOutlined
  },
  {
    title: t('home.features.deploy.title'),
    description: t('home.features.deploy.description'),
    icon: RocketOutlined
  }
])

const workflowSteps = computed(() => [
  t('home.workflow.steps.routes'),
  t('home.workflow.steps.content'),
  t('home.workflow.steps.auth')
])
</script>

<template>
  <div class="home-page">
    <section class="hero">
      <AppContainer class="hero__content">
        <div class="hero__copy">
          <h1 class="hero__title">{{ $t('home.title') }}</h1>
          <p class="hero__lead">{{ $t('home.lead') }}</p>
          <div class="hero__actions">
            <NuxtLink :to="localePath('/sign-up')" class="hero__primary-link">
              <BaseButton class="page-cta-btn page-cta-btn--brand page-cta-btn--large">
                {{ $t('home.primaryCta') }}
              </BaseButton>
            </NuxtLink>
            <NuxtLink
              v-if="OPTIONAL_PAGES.pricing"
              class="hero__secondary-link"
              :to="localePath('/pricing')"
            >
              {{ $t('home.secondaryCta') }}
            </NuxtLink>
          </div>
        </div>

        <div class="hero__preview" aria-hidden="true">
          <BasePicture
            class="hero__product-picture"
            src="/product-hero.svg"
            :alt="$t('home.title')"
            width="1120"
            height="720"
            loading="eager"
            fetchpriority="high"
            sizes="(min-width: 1200px) 560px, (min-width: 900px) 48vw, 100vw"
          />
        </div>
      </AppContainer>
    </section>

    <PageContainer class="home-stats">
      <div v-for="stat in stats" :key="stat.label" class="page-stat-card">
        <strong>{{ stat.value }}</strong>
        <span>{{ stat.label }}</span>
      </div>
    </PageContainer>

    <PageContainer class="home-section">
      <div class="home-section__header">
        <h2>{{ $t('home.featuresTitle') }}</h2>
        <p>{{ $t('home.featuresLead') }}</p>
      </div>

      <div class="feature-grid page-grid page-grid--3">
        <a-card
          v-for="feature in featureCards"
          :key="feature.title"
          class="page-surface-card feature-card"
          :bordered="false"
        >
          <span class="feature-card__icon">
            <component :is="feature.icon" aria-hidden="true" />
          </span>
          <h3>{{ feature.title }}</h3>
          <p class="feature-card__description">{{ feature.description }}</p>
        </a-card>
      </div>
    </PageContainer>

    <PageContainer class="home-closing-section">
      <div class="page-panel workflow-panel">
        <div>
          <h2>{{ $t('home.workflow.title') }}</h2>
          <p>{{ $t('home.workflow.lead') }}</p>
        </div>
        <ol class="page-step-list workflow-list">
          <li v-for="step in workflowSteps" :key="step">{{ step }}</li>
        </ol>
      </div>

      <div class="home-cta">
        <div>
          <h2>{{ $t('home.ctaTitle') }}</h2>
        </div>
        <NuxtLink :to="localePath('/sign-up')" class="home-cta__link">
          <BaseButton class="page-cta-btn page-cta-btn--inverted">
            {{ $t('home.primaryCta') }}
          </BaseButton>
        </NuxtLink>
      </div>
    </PageContainer>
  </div>
</template>
