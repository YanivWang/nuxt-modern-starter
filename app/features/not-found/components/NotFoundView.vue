<!-- 【文件职责】NotFoundView 内容渲染与数据相关的页面状态。 -->
<script setup lang="ts">
// 错误页保留当前语言的首页入口。
const { localePath } = useLocalePath()
</script>

<template>
  <PageContainer layout="compact">
    <div class="page-empty-state page-empty-state--compact">
      <p class="page-eyebrow">404</p>
      <h1 class="page-title">{{ $t('error.title') }}</h1>
      <p class="page-lead">{{ $t('error.message') }}</p>
      <NuxtLink :to="localePath('/')" class="page-back-link">
        {{ $t('common.backHome') }}
      </NuxtLink>
    </div>
  </PageContainer>
</template>
