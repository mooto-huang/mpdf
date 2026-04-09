<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import FieldOverlayLayer from '../field/FieldOverlayLayer.vue'
import { loadPdfDocument, renderPdfPage } from '../../services/pdf/pdfRenderService'

const props = defineProps<{
  pdfBytes: Uint8Array
  pageNumber: number
  scale: number
  canEdit: boolean
}>()

const emit = defineEmits<{
  pageMeta: [meta: { pageIndex: number; width: number; height: number }]
  editField: [fieldId: string]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const loading = ref(false)
const error = ref('')
const documentProxy = ref<any>(null)
const pageWidth = ref(0)
const pageHeight = ref(0)

const viewportStyle = computed(() => ({
  width: `${pageWidth.value * props.scale}px`,
  height: `${pageHeight.value * props.scale}px`,
}))

const render = async () => {
  if (!canvasRef.value) {
    return
  }
  loading.value = true
  error.value = ''
  try {
    if (!documentProxy.value) {
      documentProxy.value = await loadPdfDocument(props.pdfBytes)
    }
    const size = await renderPdfPage(documentProxy.value, props.pageNumber, props.scale, canvasRef.value)
    pageWidth.value = size.width
    pageHeight.value = size.height
    emit('pageMeta', { pageIndex: props.pageNumber - 1, width: size.width, height: size.height })
  } catch (unknownError) {
    error.value = unknownError instanceof Error ? unknownError.message : 'PDF 渲染失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.pdfBytes,
  async () => {
    documentProxy.value = null
    await render()
  },
)

watch(
  () => [props.pageNumber, props.scale],
  async () => {
    await render()
  },
)

onMounted(async () => {
  await render()
})
</script>

<template>
  <div class="viewport-host">
    <div v-if="loading" class="state">正在渲染 PDF...</div>
    <div v-else-if="error" class="state error">{{ error }}</div>

    <div class="canvas-wrap" :style="viewportStyle">
      <canvas ref="canvasRef" />
      <FieldOverlayLayer
        v-if="pageWidth > 0 && pageHeight > 0"
        :page-index="pageNumber - 1"
        :page-width="pageWidth"
        :page-height="pageHeight"
        :scale="scale"
        :can-edit="canEdit"
        @edit-field="emit('editField', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.viewport-host {
  flex: 1;
  overflow: auto;
  background: #eef2f7;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 20px;
}

.canvas-wrap {
  position: relative;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  background: #fff;
}

.state {
  position: absolute;
  margin-top: 12px;
  font-size: 14px;
  color: #6b7280;
}

.state.error {
  color: #dc2626;
}
</style>
