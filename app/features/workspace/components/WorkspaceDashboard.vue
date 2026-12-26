<!-- 【文件职责】提供当前用户、账户设置和业务内容插槽，不需要额外后端。 -->
<script setup lang="ts">
const { displayName } = useUserAvatar()
// 账户资料和昵称由同一会话提供。
const { localePath } = useLocalePath()
</script>
<template>
  <WorkspacePanel class="workspace-dashboard" :title="$t('productNav.workspace')">
    <template #actions>
      <NuxtLink class="page-text-link" :to="localePath('/account')">{{
        $t('accountNav.settings')
      }}</NuxtLink>
    </template>
    <a-card class="app-data-panel" :bordered="false">
      <h2 class="app-product-page__title">{{ $t('workspace.welcome', { name: displayName }) }}</h2>
      <slot />
    </a-card>
  </WorkspacePanel>
</template>
