<!-- 【文件职责】公开页面的匿名入口。 -->
<script setup lang="ts">
// 注册和登录始终沿用界面语言。
const { localePath } = useLocalePath()
</script>
<template>
  <NuxtLink
    :to="localePath('/sign-up')"
    class="page-cta-btn page-cta-btn--brand page-cta-btn--large"
    >{{ $t('auth.header.signUp') }}</NuxtLink
  >
  <NuxtLink :to="localePath('/sign-in')" class="hero__secondary-link">{{
    $t('auth.header.signIn')
  }}</NuxtLink>
</template>
