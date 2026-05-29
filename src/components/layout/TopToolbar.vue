<script setup lang="ts">
const props = defineProps<{
  fileName: string
  currentPage: number
  pageCount: number
  scale: number
}>()

const emit = defineEmits<{
  'update:page': [value: number]
  'update:scale': [value: number]
  'open-pdf': []
}>()

const goPrev = () => {
  emit('update:page', props.currentPage - 1)
}

const goNext = () => {
  emit('update:page', props.currentPage + 1)
}

const zoomIn = () => {
  emit('update:scale', Number((props.scale + 0.1).toFixed(2)))
}

const zoomOut = () => {
  emit('update:scale', Number((props.scale - 0.1).toFixed(2)))
}
</script>

<template>
  <div class="toolbar">
    <div class="left">
      <el-button type="primary" size="small" @click="emit('open-pdf')">打开 PDF</el-button>
      <el-divider direction="vertical" />
      <strong>{{ fileName || '未打开文件' }}</strong>
    </div>
    <div class="right">
      <el-button size="small" @click="goPrev" :disabled="currentPage <= 1">上一页</el-button>
      <span class="text">{{ currentPage }} / {{ pageCount || 1 }}</span>
      <el-button size="small" @click="goNext" :disabled="currentPage >= pageCount">下一页</el-button>

      <el-divider direction="vertical" />
      <el-button size="small" @click="zoomOut">缩小</el-button>
      <span class="text">{{ Math.round(scale * 100) }}%</span>
      <el-button size="small" @click="zoomIn">放大</el-button>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  height: 56px;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  background: #fff;
}

.left {
  font-size: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.text {
  font-size: 13px;
  color: #4b5563;
}
</style>
