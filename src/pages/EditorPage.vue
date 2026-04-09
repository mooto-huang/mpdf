<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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

const router = useRouter()
const documentStore = useDocumentStore()
const editorStore = useEditorStore()
const fieldStore = useFieldStore()

const preparing = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const editingField = ref<FieldModel | null>(null)

const hasDocument = computed(() => Boolean(documentStore.pdfBytes))
const sortedFields = computed(() =>
  [...fieldStore.fields].sort((a, b) => {
    if (a.pageIndex !== b.pageIndex) {
      return a.pageIndex - b.pageIndex
    }
    return a.fieldName.localeCompare(b.fieldName)
  }),
)

const prepareEditorData = async () => {
  if (!documentStore.pdfBytes) {
    return
  }

  preparing.value = true
  try {
    const [pageCount, fields] = await Promise.all([
      getPdfPageCount(documentStore.pdfBytes),
      extractPdfFields(documentStore.pdfBytes),
    ])
    documentStore.setPageCount(pageCount)
    fieldStore.setFields(fields)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : 'PDF 初始化失败')
  } finally {
    preparing.value = false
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
    id: crypto.randomUUID(),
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
      borderColor: draft.borderColor,
      backgroundColor: draft.backgroundColor,
      align: draft.align,
    },
    defaultValue: draft.defaultValue,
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
    defaultValue: draft.defaultValue,
    flags: {
      readOnly: draft.readOnly,
      required: draft.required,
      visibility: draft.visibility,
    },
    appearance: {
      fontSize: draft.fontSize,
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
  async (value) => {
    if (!value) {
      await router.push('/')
    }
  },
)

onMounted(async () => {
  if (!hasDocument.value) {
    await router.push('/')
    return
  }
  await prepareEditorData()
})
</script>

<template>
  <div class="editor-page page-fill" v-loading="preparing">
    <TopToolbar
      :file-name="documentStore.fileName"
      :current-page="documentStore.currentPage"
      :page-count="documentStore.pageCount"
      :scale="documentStore.scale"
      @update:page="documentStore.setCurrentPage"
      @update:scale="documentStore.setScale"
    />

    <div class="body">
      <LeftSidebar
        :is-edit-mode="editorStore.isEditMode"
        :fields="sortedFields"
        :current-page="documentStore.currentPage"
        :selected-field-id="editorStore.selectedFieldId"
        @toggle-edit="onToggleEdit"
        @insert-field="onInsertField"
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
      </div>
    </div>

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
</style>
