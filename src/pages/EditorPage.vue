<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import TopToolbar from '../components/layout/TopToolbar.vue'
import LeftSidebar from '../components/layout/LeftSidebar.vue'
import PdfViewport from '../components/pdf/PdfViewport.vue'
import FieldEditorDialog from '../components/field/FieldEditorDialog.vue'
import type { FieldDraft, FieldModel } from '../models/field'
import { useDocumentStore } from '../stores/document.store'
import { useEditorStore } from '../stores/editor.store'
import { useFieldStore } from '../stores/field.store'
import { extractPdfFields } from '../services/pdf/pdfFormService'
import { getPdfPageCount } from '../services/pdf/pdfRenderService'
import { exportPdf } from '../services/pdf/exportService'
import { createId } from '../utils/id'

const documentStore = useDocumentStore()
const editorStore = useEditorStore()
const fieldStore = useFieldStore()

const preparing = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const editingField = ref<FieldModel | null>(null)
const copiedField = ref<FieldModel | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const hasDocument = computed(() => Boolean(documentStore.pdfBytes))
const sortedFields = computed(() =>
  [...fieldStore.fields].sort((a, b) => {
    if (a.pageIndex !== b.pageIndex) {
      return a.pageIndex - b.pageIndex
    }
    return a.fieldName.localeCompare(b.fieldName)
  }),
)
const selectedField = computed(
  () => fieldStore.fields.find((item) => item.id === editorStore.selectedFieldId) ?? null,
)

const hasSelectedField = computed(() => Boolean(selectedField.value))

const prepareEditorData = async () => {
  if (!documentStore.pdfBytes) {
    return
  }

  preparing.value = true
  try {
    const pageCount = await getPdfPageCount(documentStore.pdfBytes)
    documentStore.setPageCount(pageCount)

    let fields: FieldModel[] = []
    try {
      fields = await extractPdfFields(documentStore.pdfBytes)
    } catch (fieldError) {
      console.error('[EditorPage] extractPdfFields failed:', fieldError)
      fields = []
      ElMessage.warning(
        fieldError instanceof Error
          ? `表单字段解析失败，已降级为仅预览：${fieldError.message}`
          : '表单字段解析失败，已降级为仅预览',
      )
    }

    fieldStore.setFields(fields)
  } catch (error) {
    console.error('[EditorPage] prepareEditorData failed:', error)
    ElMessage.error(error instanceof Error ? error.message : 'PDF 初始化失败')
  } finally {
    preparing.value = false
  }
}

const openFilePicker = () => {
  fileInputRef.value?.click()
}

const onSelectPdf = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) {
    return
  }

  try {
    const buffer = await file.arrayBuffer()
    documentStore.setDocument(new Uint8Array(buffer), file.name)
    fieldStore.clear()
    editorStore.setMode('view')
    editorStore.setSelectedFieldId(null)
    copiedField.value = null
    await prepareEditorData()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '打开 PDF 失败')
  } finally {
    target.value = ''
  }
}

const onToggleEdit = () => {
  if (editorStore.isEditMode) {
    editorStore.setSelectedFieldId(null)
  }
  editorStore.toggleMode()
}

const onInsertField = () => {
  dialogMode.value = 'create'
  editingField.value = null
  dialogVisible.value = true
}

const cloneField = (field: FieldModel): FieldModel => ({
  ...field,
  rectPdf: { ...field.rectPdf },
  appearance: { ...field.appearance },
  flags: { ...field.flags },
  options: field.options ? [...field.options] : undefined,
  radio: field.radio ? { ...field.radio } : undefined,
})

const onCopySelectedField = () => {
  if (!editorStore.isEditMode || !selectedField.value) {
    return
  }
  copiedField.value = cloneField(selectedField.value)
  ElMessage.success('已复制字段，可使用 Ctrl/Cmd+V 粘贴')
}

const onDeleteSelectedField = () => {
  if (!editorStore.isEditMode || !selectedField.value) {
    return
  }
  const targetId = selectedField.value.id
  fieldStore.removeField(targetId)
  editorStore.setSelectedFieldId(null)
  ElMessage.success('字段已删除')
}

const onPasteCopiedField = () => {
  if (!editorStore.isEditMode || !copiedField.value) {
    return
  }

  const pasted = cloneField(copiedField.value)
  pasted.id = createId()
  pasted.pageIndex = documentStore.currentPage - 1
  pasted.rectPdf = {
    ...pasted.rectPdf,
    x: pasted.rectPdf.x + 10,
    y: pasted.rectPdf.y + 10,
  }

  fieldStore.addField(pasted)
  editorStore.setSelectedFieldId(pasted.id)
  ElMessage.success('字段已粘贴')
}

const nudgeSelectedField = (deltaX: number, deltaY: number) => {
  if (!editorStore.isEditMode || !selectedField.value) {
    return
  }

  const field = selectedField.value
  const pageSize = documentStore.pageSizes[field.pageIndex]

  const maxX = pageSize ? Math.max(0, pageSize.width - field.rectPdf.width) : Number.POSITIVE_INFINITY
  const maxY = pageSize ? Math.max(0, pageSize.height - field.rectPdf.height) : Number.POSITIVE_INFINITY

  const nextX = Math.min(Math.max(field.rectPdf.x + deltaX, 0), maxX)
  const nextY = Math.min(Math.max(field.rectPdf.y + deltaY, 0), maxY)

  fieldStore.updateRect(field.id, {
    ...field.rectPdf,
    x: nextX,
    y: nextY,
  })
}

const shouldIgnoreShortcut = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || target.isContentEditable
}

const onWindowKeydown = (event: KeyboardEvent) => {
  if (shouldIgnoreShortcut(event.target)) {
    return
  }

  if (!editorStore.isEditMode) {
    return
  }

  const nudgeStep = event.shiftKey ? 10 : 1
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    nudgeSelectedField(-nudgeStep, 0)
    return
  }

  if (event.key === 'ArrowRight') {
    event.preventDefault()
    nudgeSelectedField(nudgeStep, 0)
    return
  }

  // PDF 坐标系中 y 轴向上，页面视觉向上移动需增加 y。
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    nudgeSelectedField(0, nudgeStep)
    return
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    nudgeSelectedField(0, -nudgeStep)
    return
  }

  if (event.key === 'Delete' || event.key === 'Backspace') {
    if (hasSelectedField.value) {
      event.preventDefault()
      onDeleteSelectedField()
    }
    return
  }

  const isMeta = event.ctrlKey || event.metaKey
  if (!isMeta) {
    return
  }

  const key = event.key.toLowerCase()
  if (key === 'c' && hasSelectedField.value) {
    event.preventDefault()
    onCopySelectedField()
    return
  }

  if (key === 'v' && copiedField.value) {
    event.preventDefault()
    onPasteCopiedField()
  }
}

const onEditField = (fieldId: string) => {
  const field = fieldStore.fields.find((item) => item.id === fieldId) ?? null
  if (!field) {
    return
  }
  dialogMode.value = 'edit'
  editingField.value = field
  dialogVisible.value = true
}

const onLocateField = (fieldId: string) => {
  const field = fieldStore.fields.find((item) => item.id === fieldId)
  if (!field) {
    return
  }
  documentStore.setCurrentPage(field.pageIndex + 1)
  editorStore.setSelectedFieldId(field.id)
}

const toFieldModel = (draft: FieldDraft): FieldModel => {
  const currentSize = documentStore.pageSizes[documentStore.currentPage - 1]
  const fallbackWidth = 160
  const fallbackHeight = 32
  const centerX = currentSize ? Math.max((currentSize.width - fallbackWidth) / 2, 0) : 72
  const centerY = currentSize ? Math.max((currentSize.height - fallbackHeight) / 2, 0) : 72

  return {
    id: createId(),
    fieldType: draft.fieldType,
    fieldName: draft.fieldName,
    pageIndex: documentStore.currentPage - 1,
    rectPdf: {
      x: centerX,
      y: centerY,
      width: fallbackWidth,
      height: fallbackHeight,
    },
    flags: {
      readOnly: draft.readOnly,
      required: draft.required,
      visibility: draft.visibility,
    },
    appearance: {
      fontSize: draft.fontSize,
      autoSize: draft.autoSize,
      borderColor: draft.borderColor,
      backgroundColor: draft.backgroundColor,
      align: draft.align,
    },
    defaultValue:
      draft.fieldType === 'checkbox'
        ? Boolean(draft.defaultValue)
        : typeof draft.defaultValue === 'string'
          ? draft.defaultValue
          : '',
    multiline: draft.multiline,
    maxLen: draft.maxLen,
    options: draft.fieldType === 'choice' ? (draft.optionsText?.split(/\r?\n/) ?? []) : undefined,
    radio:
      draft.fieldType === 'radio'
        ? {
            groupName: draft.radioGroupName || draft.fieldName,
            optionValue: draft.radioOptionValue || 'option-1',
          }
        : undefined,
  }
}

const onSaveField = (draft: FieldDraft) => {
  if (dialogMode.value === 'create') {
    fieldStore.addField(toFieldModel(draft))
    return
  }

  if (!editingField.value) {
    return
  }

  fieldStore.updateField(editingField.value.id, {
    fieldName: draft.fieldName,
    fieldType: draft.fieldType,
    defaultValue:
      draft.fieldType === 'checkbox'
        ? Boolean(draft.defaultValue)
        : typeof draft.defaultValue === 'string'
          ? draft.defaultValue
          : '',
    flags: {
      readOnly: draft.readOnly,
      required: draft.required,
      visibility: draft.visibility,
    },
    appearance: {
      fontSize: draft.fontSize,
      autoSize: draft.autoSize,
      borderColor: draft.borderColor,
      backgroundColor: draft.backgroundColor,
      align: draft.align,
    },
    multiline: draft.multiline,
    maxLen: draft.maxLen,
    options: draft.fieldType === 'choice' ? (draft.optionsText?.split(/\r?\n/) ?? []) : undefined,
    radio:
      draft.fieldType === 'radio'
        ? {
            groupName: draft.radioGroupName || draft.fieldName,
            optionValue: draft.radioOptionValue || 'option-1',
          }
        : undefined,
  })
}

const onExport = async () => {
  if (editorStore.isEditMode) {
    ElMessage.warning('请先退出编辑模式后再导出')
    return
  }

  if (!documentStore.pdfBytes) {
    ElMessage.warning('请先打开 PDF 文件')
    return
  }

  try {
    const exportedBytes = await exportPdf(documentStore.pdfBytes, fieldStore.fields)
    const normalized = new Uint8Array(exportedBytes.byteLength)
    normalized.set(exportedBytes)
    const blob = new Blob([normalized.buffer], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = documentStore.fileName.replace(/\.pdf$/i, '') + '-edited.pdf'
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '导出失败')
  }
}

const onPageMeta = (meta: { pageIndex: number; width: number; height: number }) => {
  documentStore.setPageSize(meta.pageIndex, { width: meta.width, height: meta.height })
}

watch(
  () => hasDocument.value,
  (value) => {
    if (!value) {
      fieldStore.clear()
      editorStore.setSelectedFieldId(null)
    }
  },
)

onMounted(async () => {
  if (hasDocument.value) {
    await prepareEditorData()
  }
  window.addEventListener('keydown', onWindowKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeydown)
})
</script>

<template>
  <div class="editor-page page-fill" v-loading="preparing">
    <TopToolbar
      :file-name="documentStore.fileName"
      :current-page="documentStore.currentPage"
      :page-count="documentStore.pageCount"
      :scale="documentStore.scale"
      @open-pdf="openFilePicker"
      @update:page="documentStore.setCurrentPage"
      @update:scale="documentStore.setScale"
    />

    <div class="body">
      <LeftSidebar
        :is-edit-mode="editorStore.isEditMode"
        :fields="sortedFields"
        :current-page="documentStore.currentPage"
        :selected-field-id="editorStore.selectedFieldId"
        :has-selected-field="hasSelectedField"
        @toggle-edit="onToggleEdit"
        @insert-field="onInsertField"
        @copy-field="onCopySelectedField"
        @delete-field="onDeleteSelectedField"
        @export-pdf="onExport"
        @locate-field="onLocateField"
      />

      <div class="content">
        <PdfViewport
          v-if="documentStore.pdfBytes"
          :pdf-bytes="documentStore.pdfBytes"
          :page-number="documentStore.currentPage"
          :scale="documentStore.scale"
          :can-edit="editorStore.isEditMode"
          @page-meta="onPageMeta"
          @edit-field="onEditField"
        />

        <div v-else class="empty-state">
          <el-empty description="请选择一个 PDF 文件开始编辑" />
        </div>
      </div>
    </div>

    <input
      ref="fileInputRef"
      class="hidden-input"
      type="file"
      accept="application/pdf"
      @change="onSelectPdf"
    />

    <FieldEditorDialog
      v-model="dialogVisible"
      :mode="dialogMode"
      :field="editingField"
      @save="onSaveField"
    />
  </div>
</template>

<style scoped>
.editor-page {
  display: flex;
  flex-direction: column;
  background: #f8fafc;
}

.body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.content {
  flex: 1;
  min-width: 0;
  display: flex;
}

.empty-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f8fafc;
}

.hidden-input {
  display: none;
}
</style>
