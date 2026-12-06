<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import TopToolbar from '../components/layout/TopToolbar.vue'
import LeftSidebar from '../components/layout/LeftSidebar.vue'
import WelcomeScreen from '../components/layout/WelcomeScreen.vue'
import PdfViewport from '../components/pdf/PdfViewport.vue'
import FieldEditorDialog from '../components/field/FieldEditorDialog.vue'
import FieldInspectorPanel from '../components/field/FieldInspectorPanel.vue'
import type { FieldDraft, FieldModel, FieldType } from '../models/field'
import { useDocumentStore } from '../stores/document.store'
import { useEditorStore } from '../stores/editor.store'
import { useFieldStore } from '../stores/field.store'
import { useThemeStore } from '../stores/theme.store'
import { extractPdfFields } from '../services/pdf/pdfFormService'
import { getPdfPageCount } from '../services/pdf/pdfRenderService'
import { exportPdf } from '../services/pdf/exportService'
import { createId } from '../utils/id'

const documentStore = useDocumentStore()
const editorStore = useEditorStore()
const fieldStore = useFieldStore()
useThemeStore()

const preparing = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const dialogInitialType = ref<FieldType>('text')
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

const loadPdfFile = async (file: File) => {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) {
    ElMessage.warning('请选择有效的 PDF 文件')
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
  }
}

const onSelectPdf = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) {
    return
  }

  try {
    await loadPdfFile(file)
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

const onInsertField = (fieldType: FieldType = 'text') => {
  dialogMode.value = 'create'
  dialogInitialType.value = fieldType
  editingField.value = null
  dialogVisible.value = true
}

const cloneField = (field: FieldModel): FieldModel => ({
  ...field,
  sourceFieldName: undefined,
  sourceWidgetIndex: undefined,
  rectPdf: { ...field.rectPdf },
  appearance: { ...field.appearance },
  flags: { ...field.flags },
  options: field.options ? [...field.options] : undefined,
  radio: field.radio ? { ...field.radio } : undefined,
})

const onCopySelectedField = (fieldId?: string) => {
  const targetId = fieldId ?? editorStore.selectedFieldId
  if (!editorStore.isEditMode || !targetId) {
    return
  }
  const field = fieldStore.fields.find((item) => item.id === targetId)
  if (!field) {
    return
  }
  copiedField.value = cloneField(field)
  ElMessage.success('已复制字段，可使用 Ctrl/Cmd+V 粘贴')
}

const onDeleteSelectedField = (fieldId?: string) => {
  const targetId = fieldId ?? editorStore.selectedFieldId
  if (!editorStore.isEditMode || !targetId) {
    return
  }
  fieldStore.removeField(targetId)
  if (editorStore.selectedFieldId === targetId) {
    editorStore.setSelectedFieldId(null)
  }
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
    return
  }

  // Ctrl+Z: 撤销
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault()
    fieldStore.undo()
    return
  }

  // Ctrl+Y 或 Ctrl+Shift+Z: 重做
  if (key === 'y' || (key === 'z' && event.shiftKey)) {
    event.preventDefault()
    fieldStore.redo()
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

const onMoveFieldPage = (fieldId: string, pageIndex: number) => {
  const target = fieldStore.fields.find((item) => item.id === fieldId)
  if (!target) {
    return
  }
  const pageSize = documentStore.pageSizes[pageIndex]
  const clampedRect = pageSize
    ? {
        ...target.rectPdf,
        x: Math.min(Math.max(target.rectPdf.x, 0), Math.max(0, pageSize.width - target.rectPdf.width)),
        y: Math.min(Math.max(target.rectPdf.y, 0), Math.max(0, pageSize.height - target.rectPdf.height)),
      }
    : target.rectPdf
  fieldStore.updateField(fieldId, { pageIndex, rectPdf: clampedRect })
  documentStore.setCurrentPage(pageIndex + 1)
}

const toFieldModel = (draft: FieldDraft): FieldModel => {
  const currentSize = documentStore.pageSizes[documentStore.currentPage - 1]
  const fallbackWidth = draft.fieldType === 'checkbox' || draft.fieldType === 'radio' ? 28 : 160
  const fallbackHeight = draft.fieldType === 'checkbox' || draft.fieldType === 'radio' ? 28 : 32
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
      textColor: draft.textColor,
      borderColor: draft.borderColor,
      backgroundColor: draft.backgroundColor,
      align: draft.align,
      fontFamily: draft.fontFamily,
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
    const created = toFieldModel(draft)
    fieldStore.addField(created)
    editorStore.setSelectedFieldId(created.id)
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
      textColor: draft.textColor,
      borderColor: draft.borderColor,
      backgroundColor: draft.backgroundColor,
      align: draft.align,
      fontFamily: draft.fontFamily,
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
    editorStore.setMode('view')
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
      :is-edit-mode="editorStore.isEditMode"
      :has-document="hasDocument"
      :field-count="fieldStore.fields.length"
      :can-undo="fieldStore.canUndo"
      :can-redo="fieldStore.canRedo"
      @open-pdf="openFilePicker"
      @update:page="documentStore.setCurrentPage"
      @update:scale="documentStore.setScale"
      @export-pdf="onExport"
      @toggle-edit="onToggleEdit"
      @undo="fieldStore.undo()"
      @redo="fieldStore.redo()"
    />

    <!-- 空状态引导界面 -->
    <WelcomeScreen
      v-if="!hasDocument"
      @open-pdf="openFilePicker"
      @drop-pdf="loadPdfFile"
    />

    <!-- 三栏主编辑工作台 -->
    <template v-else>
      <div class="body">
        <LeftSidebar
          :is-edit-mode="editorStore.isEditMode"
          :fields="sortedFields"
          :current-page="documentStore.currentPage"
          :selected-field-id="editorStore.selectedFieldId"
          :has-selected-field="hasSelectedField"
          @toggle-edit="onToggleEdit"
          @insert-field="onInsertField"
          @edit-field="onEditField"
          @copy-field="onCopySelectedField"
          @delete-field="onDeleteSelectedField"
          @locate-field="onLocateField"
        />

        <div class="content">
          <PdfViewport
            :pdf-bytes="documentStore.pdfBytes!"
            :page-number="documentStore.currentPage"
            :scale="documentStore.scale"
            :can-edit="editorStore.isEditMode"
            :selected-field="selectedField"
            @page-meta="onPageMeta"
            @edit-field="onEditField"
            @clear-selection="editorStore.setSelectedFieldId(null)"
          />
        </div>

        <FieldInspectorPanel
          :field="selectedField"
          :is-edit-mode="editorStore.isEditMode"
          :total-fields="fieldStore.fields.length"
          :current-page="documentStore.currentPage"
          :page-count="documentStore.pageCount"
          @update-field="fieldStore.updateField"
          @update-rect="fieldStore.updateRect"
          @move-field-page="onMoveFieldPage"
          @copy-field="onCopySelectedField"
          @delete-field="onDeleteSelectedField"
          @open-dialog="onEditField"
        />
      </div>
    </template>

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
      :initial-type="dialogInitialType"
      @save="onSaveField"
    />
  </div>
</template>

<style scoped>
.editor-page {
  display: flex;
  flex-direction: column;
  background: var(--bg-app);
  min-height: 100%;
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

.hidden-input {
  display: none;
}
</style>
