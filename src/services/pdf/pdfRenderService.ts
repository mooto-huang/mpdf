import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { cloneBytes } from '../../utils/binary'

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

export const loadPdfDocument = async (pdfBytes: Uint8Array): Promise<any> => {
  const task = getDocument({ data: cloneBytes(pdfBytes) })
  return task.promise
}

export const getPdfPageCount = async (pdfBytes: Uint8Array): Promise<number> => {
  const document = await loadPdfDocument(pdfBytes)
  return document.numPages
}

export const renderPdfPage = async (
  document: any,
  pageNumber: number,
  scale: number,
  canvas: HTMLCanvasElement,
): Promise<{ width: number; height: number }> => {
  const page = await document.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const baseViewport = page.getViewport({ scale: 1 })

  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas 2D context is not available')
  }

  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)

  await page.render({ canvasContext: context, viewport, canvas, annotationMode: 0 }).promise

  return {
    width: baseViewport.width,
    height: baseViewport.height,
  }
}
