import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { FieldModel, RectPdf } from '../models/field'

export const useFieldStore = defineStore('field', () => {
  const fields = ref<FieldModel[]>([])
  const dirty = ref(false)

  const setFields = (nextFields: FieldModel[]) => {
    fields.value = nextFields
    dirty.value = false
  }

  const markDirty = () => {
    dirty.value = true
  }

  const addField = (field: FieldModel) => {
    fields.value.push(field)
    markDirty()
  }

  const updateField = (id: string, patch: Partial<FieldModel>) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    Object.assign(target, patch)
    markDirty()
  }

  const updateRect = (id: string, rectPdf: RectPdf) => {
    const target = fields.value.find((item) => item.id === id)
    if (!target) {
      return
    }
    target.rectPdf = rectPdf
    markDirty()
  }

  const removeField = (id: string) => {
    const before = fields.value.length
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
  }

  return {
    fields,
    dirty,
    fieldsByPage,
    setFields,
    markDirty,
    addField,
    updateField,
    updateRect,
    removeField,
    clear,
  }
})
