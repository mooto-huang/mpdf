<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { FieldModel } from '../../models/field'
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
  beforeSnapshot: FieldModel[]
  moved: boolean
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

const mapCssFontFamily = (fontFamily?: string): string => {
  if (fontFamily === 'TimesRoman') return 'Times New Roman, Times, serif'
  if (fontFamily === 'Courier') return 'Courier New, Courier, monospace'
  if (fontFamily === 'source-han-serif') return '"Source Han Serif CN", "Noto Serif CJK SC", serif'
  if (fontFamily === 'source-han-sans') return '"Source Han Sans SC", "Noto Sans CJK SC", sans-serif'
  if (fontFamily?.startsWith('system:')) return `"${fontFamily.slice(7)}", sans-serif`
  return 'Helvetica, Arial, sans-serif'
}

const getBoxStyle = (field: FieldModel) => {
  const rect = viewRectMap.value.get(field.id)
  const isSel = isSelected(field.id)
  const borderWidth = field.appearance.borderWidth ?? 1

  let border = '1px dashed rgba(79, 70, 229, 0.55)'
  if (props.canEdit) {
    border = isSel
      ? '2px solid #4f46e5'
      : field.appearance.borderColor
        ? `${Math.max(1, borderWidth)}px dashed ${field.appearance.borderColor}`
        : '1.5px dashed rgba(79, 70, 229, 0.65)'
  } else {
    border = field.appearance.borderColor
      ? `${Math.max(1, borderWidth)}px solid ${field.appearance.borderColor}`
      : '1px solid rgba(148, 163, 184, 0.45)'
  }

  return {
    left: `${rect?.x ?? 0}px`,
    top: `${rect?.y ?? 0}px`,
    width: `${rect?.width ?? 0}px`,
    height: `${rect?.height ?? 0}px`,
    cursor: props.canEdit ? 'move' : field.flags.readOnly ? 'default' : 'auto',
    border,
    backgroundColor:
      field.appearance.backgroundColor ??
      (props.canEdit ? (isSel ? 'rgba(79, 70, 229, 0.12)' : 'rgba(79, 70, 229, 0.06)') : 'transparent'),
    display: !props.canEdit && field.flags.visibility === 'hidden' ? 'none' : 'flex',
  }
}

const getTextStyle = (field: FieldModel) => {
  const rect = viewRectMap.value.get(field.id)
  const baseFontSize = field.appearance.autoSize
    ? Math.max(9, Math.min(20, ((rect?.height ?? 24) * 0.58) / props.scale))
    : field.appearance.fontSize ?? 12

  return {
    fontSize: `${baseFontSize * props.scale}px`,
    fontFamily: mapCssFontFamily(field.appearance.fontFamily),
    color: field.appearance.textColor ?? '#0f172a',
    textAlign: field.appearance.align ?? 'left',
  }
}

const onFieldMouseDown = (event: MouseEvent, fieldId: string) => {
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
    type: 'drag',
    fieldId,
    startRect: { ...rect },
    startClientX: event.clientX,
    startClientY: event.clientY,
    beforeSnapshot: fieldStore.cloneSnapshot(),
    moved: false,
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
    beforeSnapshot: fieldStore.cloneSnapshot(),
    moved: false,
  }
}

const updateFieldRectFromView = (fieldId: string, rectView: Rect) => {
  const rectPdf = viewRectToPdfRect(rectView, props.pageHeight, props.scale)
  fieldStore.updateRect(fieldId, rectPdf, false)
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
  if (Math.abs(deltaX) > 0 || Math.abs(deltaY) > 0) {
    interaction.moved = true
  }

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
  const interaction = active.value
  if (interaction?.moved) {
    fieldStore.pushSnapshot(interaction.beforeSnapshot)
  }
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

const onPreviewTextInput = (field: FieldModel, event: Event) => {
  if (props.canEdit || field.flags.readOnly) return
  const target = event.target as HTMLInputElement | HTMLTextAreaElement
  fieldStore.updateField(field.id, { defaultValue: target.value }, false)
}

const onPreviewCheckboxToggle = (field: FieldModel) => {
  if (props.canEdit || field.flags.readOnly) return
  fieldStore.updateField(field.id, { defaultValue: !field.defaultValue }, true)
}

const onPreviewRadioSelect = (field: FieldModel) => {
  if (props.canEdit || field.flags.readOnly) return
  const groupName = field.radio?.groupName || field.fieldName
  const optionValue = field.radio?.optionValue || 'option-1'
  fieldStore.selectRadioOption(groupName, optionValue, true)
}

const onPreviewChoiceChange = (field: FieldModel, event: Event) => {
  if (props.canEdit || field.flags.readOnly) return
  const target = event.target as HTMLSelectElement
  fieldStore.updateField(field.id, { defaultValue: target.value }, true)
}

const isRadioChecked = (field: FieldModel) =>
  typeof field.defaultValue === 'string' &&
  field.defaultValue.length > 0 &&
  field.defaultValue === (field.radio?.optionValue ?? '')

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
      :class="{
        selected: canEdit && isSelected(field.id),
        hidden: field.flags.visibility === 'hidden',
        'preview-mode': !canEdit,
      }"
      :style="getBoxStyle(field)"
      @mousedown="onFieldMouseDown($event, field.id)"
      @dblclick.stop="onFieldDoubleClick(field.id)"
      @click.stop
    >
      <span v-if="canEdit" class="badge">{{ field.fieldName }}</span>

      <!-- 真实表单控件 / 所见即所得预览 -->
      <template v-if="field.fieldType === 'text'">
        <textarea
          v-if="!canEdit && field.multiline"
          class="live-input live-textarea"
          :style="getTextStyle(field)"
          :value="typeof field.defaultValue === 'string' ? field.defaultValue : ''"
          :readonly="field.flags.readOnly"
          :maxlength="field.maxLen"
          @input="onPreviewTextInput(field, $event)"
        />
        <input
          v-else-if="!canEdit"
          type="text"
          class="live-input"
          :style="getTextStyle(field)"
          :value="typeof field.defaultValue === 'string' ? field.defaultValue : ''"
          :readonly="field.flags.readOnly"
          :maxlength="field.maxLen"
          @input="onPreviewTextInput(field, $event)"
        />
        <div
          v-else
          class="live-preview-text"
          :class="{ multiline: field.multiline }"
          :style="getTextStyle(field)"
        >
          {{ typeof field.defaultValue === 'string' ? field.defaultValue : '' }}
        </div>
      </template>

      <template v-else-if="field.fieldType === 'checkbox'">
        <button
          type="button"
          class="live-check"
          :class="{ checked: Boolean(field.defaultValue), readonly: field.flags.readOnly }"
          :disabled="canEdit || field.flags.readOnly"
          @click="onPreviewCheckboxToggle(field)"
        >
          <span v-if="field.defaultValue" class="check-mark">✓</span>
        </button>
      </template>

      <template v-else-if="field.fieldType === 'radio'">
        <button
          type="button"
          class="live-radio"
          :class="{ checked: isRadioChecked(field), readonly: field.flags.readOnly }"
          :disabled="canEdit || field.flags.readOnly"
          @click="onPreviewRadioSelect(field)"
        >
          <span v-if="isRadioChecked(field)" class="radio-dot" />
        </button>
      </template>

      <template v-else-if="field.fieldType === 'choice'">
        <select
          v-if="!canEdit"
          class="live-select"
          :style="getTextStyle(field)"
          :value="typeof field.defaultValue === 'string' ? field.defaultValue : ''"
          :disabled="field.flags.readOnly"
          @change="onPreviewChoiceChange(field, $event)"
        >
          <option value="" />
          <option
            v-for="(option, idx) in field.options ?? []"
            :key="`${idx}-${option}`"
            :value="option"
          >
            {{ option }}
          </option>
        </select>
        <div v-else class="live-preview-choice" :style="getTextStyle(field)">
          <span class="choice-text">{{ typeof field.defaultValue === 'string' ? field.defaultValue : '' }}</span>
          <span class="choice-arrow">▾</span>
        </div>
      </template>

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
  align-items: center;
  user-select: none;
  pointer-events: auto;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.field-box.hidden {
  opacity: 0.35;
}

.field-box.selected {
  z-index: 5;
}

.live-input,
.live-select {
  width: 100%;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  padding: 2px 4px;
  margin: 0;
  box-sizing: border-box;
  line-height: 1.25;
}

.live-textarea {
  resize: none;
  overflow: auto;
}

.live-input:focus,
.live-select:focus {
  background: rgba(79, 70, 229, 0.06);
}

.live-preview-text {
  width: 100%;
  padding: 2px 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  line-height: 1.25;
}

.live-preview-text.multiline {
  height: 100%;
  white-space: pre-wrap;
  align-self: flex-start;
}

.live-preview-choice {
  width: 100%;
  height: 100%;
  padding: 2px 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  pointer-events: none;
}

.choice-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.choice-arrow {
  font-size: 11px;
  opacity: 0.6;
  flex-shrink: 0;
}

.live-check,
.live-radio {
  width: 100%;
  height: 100%;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.live-check:disabled,
.live-radio:disabled {
  cursor: inherit;
}

.check-mark {
  font-size: 14px;
  font-weight: 800;
  color: #0f172a;
  line-height: 1;
}

.radio-dot {
  width: 45%;
  height: 45%;
  max-width: 10px;
  max-height: 10px;
  border-radius: 9999px;
  background: #0f172a;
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
