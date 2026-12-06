<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import FieldOverlayLayer from '../field/FieldOverlayLayer.vue'
import { loadPdfDocument, renderPdfPage } from '../../services/pdf/pdfRenderService'
import type { FieldModel } from '../../models/field'
import { useThemeStore } from '../../stores/theme.store'

const props = defineProps<{
  pdfBytes: Uint8Array
  pageNumber: number
  scale: number
  canEdit: boolean
  selectedField: FieldModel | null
}>()

const emit = defineEmits<{
  pageMeta: [meta: { pageIndex: number; width: number; height: number }]
  editField: [fieldId: string]
  clearSelection: []
}>()

const themeStore = useThemeStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
const loading = ref(false)
const error = ref('')
const documentProxy = shallowRef<any>(null)
const pageWidth = ref(0)
const pageHeight = ref(0)
let isUnmounted = false
let renderSeq = 0

const destroyDocument = async () => {
  if (!documentProxy.value) {
    return
  }
  try {
    await documentProxy.value.destroy?.()
  } catch {
    // 忽略销毁阶段异常，避免影响下一次加载。
  } finally {
    documentProxy.value = null
  }
}

const viewportStyle = computed(() => ({
  width: `${pageWidth.value * props.scale}px`,
  height: `${pageHeight.value * props.scale}px`,
}))

const coordSummary = computed(() => {
  if (!props.selectedField) {
    return null
  }
  const { x, y, width, height } = props.selectedField.rectPdf
  return `X: ${Math.round(x)}  Y: ${Math.round(y)}  W: ${Math.round(width)}  H: ${Math.round(height)}`
})

const render = async () => {
  const seq = ++renderSeq
  const canvas = canvasRef.value
  if (!canvas || isUnmounted) {
    return
  }

  loading.value = true
  error.value = ''
  try {
    if (!documentProxy.value) {
      documentProxy.value = await loadPdfDocument(props.pdfBytes)
    }

    if (isUnmounted || seq !== renderSeq) {
      return
    }

    const size = await renderPdfPage(documentProxy.value, props.pageNumber, props.scale, canvas)

    if (isUnmounted || seq !== renderSeq) {
      return
    }

    pageWidth.value = size.width
    pageHeight.value = size.height
    emit('pageMeta', { pageIndex: props.pageNumber - 1, width: size.width, height: size.height })
  } catch (unknownError) {
    console.error('[PdfViewport] render failed:', unknownError)
    if (!isUnmounted && seq === renderSeq) {
      error.value = unknownError instanceof Error ? unknownError.message : 'PDF 渲染失败'
    }
  } finally {
    if (!isUnmounted && seq === renderSeq) {
      loading.value = false
    }
  }
}

watch(
  () => props.pdfBytes,
  async () => {
    await destroyDocument()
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
  isUnmounted = false
  await render()
})

onUnmounted(async () => {
  isUnmounted = true
  renderSeq += 1
  await destroyDocument()
})
</script>

<template>
  <div class="viewport-host" @click="emit('clearSelection')">
    <div v-if="loading" class="state-pill">正在渲染 PDF...</div>
    <div v-else-if="error" class="state-pill error">{{ error }}</div>

    <div class="canvas-stage">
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

    <!-- 底部悬浮状态 HUD -->
    <div class="bottom-hud tabular-nums">
      <span class="hud-mode">
        <span class="hud-dot" :class="{ edit: canEdit }" />
        <span>{{ themeStore.isPixel ? (canEdit ? 'MODE: EDIT' : 'MODE: VIEW') : (canEdit ? '编辑模式' : '预览模式') }}</span>
      </span>
      <span class="hud-sep" />
      <span v-if="coordSummary" class="hud-coords">{{ coordSummary }}</span>
      <span v-else class="hud-hint">{{ canEdit ? '点击或拖拽表单域进行编辑 · 双击打开完整弹窗' : '当前为只读预览状态' }}</span>
    </div>
  </div>
</template>

<style scoped>
.viewport-host {
  flex: 1;
  position: relative;
  overflow: auto;
  background-color: var(--bg-canvas);
  background-image: var(--canvas-pattern);
  background-size: var(--canvas-pattern-size);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 28px 28px 16px;
}

.canvas-stage {
  flex: 1 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}

.canvas-wrap {
  position: relative;
  background: #ffffff;
  border: var(--border-width) solid var(--border-color);
  box-shadow: var(--shadow-paper);
}

.state-pill {
  position: fixed;
  top: 66px;
  z-index: 15;
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-pill);
  box-shadow: var(--shadow-sm);
}

.state-pill.error {
  color: var(--danger);
}

.bottom-hud {
  position: sticky;
  bottom: 4px;
  margin-top: 20px;
  z-index: 10;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px;
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-pill);
  box-shadow: var(--shadow-hud);
  font-size: 12px;
  color: var(--text-secondary);
}

.hud-mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: var(--mono);
}

.hud-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-pill);
  background: var(--success);
}

.hud-dot.edit {
  background: var(--accent);
}

:root[data-theme='pixel'] .hud-dot {
  border: 1px solid #272448;
}

.hud-sep {
  width: 1px;
  height: 14px;
  background: var(--border-color);
}

.hud-coords {
  font-family: var(--mono);
  font-weight: 600;
  color: var(--text-primary);
}

.hud-hint {
  color: var(--text-muted);
}
</style>
