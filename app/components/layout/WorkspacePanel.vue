<!-- 【文件职责】工作台页头、主操作与内容区。 -->
<script setup lang="ts">
defineProps<{ title: string }>()
</script>
<template>
  <section>
    <!-- 外壳不绑定具体业务动作。 -->
    <div class="app-product-page__header workspace-dashboard__header">
      <h1 class="app-product-page__title">{{ title }}</h1>
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>
