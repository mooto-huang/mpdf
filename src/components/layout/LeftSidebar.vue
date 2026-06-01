<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Edit,
  EditPen,
  CircleCheck,
  List,
  Document,
  Search,
  CopyDocument,
  Delete,
  Edit as EditIcon,
  Plus,
  ArrowDown,
  ArrowUp,
} from '@element-plus/icons-vue'
import type { FieldModel, FieldType } from '../../models/field'

const props = defineProps<{
  isEditMode: boolean
  fields: FieldModel[]
  currentPage: number
  selectedFieldId: string | null
  hasSelectedField: boolean
}>()

const emit = defineEmits<{
  toggleEdit: []
  insertField: []
  editField: [fieldId: string]
  copyField: [fieldId: string]
  deleteField: [fieldId: string]
  locateField: [fieldId: string]
}>()

const searchQuery = ref('')
const shortcutsExpanded = ref(false)

const typeLabelMap: Record<FieldModel['fieldType'], string> = {
  text: '文本框',
  checkbox: '复选框',
  radio: '单选按钮',
  choice: '下拉列表',
}

const filteredFields = computed(() => {
  if (!searchQuery.value.trim()) {
    return props.fields
  }
  const query = searchQuery.value.trim().toLowerCase()
  return props.fields.filter((f) => f.fieldName.toLowerCase().includes(query))
})

const onInsertField = () => {
  if (!props.isEditMode) {
    emit('toggleEdit')
  }
  emit('insertField')
}

const fieldTypeIcon: Record<FieldType, typeof Document> = {
  text: Document,
  checkbox: CircleCheck,
  radio: List,
  choice: List,
}
</script>

<template>
  <aside class="sidebar">
    <!-- 编辑模式切换 -->
    <div class="sidebar-header">
      <div class="edit-toggle">
        <span class="edit-label">编辑模式</span>
        <el-switch
          :model-value="isEditMode"
          active-color="#f97316"
          @change="emit('toggleEdit')"
        />
      </div>
      <el-button
        type="primary"
        size="small"
        @click="onInsertField"
        class="insert-btn"
      >
        <el-icon class="btn-icon"><Plus /></el-icon>
        插入字段
      </el-button>
    </div>

    <el-divider style="margin: 8px 0" />

    <!-- 搜索框 -->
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

    <!-- 字段列表 -->
    <div class="field-list-title">字段列表 ({{ fields.length }})</div>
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
          <el-icon class="type-icon" :class="`type-${field.fieldType}`">
            <component :is="fieldTypeIcon[field.fieldType]" />
          </el-icon>
          <div class="field-info">
            <span class="name">{{ field.fieldName || '(未命名字段)' }}</span>
            <span class="meta">P{{ field.pageIndex + 1 }} · {{ typeLabelMap[field.fieldType] }}</span>
          </div>
        </div>
        <div class="field-actions" v-if="isEditMode">
          <el-tooltip content="编辑" placement="top" :show-after="300">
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

      <div v-if="filteredFields.length === 0 && fields.length > 0" class="empty-hint">
        未找到匹配的字段
      </div>
      <div v-if="fields.length === 0" class="empty-hint">
        暂无字段
      </div>
    </el-scrollbar>

    <!-- 快捷键提示 -->
    <div class="shortcuts-section">
      <div class="shortcuts-toggle" @click="shortcutsExpanded = !shortcutsExpanded">
        <span>快捷键</span>
        <el-icon :size="12"><component :is="shortcutsExpanded ? ArrowUp : ArrowDown" /></el-icon>
      </div>
      <div v-if="shortcutsExpanded" class="shortcuts-list">
        <div class="shortcut-row"><kbd>Delete</kbd><span>删除字段</span></div>
        <div class="shortcut-row"><kbd>双击</kbd><span>编辑字段</span></div>
        <div class="shortcut-row"><kbd>Ctrl+Z</kbd><span>撤销</span></div>
        <div class="shortcut-row"><kbd>Ctrl+Y</kbd><span>重做</span></div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 260px;
  border-right: 1px solid #e5e7eb;
  background: #fff;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.sidebar-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.edit-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.edit-label {
  font-size: 14px;
  font-weight: 500;
  color: #1d2129;
}

.insert-btn {
  width: 100%;
}

.search-input {
  flex-shrink: 0;
}

.field-list-title {
  font-size: 12px;
  color: #86909c;
  margin-top: 4px;
  flex-shrink: 0;
}

.field-list {
  flex: 1;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 4px;
  background: #f7f8fa;
}

.field-item {
  width: 100%;
  border: 1px solid transparent;
  background: #fff;
  border-radius: 6px;
  margin-bottom: 4px;
  padding: 8px 10px;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition: all 0.15s ease;
}

.field-item:hover {
  border-color: #e5e7eb;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}

.field-item.active {
  border-color: #409eff;
  background: #ecf5ff;
  box-shadow: 0 0 0 1px #409eff;
}

.field-item.muted {
  opacity: 0.6;
}

.field-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.type-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.type-icon.type-text {
  color: #409eff;
}

.type-icon.type-checkbox {
  color: #67c23a;
}

.type-icon.type-radio {
  color: #e6a23c;
}

.type-icon.type-choice {
  color: #909399;
}

.field-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.name {
  font-size: 13px;
  color: #1d2129;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  font-size: 11px;
  color: #86909c;
}

.field-actions {
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s ease;
  flex-shrink: 0;
}

.field-item:hover .field-actions {
  opacity: 1;
}

.field-item.active .field-actions {
  opacity: 1;
}

.action-btn {
  font-size: 14px;
  color: #86909c;
  cursor: pointer;
  padding: 3px;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.action-btn:hover {
  color: #409eff;
  background: #ecf5ff;
}

.action-btn.danger:hover {
  color: #f56c6c;
  background: #fef0f0;
}

.empty-hint {
  text-align: center;
  padding: 16px 8px;
  font-size: 13px;
  color: #c0c4cc;
}

.shortcuts-section {
  flex-shrink: 0;
  border-top: 1px solid #e5e7eb;
  padding-top: 8px;
}

.shortcuts-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  font-size: 12px;
  color: #86909c;
  padding: 4px 2px;
  user-select: none;
}

.shortcuts-toggle:hover {
  color: #409eff;
}

.shortcuts-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #86909c;
  padding: 2px 0;
}

.shortcut-row kbd {
  display: inline-block;
  font-family: inherit;
  font-size: 11px;
  background: #f2f3f5;
  border: 1px solid #e5e7eb;
  border-radius: 3px;
  padding: 1px 5px;
  color: #4e5969;
  line-height: 1.4;
}
</style>
