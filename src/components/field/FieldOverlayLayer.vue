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
  border: 1.5px dashed #4f46e5;
  background: rgba(79, 70, 229, 0.08);
  user-select: none;
  pointer-events: auto;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.field-box:hover {
  background: rgba(79, 70, 229, 0.13);
}

.field-box.hidden {
  opacity: 0.35;
}

.field-box.selected {
  border-style: solid;
  border-width: 1.5px;
  border-color: #4f46e5;
  background: rgba(79, 70, 229, 0.14);
}

:root[data-theme='pixel'] .field-box.selected {
  border-width: 2px;
}

.badge {
  position: absolute;
  left: 0;
  top: -22px;
  font-size: 11px;
  font-weight: 600;
  font-family: var(--mono);
  background: #4f46e5;
  color: #ffffff;
  padding: 2px 7px;
  border-radius: var(--radius-xs);
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s ease;
}

.field-box:hover .badge,
.field-box.selected .badge {
  opacity: 1;
}

:root[data-theme='pixel'] .badge {
  border: 1px solid #272448;
  box-shadow: 2px 2px 0 #272448;
}

.resize-handle {
  position: absolute;
  width: 10px;
  height: 10px;
  border: 2px solid #4f46e5;
  border-radius: 9999px;
  background: #ffffff;
  padding: 0;
}

:root[data-theme='pixel'] .resize-handle {
  border-radius: 0px;
}

.handle-n {
  top: -5px;
  left: calc(50% - 5px);
  cursor: n-resize;
}

.handle-s {
  bottom: -5px;
  left: calc(50% - 5px);
  cursor: s-resize;
}

.handle-e {
  right: -5px;
  top: calc(50% - 5px);
  cursor: e-resize;
}

.handle-w {
  left: -5px;
  top: calc(50% - 5px);
  cursor: w-resize;
}

.handle-ne {
  top: -5px;
  right: -5px;
  cursor: ne-resize;
}

.handle-nw {
  top: -5px;
  left: -5px;
  cursor: nw-resize;
}

.handle-se {
  bottom: -5px;
  right: -5px;
  cursor: se-resize;
}

.handle-sw {
  bottom: -5px;
  left: -5px;
  cursor: sw-resize;
}
</style>
