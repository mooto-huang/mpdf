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
  RefreshLeft,
  RefreshRight,
} from '@element-plus/icons-vue'
import { useThemeStore } from '../../stores/theme.store'

const props = defineProps<{
  fileName: string
  currentPage: number
  pageCount: number
  scale: number
  isEditMode: boolean
  hasDocument: boolean
  fieldCount: number
  canUndo: boolean
  canRedo: boolean
}>()

const emit = defineEmits<{
  'update:page': [value: number]
  'update:scale': [value: number]
  'open-pdf': []
  'export-pdf': []
  'toggle-edit': []
  undo: []
  redo: []
}>()

const themeStore = useThemeStore()
const pageInput = ref(props.currentPage)

watch(
  () => props.currentPage,
  (val) => {
    pageInput.value = val
  },
)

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
  if (props.currentPage > 1) {
    emit('update:page', props.currentPage - 1)
  }
}

const goNext = () => {
  if (props.currentPage < props.pageCount) {
    emit('update:page', props.currentPage + 1)
  }
}

const onPageChange = (val: number | undefined) => {
  if (val === undefined || Number.isNaN(val)) return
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

const setEditMode = (edit: boolean) => {
  if (!props.hasDocument || props.isEditMode === edit) {
    return
  }
  emit('toggle-edit')
}
</script>

<template>
  <header class="toolbar" :class="{ 'is-edit': isEditMode && hasDocument }">
    <!-- 左侧：品牌 + 文档胶囊 + 打开 -->
    <div class="toolbar-left">
      <div class="brand">
        <div class="brand-logo" aria-hidden="true">
          <!-- Pixel theme: 8-bit PDF icon -->
          <svg v-if="themeStore.isPixel" class="pixel-svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
            <rect x="3" y="1" width="7" height="14" fill="#ffffff" />
            <rect x="10" y="4" width="3" height="11" fill="#ffffff" />
            <rect x="10" y="1" width="1" height="3" fill="#c7d2fe" />
            <rect x="11" y="2" width="1" height="2" fill="#c7d2fe" />
            <rect x="5" y="5" width="6" height="2" fill="#4f46e5" />
            <rect x="5" y="9" width="4" height="2" fill="#10b981" />
          </svg>
          <!-- Modern theme: crisp vector badge -->
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="modern-svg">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
        </div>
        <span class="brand-name">{{ themeStore.isPixel ? 'MPDF STUDIO' : 'MPDF Studio' }}</span>
      </div>

      <span class="v-sep" />

      <div v-if="hasDocument" class="file-pill" :title="fileName">
        <span class="file-dot" />
        <span class="file-name">{{ fileName }}</span>
        <span class="page-chip tabular-nums">{{ pageCount || 1 }} 页</span>
      </div>

      <button type="button" class="studio-btn open-btn" @click="emit('open-pdf')">
        <el-icon><FolderOpened /></el-icon>
        <span>{{ hasDocument ? '打开' : '打开 PDF' }}</span>
      </button>
    </div>

    <!-- 中间：模式切换 + 撤销重做 + 缩放 + 分页 -->
    <div class="toolbar-center" :class="{ disabled: !hasDocument }">
      <!-- 分段式模式切换 -->
      <div class="mode-switch" role="group" aria-label="编辑模式切换">
        <button
          type="button"
          class="mode-btn"
          :class="{ active: hasDocument && !isEditMode }"
          :disabled="!hasDocument"
          @click="setEditMode(false)"
        >
          预览
        </button>
        <button
          type="button"
          class="mode-btn"
          :class="{ active: hasDocument && isEditMode }"
          :disabled="!hasDocument"
          @click="setEditMode(true)"
        >
          编辑模式
        </button>
      </div>

      <span class="v-sep hide-sm" />

      <!-- 撤销 / 重做 -->
      <div class="history-group hide-sm">
        <button
          type="button"
          class="studio-btn icon-only"
          title="撤销 (Ctrl+Z)"
          :disabled="!hasDocument || !isEditMode || !canUndo"
          @click="emit('undo')"
        >
          <el-icon><RefreshLeft /></el-icon>
        </button>
        <button
          type="button"
          class="studio-btn icon-only"
          title="重做 (Ctrl+Y)"
          :disabled="!hasDocument || !isEditMode || !canRedo"
          @click="emit('redo')"
        >
          <el-icon><RefreshRight /></el-icon>
        </button>
      </div>

      <!-- 缩放胶囊 -->
      <div class="capsule-group">
        <button
          type="button"
          class="capsule-btn"
          title="缩小"
          :disabled="!hasDocument || scale <= 0.25"
          @click="zoomOut"
        >
          <el-icon><ZoomOut /></el-icon>
        </button>

        <el-dropdown trigger="click" :disabled="!hasDocument" @command="onScalePreset">
          <button type="button" class="capsule-mid tabular-nums" :disabled="!hasDocument">
            <span>{{ scalePercent }}%</span>
            <el-icon class="chevron"><ArrowDown /></el-icon>
          </button>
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

        <button
          type="button"
          class="capsule-btn"
          title="放大"
          :disabled="!hasDocument || scale >= 3"
          @click="zoomIn"
        >
          <el-icon><ZoomIn /></el-icon>
        </button>
      </div>

      <!-- 分页控制器 -->
      <div class="capsule-group">
        <button
          type="button"
          class="capsule-btn"
          title="上一页"
          :disabled="!hasDocument || currentPage <= 1"
          @click="goPrev"
        >
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <div class="page-box tabular-nums">
          <el-input-number
            v-model="pageInput"
            size="small"
            :min="1"
            :max="pageCount || 1"
            :controls="false"
            :disabled="!hasDocument"
            class="page-input"
            @change="onPageChange"
          />
          <span class="page-total">/ {{ pageCount || 0 }}</span>
        </div>
        <button
          type="button"
          class="capsule-btn"
          title="下一页"
          :disabled="!hasDocument || currentPage >= pageCount"
          @click="goNext"
        >
          <el-icon><ArrowRight /></el-icon>
        </button>
      </div>
    </div>

    <!-- 右侧：字段统计 + 主题切换按钮 + 导出 PDF -->
    <div class="toolbar-right">
      <div v-if="hasDocument" class="field-stat hide-md tabular-nums">
        <span class="stat-dot" />
        <span>{{ fieldCount }} 个字段</span>
      </div>

      <!-- 主题切换按钮 -->
      <button
        type="button"
        class="studio-btn theme-toggle-btn"
        :class="{ 'is-pixel-active': themeStore.isPixel }"
        :title="themeStore.isPixel ? '切换为现代工作室主题' : '切换为复古像素游戏主题'"
        @click="themeStore.toggleTheme()"
      >
        <svg v-if="themeStore.isPixel" class="theme-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
          <rect x="2" y="4" width="12" height="8" fill="currentColor" />
          <rect x="4" y="6" width="2" height="4" fill="#faf6ee" />
          <rect x="3" y="7" width="4" height="2" fill="#faf6ee" />
          <rect x="10" y="6" width="2" height="2" fill="#f59e0b" />
          <rect x="11" y="8" width="2" height="2" fill="#10b981" />
        </svg>
        <svg v-else class="theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="2" y="6" width="20" height="12" rx="4" />
          <path d="M7 12h4M9 10v4" />
          <circle cx="15.5" cy="11" r="1" fill="currentColor" />
          <circle cx="17.5" cy="13" r="1" fill="currentColor" />
        </svg>
        <span>{{ themeStore.isPixel ? '像素风' : '现代风' }}</span>
      </button>

      <button
        type="button"
        class="studio-btn export-btn"
        :disabled="!hasDocument"
        @click="emit('export-pdf')"
      >
        <svg v-if="themeStore.isPixel" class="pixel-floppy" viewBox="0 0 16 16" shape-rendering="crispEdges">
          <rect x="1" y="1" width="14" height="14" fill="#ffffff" />
          <rect x="4" y="1" width="7" height="5" fill="#4f46e5" />
          <rect x="4" y="9" width="8" height="6" fill="#c7d2fe" />
        </svg>
        <el-icon v-else><Download /></el-icon>
        <span>导出 PDF</span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.toolbar {
  height: 52px;
  background: var(--bg-topbar);
  border-bottom: var(--border-width) solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 14px;
  position: relative;
  flex-shrink: 0;
  z-index: 20;
}

.toolbar-left,
.toolbar-center,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.toolbar-left {
  flex: 1 1 0;
}

.toolbar-center {
  flex: 0 0 auto;
}

.toolbar-center.disabled {
  opacity: 0.55;
}

.toolbar-right {
  flex: 1 1 0;
  justify-content: flex-end;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.brand-logo {
  width: 30px;
  height: 30px;
  background: var(--accent);
  color: var(--accent-fg);
  border-radius: var(--radius-md);
  border: var(--border-width) solid var(--border-color);
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pixel-svg {
  width: 18px;
  height: 18px;
}

.modern-svg {
  width: 16px;
  height: 16px;
}

.brand-name {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text-primary);
  white-space: nowrap;
}

:root[data-theme='pixel'] .brand-name {
  letter-spacing: 0.04em;
  font-weight: 800;
}

.v-sep {
  width: 1px;
  height: 18px;
  background: var(--border-color);
  flex-shrink: 0;
}

.file-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  min-width: 0;
}

.file-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--success);
  flex-shrink: 0;
}

.file-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.page-chip {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: var(--radius-xs);
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  color: var(--text-muted);
  font-weight: 600;
  flex-shrink: 0;
}

.studio-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  color: var(--text-primary);
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.08s ease;
}

.studio-btn:hover:not(:disabled) {
  background: var(--bg-hover);
}

.studio-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.studio-btn.icon-only {
  width: 30px;
  padding: 0;
}

.mode-switch {
  display: inline-flex;
  padding: 2px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-md);
}

.mode-btn {
  height: 26px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mode-btn.active {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--border-color);
  box-shadow: var(--shadow-sm);
}

.history-group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.capsule-group {
  display: inline-flex;
  align-items: center;
  height: 30px;
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}

.capsule-btn {
  width: 28px;
  height: 100%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.capsule-btn:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.capsule-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.capsule-mid {
  height: 28px;
  padding: 0 8px;
  border: none;
  border-left: 1px solid var(--border-color);
  border-right: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.capsule-mid:hover:not(:disabled) {
  background: var(--bg-hover);
}

.chevron {
  font-size: 10px;
  color: var(--text-muted);
}

.page-box {
  display: inline-flex;
  align-items: center;
  height: 100%;
  padding: 0 6px;
  border-left: 1px solid var(--border-color);
  border-right: 1px solid var(--border-color);
  gap: 4px;
}

.page-input {
  width: 38px;
}

.page-input :deep(.el-input__wrapper) {
  box-shadow: none !important;
  padding: 0 2px;
  background: transparent;
}

.page-input :deep(.el-input__inner) {
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  height: 22px;
}

.page-total {
  font-size: 12px;
  color: var(--text-muted);
}

.field-stat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.stat-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--success);
}

.theme-toggle-btn {
  background: var(--bg-panel);
}

.theme-toggle-btn.is-pixel-active {
  background: #fef3c7;
  color: #272448;
}

.theme-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

.export-btn {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--border-color);
  box-shadow: var(--shadow-btn);
  padding: 0 12px;
}

.export-btn:hover:not(:disabled) {
  background: var(--accent-hover);
}

.pixel-floppy {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.el-dropdown-menu .is-active {
  color: var(--accent);
  font-weight: 700;
}

@media (max-width: 1120px) {
  .hide-md {
    display: none;
  }
}

@media (max-width: 880px) {
  .hide-sm {
    display: none;
  }
}
</style>
