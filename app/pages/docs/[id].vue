<!-- 【文件职责】带鉴权的编辑器路由，页面 SEO 由当前文档决定。 -->
<script setup lang="ts">
import { EditorView } from '~/features/editor'
// editor layout + auth middleware；key 固定避免 /docs/:id 切换时整页 remount 丢编辑器状态
definePageMeta({
  layout: 'editor',
  middleware: 'auth',
  key: 'workspace-editor'
})
</script>
<template><EditorView /></template>
