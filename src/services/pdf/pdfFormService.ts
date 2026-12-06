import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  type PDFField,
} from 'pdf-lib'
import type {
  FieldAppearance,
  FieldModel,
  FieldType,
  FontFamily,
  RectPdf,
  TextAlign,
  Visibility,
} from '../../models/field'
import { cloneBytes } from '../../utils/binary'

/** 字段标志位 (Ff entry, PDF spec Table 221) */
const FIELD_FLAG_READ_ONLY = 1 << 0 // bit 1
const FIELD_FLAG_REQUIRED = 1 << 1 // bit 2

/** 注解标志位 (F entry, PDF spec Table 170) */
const ANNOT_FLAG_HIDDEN = 1 << 1 // bit 2
const ANNOT_FLAG_NO_VIEW = 1 << 5 // bit 6

const safeCall = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

const getFieldType = (field: PDFField): FieldType => {
  if (field instanceof PDFTextField) {
    return 'text'
  }
  if (field instanceof PDFCheckBox) {
    return 'checkbox'
  }
  if (field instanceof PDFRadioGroup) {
    return 'radio'
  }
  if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    return 'choice'
  }
  return 'text'
}

const DEFAULT_RECT: RectPdf = { x: 72, y: 72, width: 120, height: 24 }

/** 将 0~1 范围的 RGB 数组转换为 hex 颜色字符串 */
const rgbToHex = (rgb: number[]): string => {
  if (rgb.length >= 3) {
    const r = Math.round(Math.min(Math.max(rgb[0], 0), 1) * 255)
    const g = Math.round(Math.min(Math.max(rgb[1], 0), 1) * 255)
    const b = Math.round(Math.min(Math.max(rgb[2], 0), 1) * 255)
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
  }
  return '#000000'
}

/** 将 PDF /DA 中的字体资源名映射为编辑器支持的 FontFamily */
export const mapPdfFontNameToFontFamily = (rawFontName?: string): FontFamily | undefined => {
  if (!rawFontName) {
    return undefined
  }
  const clean = rawFontName.replace(/^\//, '').replace(/^[A-Z]{6}\+/, '')
  const lower = clean.toLowerCase()

  if (lower === 'helv' || lower.startsWith('helvetica')) {
    return 'Helvetica'
  }
  if (lower === 'tiro' || lower.startsWith('times')) {
    return 'TimesRoman'
  }
  if (lower === 'cour' || lower.startsWith('courier')) {
    return 'Courier'
  }
  if (lower.includes('sourcehansans') || lower.includes('source-han-sans')) {
    return 'source-han-sans'
  }
  if (lower.includes('sourcehanserif') || lower.includes('source-han-serif')) {
    return 'source-han-serif'
  }
  return undefined
}

/** 解析 /DA (Default Appearance) 字符串中的字号、字体名和颜色 */
const parseDefaultAppearance = (
  daStr: string,
): { fontSize?: number; textColor?: string; fontFamily?: FontFamily } => {
  const result: { fontSize?: number; textColor?: string; fontFamily?: FontFamily } = {}
  const normalized = daStr.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()

  // 字体名 + 字号：格式 "/FontName fontSize Tf"
  const fontMatch = normalized.match(/\/(\S+)\s+(\d+(?:\.\d+)?)\s+Tf/)
  if (fontMatch) {
    result.fontFamily = mapPdfFontNameToFontFamily(fontMatch[1])
    result.fontSize = parseFloat(fontMatch[2])
  }

  // 文字颜色：支持 "r g b rg" 或灰度 "g g"
  const rgbMatch = normalized.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/)
  if (rgbMatch) {
    result.textColor = rgbToHex([
      parseFloat(rgbMatch[1]),
      parseFloat(rgbMatch[2]),
      parseFloat(rgbMatch[3]),
    ])
  } else {
    const grayMatch = normalized.match(/(?:^|\s)([\d.]+)\s+g(?:\s|$)/)
    if (grayMatch) {
      const g = parseFloat(grayMatch[1])
      result.textColor = rgbToHex([g, g, g])
    }
  }

  return result
}

type PdfWidget = {
  getRectangle?: () => RectPdf
  P?: () => { ref?: unknown } | undefined
  dict?: PDFDict
  getAppearanceCharacteristics?: () =>
    | {
        getBorderColor?: () => number[] | undefined
        getBackgroundColor?: () => number[] | undefined
      }
    | undefined
  getBorderStyle?: () => { getWidth?: () => number | undefined } | undefined
  getDefaultAppearance?: () => string | undefined
  getFlags?: () => number
  getOnValue?: () => PDFName | undefined
}

const getWidgets = (field: PDFField): PdfWidget[] => {
  const widgets = safeCall(
    () => (field as unknown as { acroField?: { getWidgets?: () => unknown[] } }).acroField?.getWidgets?.(),
    undefined,
  )
  return Array.isArray(widgets) ? (widgets as PdfWidget[]) : []
}

const rectOfWidget = (widget?: PdfWidget): RectPdf => {
  const rectangle = safeCall(() => widget?.getRectangle?.(), undefined)

  if (!rectangle) {
    return DEFAULT_RECT
  }

  return {
    x: rectangle.x,
    y: rectangle.y,
    width: rectangle.width,
    height: rectangle.height,
  }
}

const refEquals = (left: unknown, right: unknown): boolean => {
  if (!left || !right) {
    return false
  }

  const l = left as { objectNumber?: number; generationNumber?: number }
  const r = right as { objectNumber?: number; generationNumber?: number }
  return l.objectNumber === r.objectNumber && l.generationNumber === r.generationNumber
}

const extractWidgetPageIndex = (document: PDFDocument, widget?: PdfWidget): number => {
  if (!widget) {
    return 0
  }

  const pages = document.getPages()
  const pVal = safeCall(() => widget.P?.(), undefined)
  const pRef = pVal && typeof pVal === 'object' && 'ref' in pVal ? (pVal as { ref?: unknown }).ref : pVal
  if (pRef) {
    const indexByPRef = pages.findIndex((page) => refEquals(page.ref, pRef))
    if (indexByPRef >= 0) {
      return indexByPRef
    }
  }

  const annotsRef = safeCall(() => widget.dict?.get?.(PDFName.of('P')), undefined)
  if (annotsRef) {
    const indexByDictRef = pages.findIndex((page) => refEquals(page.ref, annotsRef))
    if (indexByDictRef >= 0) {
      return indexByDictRef
    }
  }

  return 0
}

const inferDefaultValue = (field: PDFField, fieldType: FieldType): string | boolean | undefined => {
  if (fieldType === 'text' && field instanceof PDFTextField) {
    return safeCall(() => field.getText() ?? '', '')
  }
  if (fieldType === 'checkbox' && field instanceof PDFCheckBox) {
    return safeCall(() => field.isChecked(), false)
  }
  if (fieldType === 'radio' && field instanceof PDFRadioGroup) {
    return safeCall(() => field.getSelected() ?? '', '')
  }
  if (fieldType === 'choice' && field instanceof PDFDropdown) {
    return safeCall(() => field.getSelected()[0] ?? '', '')
  }
  if (fieldType === 'choice' && field instanceof PDFOptionList) {
    return safeCall(() => field.getSelected()[0] ?? '', '')
  }
  return undefined
}

const getRawDaString = (field: PDFField, widget?: PdfWidget): string | undefined => {
  return (
    safeCall(() => widget?.getDefaultAppearance?.(), undefined) ||
    safeCall(
      () =>
        (field as unknown as { acroField?: { getDefaultAppearance?: () => string | undefined } }).acroField?.getDefaultAppearance?.(),
      undefined,
    )
  )
}

/** 判断字段是否启用 autoSize：PDF 规范中 /DA 字号为 0 即表示 autoSize */
const inferAutoSize = (field: PDFField, widget?: PdfWidget): boolean => {
  const daStr = getRawDaString(field, widget)
  if (!daStr) return false
  const parsed = parseDefaultAppearance(daStr)
  return parsed.fontSize === 0
}

/** 从 widget 提取外观属性（边框颜色/背景色/边框宽度/DA/对齐等） */
const extractAppearance = (field: PDFField, widget?: PdfWidget): Partial<FieldAppearance> => {
  const appearance: Partial<FieldAppearance> = {}

  // — /MK (Appearance Characteristics): borderColor, backgroundColor —
  const mk = safeCall(() => widget?.getAppearanceCharacteristics?.(), undefined)
  if (mk) {
    const borderColor = safeCall(() => mk.getBorderColor?.(), undefined)
    if (borderColor && borderColor.length >= 3) {
      appearance.borderColor = rgbToHex(borderColor)
    }
    const backgroundColor = safeCall(() => mk.getBackgroundColor?.(), undefined)
    if (backgroundColor && backgroundColor.length >= 3) {
      appearance.backgroundColor = rgbToHex(backgroundColor)
    }
  }

  // — /BS (Border Style): borderWidth —
  const bs = safeCall(() => widget?.getBorderStyle?.(), undefined)
  if (bs) {
    const borderWidth = safeCall(() => bs.getWidth?.(), undefined)
    if (borderWidth !== undefined) {
      appearance.borderWidth = borderWidth
    }
  }

  // — /DA (Default Appearance): fontSize, textColor, fontFamily —
  const daStr = getRawDaString(field, widget)
  if (daStr) {
    const parsed = parseDefaultAppearance(daStr)
    if (parsed.fontSize !== undefined && parsed.fontSize > 0) appearance.fontSize = parsed.fontSize
    if (parsed.textColor) appearance.textColor = parsed.textColor
    if (parsed.fontFamily) appearance.fontFamily = parsed.fontFamily
  }

  // — /Q (Quadding): align —
  const quadding = safeCall(
    () =>
      (field as unknown as { acroField?: { getQuadding?: () => number | undefined } }).acroField?.getQuadding?.(),
    undefined,
  )
  if (quadding !== undefined) {
    appearance.align = quadding === 1 ? 'center' : quadding === 2 ? 'right' : 'left'
  }

  return appearance
}

export const extractPdfFields = async (pdfBytes: Uint8Array): Promise<FieldModel[]> => {
  const document = await PDFDocument.load(cloneBytes(pdfBytes))
  const form = document.getForm()

  const results: FieldModel[] = []
  const fields = safeCall(() => form.getFields(), [] as PDFField[])

  fields.forEach((field, index) => {
    try {
      const fieldType = getFieldType(field)
      const widgets = getWidgets(field)
      const defaultValue = inferDefaultValue(field, fieldType)
      const safeName = safeCall(() => field.getName(), `field-${index}`)

      // — 字段标志位 (Ff): readOnly, required —
      const fieldFlags = safeCall(
        () => (field as unknown as { acroField?: { getFlags?: () => number } }).acroField?.getFlags?.() ?? 0,
        0,
      )
      const readOnly = (fieldFlags & FIELD_FLAG_READ_ONLY) !== 0
      const required = (fieldFlags & FIELD_FLAG_REQUIRED) !== 0

      const options =
        fieldType === 'choice' && field instanceof PDFDropdown
          ? safeCall(() => field.getOptions(), [] as string[])
          : fieldType === 'choice' && field instanceof PDFOptionList
            ? safeCall(() => field.getOptions(), [] as string[])
            : undefined

      const radioOptions =
        fieldType === 'radio' && field instanceof PDFRadioGroup
          ? safeCall(() => field.getOptions(), [] as string[])
          : undefined

      const multiline =
        fieldType === 'text' && field instanceof PDFTextField
          ? safeCall(() => field.isMultiline(), false)
          : false

      const maxLen =
        fieldType === 'text' && field instanceof PDFTextField
          ? safeCall(() => field.getMaxLength(), undefined) ?? undefined
          : undefined

      const targetWidgets: Array<PdfWidget | undefined> = widgets.length > 0 ? widgets : [undefined]

      targetWidgets.forEach((widget, widgetIndex) => {
        const rectPdf = rectOfWidget(widget)
        const pageIndex = extractWidgetPageIndex(document, widget)
        const annotFlags = safeCall(() => widget?.getFlags?.() ?? 0, 0)
        const visibility: Visibility =
          (annotFlags & (ANNOT_FLAG_HIDDEN | ANNOT_FLAG_NO_VIEW)) !== 0 ? 'hidden' : 'visible'

        const extractedAppearance = extractAppearance(field, widget)

        const radioOnValue =
          fieldType === 'radio'
            ? radioOptions?.[widgetIndex] ??
              safeCall(() => widget?.getOnValue?.()?.decodeText?.(), undefined) ??
              `option-${widgetIndex + 1}`
            : undefined

        const model: FieldModel = {
          id: `${safeName}-${index}-${widgetIndex}`,
          fieldType,
          fieldName: safeName,
          sourceFieldName: safeName,
          sourceWidgetIndex: widgetIndex,
          pageIndex,
          rectPdf,
          flags: {
            readOnly,
            required,
            visibility,
          },
          appearance: {
            fontSize: 12,
            autoSize: inferAutoSize(field, widget),
            textColor: '#000000',
            align: 'left' as TextAlign,
            ...extractedAppearance,
          },
          defaultValue,
          multiline,
          maxLen,
          options: options ? [...options] : undefined,
          radio:
            fieldType === 'radio'
              ? {
                  groupName: safeName,
                  optionValue: radioOnValue!,
                }
              : undefined,
        }

        results.push(model)
      })
    } catch {
      // 单个字段异常时跳过，避免中断整份 PDF 的展示与编辑。
    }
  })

  return results
}
