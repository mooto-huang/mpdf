<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Search,
  CopyDocument,
  Delete,
  Edit as EditIcon,
  ArrowDown,
  ArrowUp,
} from '@element-plus/icons-vue'
import type { FieldModel, FieldType } from '../../models/field'
import { useThemeStore } from '../../stores/theme.store'

const props = defineProps<{
  isEditMode: boolean
  fields: FieldModel[]
  currentPage: number
  selectedFieldId: string | null
  hasSelectedField: boolean
}>()

const emit = defineEmits<{
  toggleEdit: []
  insertField: [fieldType: FieldType]
  editField: [fieldId: string]
  copyField: [fieldId: string]
  deleteField: [fieldId: string]
  locateField: [fieldId: string]
}>()

const themeStore = useThemeStore()
const searchQuery = ref('')
const shortcutsExpanded = ref(false)

const paletteItems: Array<{ type: FieldType; label: string; glyph: string; tone: string }> = [
  { type: 'text', label: '文本框', glyph: 'T', tone: 'text' },
  { type: 'checkbox', label: '复选框', glyph: '✓', tone: 'checkbox' },
  { type: 'radio', label: '单选框', glyph: '◉', tone: 'radio' },
  { type: 'choice', label: '下拉列表', glyph: '▾', tone: 'choice' },
]

const typeLabelMap: Record<FieldType, string> = {
  text: '文本框',
  checkbox: '复选框',
  radio: '单选框',
  choice: '下拉列表',
}

const typeGlyphMap: Record<FieldType, string> = {
  text: 'T',
  checkbox: '✓',
  radio: '◉',
  choice: '▾',
}

const filteredFields = computed(() => {
  if (!searchQuery.value.trim()) {
    return props.fields
  }
  const query = searchQuery.value.trim().toLowerCase()
  return props.fields.filter((f) => f.fieldName.toLowerCase().includes(query))
})

const onInsertByType = (fieldType: FieldType) => {
  if (!props.isEditMode) {
    emit('toggleEdit')
  }
  emit('insertField', fieldType)
}
</script>

<template>
  <aside class="sidebar">
    <!-- 添加表单域 2x2 组件面板 -->
    <div class="palette-section">
      <div class="section-head">
        <span class="section-title">添加表单域</span>
        <span class="section-hint">{{ themeStore.isPixel ? 'ITEMS' : '点击插入' }}</span>
      </div>
      <div class="palette-grid">
        <button
          v-for="item in paletteItems"
          :key="item.type"
          type="button"
          class="studio-btn palette-tile"
          @click="onInsertByType(item.type)"
        >
          <span class="tile-glyph" :class="`tone-${item.tone}`">{{ item.glyph }}</span>
          <span class="tile-label">{{ item.label }}</span>
        </button>
      </div>
    </div>

    <!-- 搜索框 -->
    <div class="search-section">
      <el-input
        v-model="searchQuery"
        placeholder="搜索字段..."
        size="small"
        clearable
        class="search-input"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </div>

    <!-- 字段图层列表 -->
    <div class="list-header">
      <span>{{ themeStore.isPixel ? '字段图层树' : '字段图层' }}</span>
      <span class="count-pill tabular-nums">{{ filteredFields.length }}/{{ fields.length }}</span>
    </div>

    <el-scrollbar class="field-list">
      <div
        v-for="field in filteredFields"
        :key="field.id"
        class="field-item"
        :class="{
          active: selectedFieldId === field.id,
          muted: currentPage !== field.pageIndex + 1,
        }"
        @click="emit('locateField', field.id)"
      >
        <div class="field-main">
          <span v-if="themeStore.isPixel" class="pixel-cursor" :class="{ visible: selectedFieldId === field.id }">
            ▶
          </span>
          <span class="type-badge" :class="`tone-${field.fieldType}`">
            {{ typeGlyphMap[field.fieldType] }}
          </span>
          <div class="field-info">
            <span class="name">{{ field.fieldName || '(未命名字段)' }}</span>
            <span class="meta">{{ typeLabelMap[field.fieldType] }}</span>
          </div>
        </div>

        <div class="field-right">
          <span v-if="field.flags.required" class="req-dot" title="必填字段" />
          <span class="page-tag tabular-nums">P{{ field.pageIndex + 1 }}</span>
          <div v-if="isEditMode" class="field-actions">
            <el-tooltip content="弹窗详情" placement="top" :show-after="300">
              <el-icon class="action-btn" @click.stop="emit('editField', field.id)"><EditIcon /></el-icon>
            </el-tooltip>
            <el-tooltip content="复制" placement="top" :show-after="300">
              <el-icon class="action-btn" @click.stop="emit('copyField', field.id)"><CopyDocument /></el-icon>
            </el-tooltip>
            <el-tooltip content="删除" placement="top" :show-after="300">
              <el-icon class="action-btn danger" @click.stop="emit('deleteField', field.id)"><Delete /></el-icon>
            </el-tooltip>
          </div>
        </div>
      </div>

      <div v-if="filteredFields.length === 0 && fields.length > 0" class="empty-hint">
        未找到匹配的字段
      </div>
      <div v-if="fields.length === 0" class="empty-hint">
        暂无字段，点击上方组件插入
      </div>
    </el-scrollbar>

    <!-- 快捷键提示 -->
    <div class="shortcuts-section">
      <div class="shortcuts-toggle" @click="shortcutsExpanded = !shortcutsExpanded">
        <span>快捷键参考</span>
        <el-icon :size="12"><component :is="shortcutsExpanded ? ArrowUp : ArrowDown" /></el-icon>
      </div>
      <div v-if="shortcutsExpanded" class="shortcuts-list">
        <div class="shortcut-row"><kbd>方向键</kbd><span>微调位置 (Shift×10)</span></div>
        <div class="shortcut-row"><kbd>Ctrl+C / V</kbd><span>复制 / 粘贴</span></div>
        <div class="shortcut-row"><kbd>Delete</kbd><span>删除选中字段</span></div>
        <div class="shortcut-row"><kbd>Ctrl+Z / Y</kbd><span>撤销 / 重做</span></div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 264px;
  border-right: var(--border-width) solid var(--border-color);
  background: var(--bg-sidebar);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
}

.palette-section {
  padding: 12px;
  border-bottom: var(--border-width) solid var(--border-color);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-primary);
}

.section-hint {
  font-size: 11px;
  color: var(--text-muted);
  font-family: var(--mono);
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.palette-tile {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.08s ease;
}

.palette-tile:hover {
  border-color: var(--accent);
  background: var(--bg-hover);
}

.tile-glyph {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
  flex-shrink: 0;
}

.tile-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tone-text {
  background: rgba(79, 70, 229, 0.14);
  color: #4f46e5;
}

.tone-checkbox {
  background: rgba(16, 185, 129, 0.15);
  color: #059669;
}

.tone-radio {
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.tone-choice {
  background: rgba(124, 58, 237, 0.14);
  color: #7c3aed;
}

:root[data-theme='pixel'] .tile-glyph,
:root[data-theme='pixel'] .type-badge {
  border: 1px solid #272448;
  color: #ffffff;
}

:root[data-theme='pixel'] .tone-text {
  background: #4f46e5;
}

:root[data-theme='pixel'] .tone-checkbox {
  background: #10b981;
}

:root[data-theme='pixel'] .tone-radio {
  background: #f59e0b;
}

:root[data-theme='pixel'] .tone-choice {
  background: #7c3aed;
}

.search-section {
  padding: 10px 12px 6px;
}

.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 12px 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}

.count-pill {
  font-family: var(--mono);
  font-size: 11px;
}

.field-list {
  flex: 1;
  min-height: 0;
  padding: 0 8px 8px;
}

.field-item {
  width: 100%;
  border: var(--border-width) solid transparent;
  background: transparent;
  border-radius: var(--radius-md);
  margin-bottom: 4px;
  padding: 7px 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  transition: all 0.15s ease;
}

.field-item:hover {
  background: var(--bg-card);
  border-color: var(--border-color);
}

.field-item.active {
  background: var(--bg-active);
  border-color: var(--accent);
  box-shadow: var(--shadow-sm);
}

:root[data-theme='pixel'] .field-item.active {
  border-color: #272448;
}

.field-item.muted {
  opacity: 0.62;
}

.field-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.pixel-cursor {
  font-size: 10px;
  color: var(--accent);
  opacity: 0;
  width: 10px;
  flex-shrink: 0;
}

.pixel-cursor.visible {
  opacity: 1;
}

.type-badge {
  width: 22px;
  height: 22px;
  border-radius: var(--radius-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  flex-shrink: 0;
}

.field-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.name {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  font-size: 11px;
  color: var(--text-muted);
}

.field-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.req-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--danger);
}

.page-tag {
  font-size: 10px;
  font-family: var(--mono);
  font-weight: 700;
  padding: 1px 5px;
  border-radius: var(--radius-xs);
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.field-actions {
  display: none;
  align-items: center;
  gap: 2px;
}

.field-item:hover .field-actions,
.field-item.active .field-actions {
  display: flex;
}

.field-item:hover .page-tag,
.field-item.active .page-tag {
  display: none;
}

.action-btn {
  font-size: 13px;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px;
  border-radius: var(--radius-xs);
}

.action-btn:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.action-btn.danger:hover {
  color: var(--danger);
  background: rgba(239, 68, 68, 0.12);
}

.empty-hint {
  text-align: center;
  padding: 20px 8px;
  font-size: 12px;
  color: var(--text-muted);
}

.shortcuts-section {
  flex-shrink: 0;
  border-top: var(--border-width) solid var(--border-color);
  background: var(--bg-panel);
  padding: 8px 12px;
}

.shortcuts-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
  user-select: none;
}

.shortcuts-toggle:hover {
  color: var(--accent);
}

.shortcuts-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 8px;
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}

.shortcut-row kbd {
  font-family: var(--mono);
  font-size: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-xs);
  padding: 1px 5px;
  color: var(--text-primary);
}
</style>
