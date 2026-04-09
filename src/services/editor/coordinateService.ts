import type { RectPdf } from '../../models/field'
import type { Rect } from '../../utils/geometry'

export const pdfRectToViewRect = (rectPdf: RectPdf, pageHeight: number, scale: number): Rect => {
  return {
    x: rectPdf.x * scale,
    y: (pageHeight - rectPdf.y - rectPdf.height) * scale,
    width: rectPdf.width * scale,
    height: rectPdf.height * scale,
  }
}

export const viewRectToPdfRect = (rectView: Rect, pageHeight: number, scale: number): RectPdf => {
  return {
    x: rectView.x / scale,
    y: pageHeight - (rectView.y + rectView.height) / scale,
    width: rectView.width / scale,
    height: rectView.height / scale,
  }
}
