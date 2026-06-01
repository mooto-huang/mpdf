import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  PDFWidgetAnnotation,
  type PDFField,
} from 'pdf-lib'
import type { FieldAppearance, FieldModel, FieldType, RectPdf, TextAlign, Visibility } from '../../models/field'
import { cloneBytes } from '../../utils/binary'

/** 字段标志位 (Ff entry, PDF spec Table 221) */
const FIELD_FLAG_READ_ONLY = 1 << 0  // bit 1
const FIELD_FLAG_REQUIRED = 1 << 1    // bit 2

/** 注解标志位 (F entry, PDF spec Table 170) */
const ANNOT_FLAG_HIDDEN = 1 << 1   // bit 2
const ANNOT_FLAG_NO_VIEW = 1 << 5  // bit 6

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
  if (field instanceof PDFDropdown) {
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

/** 解析 /DA (Default Appearance) 字符串中的字号、字体名和颜色 */
const parseDefaultAppearance = (daStr: string): { fontSize?: number; textColor?: string; fontFamily?: string } => {
  const result: { fontSize?: number; textColor?: string; fontFamily?: string } = {}
  const normalized = daStr.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()

  // 字体名 + 字号：格式 "/FontName fontSize Tf"
  const fontMatch = normalized.match(/\/(\S+)\s+(\d+(?:\.\d+)?)\s+Tf/)
  if (fontMatch) {
    result.fontFamily = fontMatch[1]
    result.fontSize = parseFloat(fontMatch[2])
  }

  // 文字颜色：格式 "r g b rg" (stroking) 或 "r g b rg" (non-stroking)
  const colorMatch = normalized.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/)
  if (colorMatch) {
    result.textColor = rgbToHex([parseFloat(colorMatch[1]), parseFloat(colorMatch[2]), parseFloat(colorMatch[3])])
  }

  return result
}

type PdfWidget = {
  getRectangle?: () => RectPdf
  P?: () => { ref?: unknown }
  dict?: PDFDict
  getAppearanceCharacteristics?: () => { getBorderColor?: () => number[] | undefined; getBackgroundColor?: () => number[] | undefined } | undefined
  getBorderStyle?: () => { getWidth?: () => number | undefined } | undefined
  getDefaultAppearance?: () => string | undefined
  getFlags?: () => number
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
  const pRef = widget.P?.()?.ref
  if (pRef) {
    const indexByPRef = pages.findIndex((page) => refEquals(page.ref, pRef))
    if (indexByPRef >= 0) {
      return indexByPRef
    }
  }

  const annotsRef = widget.dict?.get?.('P')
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
    return safeCall(() => field.getSelected(), undefined)
  }
  if (fieldType === 'choice' && field instanceof PDFDropdown) {
    return safeCall(() => field.getSelected()[0] ?? '', '')
  }
  if (fieldType === 'choice' && field instanceof PDFOptionList) {
    return safeCall(() => field.getSelected()[0] ?? '', '')
  }
  return undefined
}

/** 判断字段是否启用 autoSize：PDF 规范中 /DA 字号为 0 即表示 autoSize */
const inferAutoSize = (field: PDFField, widget?: PdfWidget): boolean => {
  const daStr =
    safeCall(() => widget?.getDefaultAppearance?.(), undefined) ||
    safeCall(
      () =>
        (field as unknown as { acroField?: { getDefaultAppearance?: () => string | undefined } }).acroField?.getDefaultAppearance?.(),
      undefined,
    )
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
  // widget 级 /DA 优先，fallback 到 acroField 级 /DA
  const daStr =
    safeCall(() => widget?.getDefaultAppearance?.(), undefined) ||
    safeCall(
      () =>
        (field as unknown as { acroField?: { getDefaultAppearance?: () => string | undefined } }).acroField?.getDefaultAppearance?.(),
      undefined,
    )
  if (daStr) {
    const parsed = parseDefaultAppearance(daStr)
    // 字号为 0 是 autoSize 标识，不是实际字号，跳过以免覆盖默认值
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
    const firstWidget = widgets[0]
    const rectPdf = rectOfWidget(firstWidget)
    const pageIndex = extractWidgetPageIndex(document, firstWidget)
    const defaultValue = inferDefaultValue(field, fieldType)

    const safeName = safeCall(() => field.getName(), `field-${index}`)

    // — 字段标志位 (Ff): readOnly, required —
    const fieldFlags = safeCall(
      () => (field as unknown as { acroField?: { getFlags?: () => number } }).acroField?.getFlags?.() ?? 0,
      0,
    )
    const readOnly = (fieldFlags & FIELD_FLAG_READ_ONLY) !== 0
    const required = (fieldFlags & FIELD_FLAG_REQUIRED) !== 0

    // — 注解标志位 (F): visibility —
    const annotFlags = safeCall(() => firstWidget?.getFlags?.() ?? 0, 0)
    const visibility: Visibility =
      (annotFlags & (ANNOT_FLAG_HIDDEN | ANNOT_FLAG_NO_VIEW)) !== 0 ? 'hidden' : 'visible'

    const options =
      fieldType === 'choice' && field instanceof PDFDropdown
        ? safeCall(() => field.getOptions(), [] as string[])
        : fieldType === 'choice' && field instanceof PDFOptionList
          ? safeCall(() => field.getOptions(), [] as string[])
          : undefined

    // — 单选按钮选项 —
    const radioOptions =
      fieldType === 'radio' && field instanceof PDFRadioGroup
        ? safeCall(() => field.getOptions(), [] as string[])
        : undefined

    const extractedAppearance = extractAppearance(field, firstWidget)

    const model = {
      id: `${safeName}-${index}`,
      fieldType,
      fieldName: safeName,
      pageIndex,
      rectPdf,
      flags: {
        readOnly,
        required,
        visibility,
      },
      appearance: {
        fontSize: 12,
        autoSize: inferAutoSize(field, firstWidget),
        borderColor: '#409eff',
        backgroundColor: '#ffffff',
        align: 'left' as TextAlign,
        ...extractedAppearance,
      },
      defaultValue,
      multiline: fieldType === 'text' && field instanceof PDFTextField
        ? safeCall(() => field.isMultiline(), false)
        : false,
      maxLen: fieldType === 'text' && field instanceof PDFTextField
        ? safeCall(() => field.getMaxLength(), undefined) ?? undefined
        : undefined,
      options,
      radio:
        fieldType === 'radio'
          ? {
              groupName: safeName,
              optionValue: radioOptions?.[0] ?? 'option-1',
            }
          : undefined,
    } satisfies FieldModel

    results.push(model)
    } catch {
      // 单个字段异常时跳过，避免中断整份 PDF 的展示与编辑。
    }
  })

  return results
}
