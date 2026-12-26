<!-- 【文件职责】创作视图管理项目打开和草稿转正。 -->
<script setup lang="ts">
import EditorWorkspace from './EditorWorkspace.vue'
import { useEditorPage } from '../composables/useEditorPage'
// 项目 ID 与文档 ID 分开传递。
const { showLoading, editorDocumentId, resolvedProject, onProjectCreated, onProjectUpdated } =
  useEditorPage()
</script>

<template>
  <div v-if="showLoading" class="editor-page-loading">
    <a-spin />
  </div>
  <EditorWorkspace
    v-else
    :document-id="editorDocumentId"
    :project="resolvedProject"
    @project-created="onProjectCreated"
    @project-updated="onProjectUpdated"
  />
</template>

<style scoped lang="scss">
.editor-page-loading {
  display: grid;
  min-height: 100vh;
  place-items: center;
}
</style>
