<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useEditorStore } from '../../stores/editor.store'
import { useFieldStore } from '../../stores/field.store'
import { pdfRectToViewRect, viewRectToPdfRect } from '../../services/editor/coordinateService'
import { clampRect, resizeRectByHandle, type Rect, type ResizeHandle } from '../../utils/geometry'

const props = defineProps<{
  pageIndex: number
  pageWidth: number
  pageHeight: number
  scale: number
  canEdit: boolean
}>()

const emit = defineEmits<{
  editField: [fieldId: string]
}>()

const editorStore = useEditorStore()
const fieldStore = useFieldStore()

const active = ref<{
  type: 'drag' | 'resize'
  fieldId: string
  handle?: ResizeHandle
  startRect: Rect
  startClientX: number
  startClientY: number
} | null>(null)

const handles: ResizeHandle[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

const visibleFields = computed(() => fieldStore.fieldsByPage.get(props.pageIndex) ?? [])

const viewRectMap = computed(() => {
  const result = new Map<string, Rect>()
  for (const field of visibleFields.value) {
    result.set(field.id, pdfRectToViewRect(field.rectPdf, props.pageHeight, props.scale))
  }
  return result
})

const onFieldMouseDown = (event: MouseEvent, fieldId: string) => {
  if (!props.canEdit) {
    return
  }

  const rect = viewRectMap.value.get(fieldId)
  if (!rect) {
    return
  }

  event.preventDefault()
  editorStore.setSelectedFieldId(fieldId)
  active.value = {
    type: 'drag',
    fieldId,
    startRect: { ...rect },
    startClientX: event.clientX,
    startClientY: event.clientY,
  }
}

const onHandleMouseDown = (event: MouseEvent, fieldId: string, handle: ResizeHandle) => {
  if (!props.canEdit) {
    return
  }

  const rect = viewRectMap.value.get(fieldId)
  if (!rect) {
    return
  }

  event.preventDefault()
  event.stopPropagation()
  editorStore.setSelectedFieldId(fieldId)
  active.value = {
    type: 'resize',
    fieldId,
    handle,
    startRect: { ...rect },
    startClientX: event.clientX,
    startClientY: event.clientY,
  }
}

const updateFieldRectFromView = (fieldId: string, rectView: Rect) => {
  const rectPdf = viewRectToPdfRect(rectView, props.pageHeight, props.scale)
  fieldStore.updateRect(fieldId, rectPdf)
}

const onMouseMove = (event: MouseEvent) => {
  const interaction = active.value
  if (!interaction) {
    return
  }

  if (!props.canEdit) {
    active.value = null
    return
  }

  const deltaX = event.clientX - interaction.startClientX
  const deltaY = event.clientY - interaction.startClientY

  let nextRect: Rect
  const maxWidth = props.pageWidth * props.scale
  const maxHeight = props.pageHeight * props.scale

  if (interaction.type === 'drag') {
    nextRect = clampRect(
      {
        x: interaction.startRect.x + deltaX,
        y: interaction.startRect.y + deltaY,
        width: interaction.startRect.width,
        height: interaction.startRect.height,
      },
      maxWidth,
      maxHeight,
    )
  } else {
    nextRect = resizeRectByHandle(
      interaction.startRect,
      interaction.handle ?? 'se',
      deltaX,
      deltaY,
      maxWidth,
      maxHeight,
    )
  }

  updateFieldRectFromView(interaction.fieldId, nextRect)
}

const onMouseUp = () => {
  active.value = null
}

onMounted(() => {
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
})

onUnmounted(() => {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
})

const isSelected = (fieldId: string) => editorStore.selectedFieldId === fieldId
const onFieldDoubleClick = (fieldId: string) => {
  if (!props.canEdit) {
    return
  }
  emit('editField', fieldId)
}

watch(
  () => props.canEdit,
  (editable) => {
    if (!editable) {
      active.value = null
    }
  },
)
</script>

<template>
  <div class="overlay-layer">
    <div
      v-for="field in visibleFields"
      :key="field.id"
      class="field-box"
      :class="{ selected: isSelected(field.id), hidden: field.flags.visibility === 'hidden' }"
      :style="{
        left: `${viewRectMap.get(field.id)?.x ?? 0}px`,
        top: `${viewRectMap.get(field.id)?.y ?? 0}px`,
        width: `${viewRectMap.get(field.id)?.width ?? 0}px`,
        height: `${viewRectMap.get(field.id)?.height ?? 0}px`,
        cursor: canEdit ? 'move' : 'default',
      }"
      @mousedown="onFieldMouseDown($event, field.id)"
      @dblclick="onFieldDoubleClick(field.id)"
    >
      <span class="badge">{{ field.fieldName }}</span>

      <template v-if="canEdit && isSelected(field.id)">
        <button
          v-for="handle in handles"
          :key="handle"
          type="button"
          class="resize-handle"
          :class="`handle-${handle}`"
          @mousedown="onHandleMouseDown($event, field.id, handle)"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.overlay-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.field-box {
  position: absolute;
  border: 1px dashed #409eff;
  background: rgba(64, 158, 255, 0.15);
  user-select: none;
  pointer-events: auto;
}

.field-box.hidden {
  opacity: 0.35;
}

.field-box.selected {
  border-color: #f97316;
  background: rgba(249, 115, 22, 0.16);
}

.badge {
  position: absolute;
  left: 0;
  top: -20px;
  font-size: 12px;
  background: #1f2937;
  color: #fff;
  padding: 1px 6px;
  border-radius: 4px;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resize-handle {
  position: absolute;
  width: 12px;
  height: 12px;
  border: 1px solid #fff;
  background: #2563eb;
  padding: 0;
}

.handle-n {
  top: -6px;
  left: calc(50% - 6px);
  cursor: n-resize;
}

.handle-s {
  bottom: -6px;
  left: calc(50% - 6px);
  cursor: s-resize;
}

.handle-e {
  right: -6px;
  top: calc(50% - 6px);
  cursor: e-resize;
}

.handle-w {
  left: -6px;
  top: calc(50% - 6px);
  cursor: w-resize;
}

.handle-ne {
  top: -6px;
  right: -6px;
  cursor: ne-resize;
}

.handle-nw {
  top: -6px;
  left: -6px;
  cursor: nw-resize;
}

.handle-se {
  bottom: -6px;
  right: -6px;
  cursor: se-resize;
}

.handle-sw {
  bottom: -6px;
  left: -6px;
  cursor: sw-resize;
}
</style>
