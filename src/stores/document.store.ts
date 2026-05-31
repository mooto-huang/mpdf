import { defineStore } from 'pinia'
import { ref } from 'vue'
import { cloneBytes } from '../utils/binary'

export interface PageSize {
  width: number
  height: number
}

export const useDocumentStore = defineStore('document', () => {
  const fileName = ref('')
  const pdfBytes = ref<Uint8Array | null>(null)
  const pageCount = ref(0)
  const currentPage = ref(1)
  const scale = ref(1.25)
  const pageSizes = ref<Record<number, PageSize>>({})

  const setDocument = (bytes: Uint8Array, name: string) => {
    pdfBytes.value = cloneBytes(bytes)
    fileName.value = name
    pageCount.value = 0
    currentPage.value = 1
    pageSizes.value = {}
  }

  const setPageCount = (count: number) => {
    pageCount.value = count
    if (currentPage.value > count) {
      currentPage.value = Math.max(1, count)
    }
  }

  const setCurrentPage = (page: number) => {
    if (pageCount.value <= 0) {
      currentPage.value = 1
      return
    }
    currentPage.value = Math.min(Math.max(page, 1), pageCount.value)
  }

  const setScale = (value: number) => {
    scale.value = Math.min(Math.max(value, 0.25), 3)
  }

  const setPageSize = (pageIndex: number, size: PageSize) => {
    pageSizes.value[pageIndex] = size
  }

  const clear = () => {
    fileName.value = ''
    pdfBytes.value = null
    pageCount.value = 0
    currentPage.value = 1
    scale.value = 1.25
    pageSizes.value = {}
  }

  return {
    fileName,
    pdfBytes,
    pageCount,
    currentPage,
    scale,
    pageSizes,
    setDocument,
    setPageCount,
    setCurrentPage,
    setScale,
    setPageSize,
    clear,
  }
})
