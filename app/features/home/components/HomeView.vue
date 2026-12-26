<!-- 【文件职责】首页仅展示已启用功能，预渲染与共享缓存始终使用匿名内容。 -->
<script setup lang="ts">
import GuestActions from './GuestActions.vue'
import { SITE_NAME, LOGIN_DESTINATION } from '~~/config/site'
const { localePath } = useLocalePath()
const { authStore } = useAuth()
// 已登录入口在水合后出现，避免服务端输出个人数据。
</script>
<template>
  <div class="home-page">
    <section class="hero">
      <AppContainer class="hero__content">
        <div class="hero__copy">
          <p class="page-eyebrow">{{ SITE_NAME }}</p>
          <h1 class="hero__title">{{ $t('home.title') }}</h1>
          <p class="hero__lead">{{ $t('home.lead') }}</p>
          <div class="hero__actions">
            <ClientOnly>
              <NuxtLink
                v-if="authStore.isAuthenticated"
                :to="localePath(LOGIN_DESTINATION)"
                class="page-cta-btn page-cta-btn--brand page-cta-btn--large"
                >{{ $t('auth.header.enterWorkspace') }}</NuxtLink
              >
              <GuestActions v-else />
              <template #fallback><GuestActions /></template>
            </ClientOnly>
          </div>
        </div>
      </AppContainer>
    </section>
  </div>
</template>
