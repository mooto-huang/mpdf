import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type EditorMode = 'view' | 'edit'

export const useEditorStore = defineStore('editor', () => {
  const mode = ref<EditorMode>('view')
  const selectedFieldId = ref<string | null>(null)

  const isEditMode = computed(() => mode.value === 'edit')

  const toggleMode = () => {
    mode.value = mode.value === 'edit' ? 'view' : 'edit'
  }

  const setMode = (nextMode: EditorMode) => {
    mode.value = nextMode
  }

  const setSelectedFieldId = (id: string | null) => {
    selectedFieldId.value = id
  }

  return {
    mode,
    selectedFieldId,
    isEditMode,
    toggleMode,
    setMode,
    setSelectedFieldId,
  }
})
