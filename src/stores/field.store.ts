import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { FieldModel, RectPdf } from '../models/field'

export const useFieldStore = defineStore('field', () => {
  const fields = ref<FieldModel[]>([])
  const dirty = ref(false)

  // ── 撤销 / 重做 ──
  const history: FieldModel[][] = []
  const redoStack: FieldModel[][] = []
  const historySize = ref(0)
  const redoSize = ref(0)
  const MAX_HISTORY = 50

  const syncHistorySizes = () => {
    historySize.value = history.length
    redoSize.value = redoStack.length
  }

  const cloneSnapshot = (source: FieldModel[] = fields.value): FieldModel[] =>
    JSON.parse(JSON.stringify(source))

  const pushSnapshot = (snapshot: FieldModel[] = cloneSnapshot()) => {
    history.push(snapshot)
    if (history.length > MAX_HISTORY) {
      history.shift()
    }
    redoStack.length = 0
    syncHistorySizes()
  }

  const undo = () => {
    if (history.length === 0) {
      return
    }
    redoStack.push(cloneSnapshot())
    fields.value = history.pop()!
    syncHistorySizes()
    markDirty()
  }

  const redo = () => {
    if (redoStack.length === 0) {
      return
    }
    history.push(cloneSnapshot())
    fields.value = redoStack.pop()!
    syncHistorySizes()
    markDirty()
  }

  const canUndo = computed(() => historySize.value > 0)
  const canRedo = computed(() => redoSize.value > 0)

  const setFields = (nextFields: FieldModel[]) => {
    fields.value = nextFields
    dirty.value = false
  }

  const markDirty = () => {
    dirty.value = true
  }

  const addField = (field: FieldModel) => {
    pushSnapshot()
    fields.value.push(field)
    markDirty()
  }

  const updateField = (id: string, patch: Partial<FieldModel>, recordHistory = true) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    if (recordHistory) {
      pushSnapshot()
    }
    Object.assign(target, patch)
    markDirty()
  }

  /** 在预览填写或交互拖拽中同步同组单选按钮的选中值 */
  const selectRadioOption = (groupName: string, optionValue: string, recordHistory = true) => {
    if (recordHistory) {
      pushSnapshot()
    }
    for (const item of fields.value) {
      if (item.fieldType === 'radio' && (item.radio?.groupName || item.fieldName) === groupName) {
        item.defaultValue = optionValue
      }
    }
    markDirty()
  }

  const updateRect = (id: string, rectPdf: RectPdf, recordHistory = true) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    if (recordHistory) {
      pushSnapshot()
    }
    target.rectPdf = rectPdf
    markDirty()
  }

  const removeField = (id: string) => {
    const before = fields.value.length
    const exists = fields.value.some((item) => item.id === id)
    if (!exists) {
      return
    }
    pushSnapshot()
    fields.value = fields.value.filter((item) => item.id !== id)
    if (fields.value.length !== before) {
      markDirty()
    }
  }

  const fieldsByPage = computed(() => {
    const grouped = new Map<number, FieldModel[]>()
    for (const field of fields.value) {
      const list = grouped.get(field.pageIndex) ?? []
      list.push(field)
      grouped.set(field.pageIndex, list)
    }
    return grouped
  })

  const clear = () => {
    fields.value = []
    dirty.value = false
    history.length = 0
    redoStack.length = 0
    syncHistorySizes()
  }

  return {
    fields,
    dirty,
    fieldsByPage,
    canUndo,
    canRedo,
    cloneSnapshot,
    pushSnapshot,
    setFields,
    markDirty,
    addField,
    updateField,
    selectRadioOption,
    updateRect,
    removeField,
    undo,
    redo,
    clear,
  }
})
