import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { FieldModel, RectPdf } from '../models/field'

export const useFieldStore = defineStore('field', () => {
  const fields = ref<FieldModel[]>([])
  const dirty = ref(false)

  // ── 撤销 / 重做 ──
  const history: FieldModel[][] = []
  const redoStack: FieldModel[][] = []
  const MAX_HISTORY = 50

  const saveSnapshot = () => {
    history.push(JSON.parse(JSON.stringify(fields.value)))
    if (history.length > MAX_HISTORY) {
      history.shift()
    }
    redoStack.length = 0
  }

  const undo = () => {
    if (history.length === 0) {
      return
    }
    redoStack.push(JSON.parse(JSON.stringify(fields.value)))
    fields.value = history.pop()!
    markDirty()
  }

  const redo = () => {
    if (redoStack.length === 0) {
      return
    }
    history.push(JSON.parse(JSON.stringify(fields.value)))
    fields.value = redoStack.pop()!
    markDirty()
  }

  const canUndo = computed(() => history.length > 0)
  const canRedo = computed(() => redoStack.length > 0)

  const setFields = (nextFields: FieldModel[]) => {
    fields.value = nextFields
    dirty.value = false
  }

  const markDirty = () => {
    dirty.value = true
  }

  const addField = (field: FieldModel) => {
    saveSnapshot()
    fields.value.push(field)
    markDirty()
  }

  const updateField = (id: string, patch: Partial<FieldModel>) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    saveSnapshot()
    Object.assign(target, patch)
    markDirty()
  }

  const updateRect = (id: string, rectPdf: RectPdf) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    saveSnapshot()
    target.rectPdf = rectPdf
    markDirty()
  }

  const removeField = (id: string) => {
    const before = fields.value.length
    const exists = fields.value.some((item) => item.id === id)
    if (!exists) {
      return
    }
    saveSnapshot()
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
  }

  return {
    fields,
    dirty,
    fieldsByPage,
    canUndo,
    canRedo,
    setFields,
    markDirty,
    addField,
    updateField,
    updateRect,
    removeField,
    undo,
    redo,
    clear,
  }
})
