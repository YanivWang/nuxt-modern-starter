<!-- 【文件职责】HelpView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
import { SITE_NAME } from '~~/config/site'
import { useI18n } from 'vue-i18n'
import { CheckOutlined } from '~/utils/antdIcon'
import { getFaqItems } from '~/api/public'

const languageStore = useLanguageStore()
const { t } = useI18n()
// FAQ 从 config/content/faq.ts 按 locale 解析，不经远程 API
const faqItems = computed(() => getFaqItems(languageStore.currentLanguage))

const quickStartStepKeys = ['install', 'dev', 'explore', 'extend'] as const

const quickStartSteps = computed(() =>
  quickStartStepKeys.map((key) => t(`help.quickStart.steps.${key}`))
)

const resourceKeys = ['architecture', 'usage', 'conventions', 'deployment'] as const

const resources = computed(() => resourceKeys.map((key) => t(`help.resources.${key}`)))
</script>

<template>
  <PageContainer>
    <h1 class="page-title">{{ $t('help.title', { siteName: SITE_NAME }) }}</h1>
    <p class="page-lead">{{ $t('help.lead') }}</p>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('help.quickStart.title') }}</h2>
      <ol class="page-step-list help-steps">
        <li v-for="step in quickStartSteps" :key="step">{{ step }}</li>
      </ol>
    </section>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('help.resources.title') }}</h2>
      <ul class="page-check-list help-resources">
        <li v-for="resource in resources" :key="resource">
          <CheckOutlined class="page-check-list__icon" aria-hidden="true" />
          <span>{{ resource }}</span>
        </li>
      </ul>
    </section>

    <section class="page-panel">
      <h2 class="page-panel__title">{{ $t('help.faqTitle') }}</h2>
      <a-collapse class="page-faq" :bordered="false">
        <a-collapse-panel v-for="item in faqItems" :key="item.key" :header="item.question">
          {{ item.answer }}
        </a-collapse-panel>
      </a-collapse>
    </section>
  </PageContainer>
</template>
