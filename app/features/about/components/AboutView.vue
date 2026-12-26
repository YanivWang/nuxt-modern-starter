<!-- 【文件职责】AboutView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import { SITE_NAME } from '~~/config/site'
import { useI18n } from 'vue-i18n'
import { CheckOutlined } from '~/utils/antdIcon'

const { t } = useI18n()

// 纯 i18n 静态内容；prerender 六条之一（/、/about、/help 及 /en 变体）
const valueKeys = ['focus', 'quality', 'openness'] as const
const storyKeys = ['origin', 'practice', 'next'] as const

const values = computed(() => valueKeys.map((key) => t(`about.values.items.${key}`)))
const storyParagraphs = computed(() => storyKeys.map((key) => t(`about.story.paragraphs.${key}`)))
</script>

<template>
  <PageContainer>
    <h1 class="page-title">{{ $t('about.title') }}</h1>
    <p class="page-lead">{{ $t('about.lead', { siteName: SITE_NAME }) }}</p>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('about.mission.title') }}</h2>
      <p class="about-section__body">{{ $t('about.mission.body') }}</p>
    </section>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('about.values.title') }}</h2>
      <ul class="page-check-list about-values">
        <li v-for="value in values" :key="value">
          <CheckOutlined class="page-check-list__icon" aria-hidden="true" />
          <span>{{ value }}</span>
        </li>
      </ul>
    </section>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('about.story.title') }}</h2>
      <div class="about-story">
        <p v-for="paragraph in storyParagraphs" :key="paragraph">{{ paragraph }}</p>
      </div>
    </section>
  </PageContainer>
</template>
