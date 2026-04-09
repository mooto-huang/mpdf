<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDocumentStore } from '../stores/document.store'
import { useFieldStore } from '../stores/field.store'
import { useEditorStore } from '../stores/editor.store'

const router = useRouter()
const documentStore = useDocumentStore()
const fieldStore = useFieldStore()
const editorStore = useEditorStore()

const loading = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

const openFilePicker = () => {
  inputRef.value?.click()
}

const onSelectPdf = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) {
    return
  }

  loading.value = true
  try {
    const buffer = await file.arrayBuffer()
    documentStore.setDocument(new Uint8Array(buffer), file.name)
    fieldStore.clear()
    editorStore.setMode('view')
    await router.push('/editor')
  } finally {
    loading.value = false
    target.value = ''
  }
}
</script>

<template>
  <div class="home-page page-fill">
    <el-card class="card">
      <h1>PDF 表单编辑器</h1>
      <p class="desc">打开 PDF 文件后进入查看与编辑页面。</p>

      <el-button type="primary" size="large" :loading="loading" @click="openFilePicker">
        打开 PDF 文件
      </el-button>
      <input ref="inputRef" class="hidden-input" type="file" accept="application/pdf" @change="onSelectPdf" />
    </el-card>
  </div>
</template>

<style scoped>
.home-page {
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%);
}

.card {
  width: min(560px, 90vw);
  text-align: center;
}

.desc {
  color: #6b7280;
  margin-bottom: 20px;
}

.hidden-input {
  display: none;
}
</style>
