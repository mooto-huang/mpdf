<script setup lang="ts">
import type { FieldModel } from '../../models/field'

defineProps<{
  isEditMode: boolean
  fields: FieldModel[]
  currentPage: number
  selectedFieldId: string | null
  hasSelectedField: boolean
}>()

const emit = defineEmits<{
  toggleEdit: []
  insertField: []
  copyField: []
  deleteField: []
  exportPdf: []
  locateField: [fieldId: string]
}>()

const typeLabelMap: Record<FieldModel['fieldType'], string> = {
  text: '文本框',
  checkbox: '复选框',
  radio: '单选按钮',
  choice: '下拉列表',
}
</script>

<template>
  <aside class="sidebar">
    <el-button type="primary" plain @click="emit('toggleEdit')">
      {{ isEditMode ? '退出编辑' : '编辑' }}
    </el-button>

    <el-button type="success" :disabled="!isEditMode" @click="emit('insertField')">
      插入表单域
    </el-button>

    <el-button type="info" :disabled="!isEditMode || !hasSelectedField" @click="emit('copyField')">
      复制字段
    </el-button>

    <el-button type="danger" :disabled="!isEditMode || !hasSelectedField" @click="emit('deleteField')">
      删除字段
    </el-button>

    <el-button type="warning" @click="emit('exportPdf')">导出</el-button>

    <el-divider />

    <div class="field-list-title">字段列表</div>
    <el-scrollbar class="field-list">
      <button
        v-for="field in fields"
        :key="field.id"
        type="button"
        class="field-item"
        :class="{
          active: selectedFieldId === field.id,
          muted: currentPage !== field.pageIndex + 1,
        }"
        @click="emit('locateField', field.id)"
      >
        <span class="name">{{ field.fieldName || '(未命名字段)' }}</span>
        <span class="meta">P{{ field.pageIndex + 1 }} · {{ typeLabelMap[field.fieldType] }}</span>
      </button>
    </el-scrollbar>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 200px;
  border-right: 1px solid #e5e7eb;
  background: #fff;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-list-title {
  font-size: 12px;
  color: #6b7280;
}

.field-list {
  flex: 1;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 4px;
  background: #f8fafc;
}

.field-item {
  width: 100%;
  border: 0;
  background: #fff;
  border-radius: 6px;
  margin-bottom: 6px;
  padding: 8px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
}

.field-item.active {
  outline: 1px solid #f97316;
  background: #fff7ed;
}

.field-item.muted {
  opacity: 0.72;
}

.name {
  font-size: 13px;
  color: #111827;
}

.meta {
  font-size: 11px;
  color: #6b7280;
}
</style>
