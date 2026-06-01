<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  FolderOpened,
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ZoomIn,
  ZoomOut,
  Download,
} from '@element-plus/icons-vue'

const props = defineProps<{
  fileName: string
  currentPage: number
  pageCount: number
  scale: number
  isEditMode: boolean
}>()

const emit = defineEmits<{
  'update:page': [value: number]
  'update:scale': [value: number]
  'open-pdf': []
  'export-pdf': []
}>()

const pageInput = ref(props.currentPage)

watch(() => props.currentPage, (val) => {
  pageInput.value = val
})

const scalePercent = computed(() => Math.round(props.scale * 100))

const zoomPresets = [
  { label: '50%', value: 0.5 },
  { label: '75%', value: 0.75 },
  { label: '100%', value: 1 },
  { label: '125%', value: 1.25 },
  { label: '150%', value: 1.5 },
  { label: '200%', value: 2 },
]

const goPrev = () => {
  emit('update:page', props.currentPage - 1)
}

const goNext = () => {
  emit('update:page', props.currentPage + 1)
}

const onPageChange = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return
  emit('update:page', val)
}

const zoomIn = () => {
  emit('update:scale', Number(Math.min(props.scale + 0.1, 3).toFixed(2)))
}

const zoomOut = () => {
  emit('update:scale', Number(Math.max(props.scale - 0.1, 0.25).toFixed(2)))
}

const onScalePreset = (value: number) => {
  emit('update:scale', value)
}
</script>

<template>
  <div class="toolbar" :class="{ 'edit-mode': isEditMode }">
    <!-- 左侧：打开按钮 + 文件名 -->
    <div class="toolbar-left">
      <el-button size="small" @click="emit('open-pdf')">
        <el-icon class="btn-icon"><FolderOpened /></el-icon>
        打开
      </el-button>
      <span class="file-name">{{ fileName || '未打开文件' }}</span>
    </div>

    <!-- 中间：放大/缩小 + 分页 -->
    <div class="toolbar-center">
      <div class="toolbar-group">
        <el-button-group>
          <el-button size="small" @click="zoomOut" :disabled="scale <= 0.25">
            <el-icon><ZoomOut /></el-icon>
          </el-button>
          <el-dropdown trigger="click" @command="onScalePreset">
            <el-button size="small" class="scale-display">
              {{ scalePercent }}%
              <el-icon class="el-icon--right"><arrow-down /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="preset in zoomPresets"
                  :key="preset.value"
                  :command="preset.value"
                  :class="{ 'is-active': Math.round(scale * 100) === Math.round(preset.value * 100) }"
                >
                  {{ preset.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button size="small" @click="zoomIn" :disabled="scale >= 3">
            <el-icon><ZoomIn /></el-icon>
          </el-button>
        </el-button-group>
      </div>

      <el-divider direction="vertical" />

      <div class="toolbar-group">
        <el-button-group>
          <el-button size="small" @click="goPrev" :disabled="currentPage <= 1">
            <el-icon><ArrowLeft /></el-icon>
          </el-button>
          <el-input-number
            v-model="pageInput"
            size="small"
            :min="1"
            :max="pageCount || 1"
            :controls="false"
            class="page-input"
            @change="onPageChange"
          />
          <span class="page-total">/ {{ pageCount || 1 }}</span>
          <el-button size="small" @click="goNext" :disabled="currentPage >= pageCount">
            <el-icon><ArrowRight /></el-icon>
          </el-button>
        </el-button-group>
      </div>
    </div>

    <!-- 右侧：导出按钮 -->
    <div class="toolbar-right">
      <el-button size="small" type="success" @click="emit('export-pdf')">
        <el-icon class="btn-icon"><Download /></el-icon>
        导出 PDF
      </el-button>
    </div>

    <!-- 编辑模式指示条 -->
    <div v-if="isEditMode" class="edit-indicator" />
  </div>
</template>

<style scoped>
.toolbar {
  height: 48px;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  padding: 0 16px;
  background: #fff;
  position: relative;
  flex-shrink: 0;
}

.toolbar.edit-mode {
  border-bottom-color: transparent;
}

.toolbar-left {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: flex-start;
}

.toolbar-center {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
}

.toolbar-right {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: flex-end;
}

.toolbar-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.file-name {
  font-size: 14px;
  color: #1d2129;
  font-weight: 500;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.page-input {
  width: 52px;
}

.page-input :deep(.el-input__inner) {
  text-align: center;
  padding: 0 4px;
}

.page-total {
  font-size: 13px;
  color: #86909c;
  margin-right: 4px;
}

.scale-display {
  min-width: 80px;
  font-size: 13px;
}

.btn-icon {
  margin-right: 4px;
}

.edit-indicator {
  position: absolute;
  bottom: -3px;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, #f97316, #fb923c);
  border-radius: 0 0 2px 2px;
}

.el-dropdown-menu .is-active {
  color: #409eff;
  font-weight: 600;
}
</style>
