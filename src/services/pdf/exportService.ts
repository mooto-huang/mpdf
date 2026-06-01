import fontkit from '@pdf-lib/fontkit'
import { StandardFonts, PDFDocument, PDFDict, PDFStream, PDFName, PDFNumber, PDFString, PDFHexString, PDFArray, rgb, type PDFFont } from 'pdf-lib'
import type { FieldModel, BuiltinFont } from '../../models/field'
import { loadSystemFontData } from '../font/fontService'
import { cloneBytes } from '../../utils/binary'

/** 字段标志位 (Ff entry, PDF spec Table 221) */
const FIELD_FLAG_READ_ONLY = 1 << 0  // bit 1
const FIELD_FLAG_REQUIRED = 1 << 1    // bit 2

/** 注解标志位 (F entry, PDF spec Table 170) */
const ANNOT_FLAG_HIDDEN = 1 << 1   // bit 2
const ANNOT_FLAG_NO_VIEW = 1 << 5  // bit 6

const BUILTIN_FONT_URLS: Record<BuiltinFont, string[]> = {
  'source-han-sans': ['/fonts/SourceHanSansSC-Regular.ttf', '/fonts/SourceHanSansSC-Regular.otf'],
  'source-han-serif': ['/fonts/SourceHanSerifCN-Regular.ttf'],
}

const builtinFontCache = new Map<BuiltinFont, Uint8Array>()

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const fetchWithRetry = async (url: string, maxRetries = 3): Promise<ArrayBuffer> => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.arrayBuffer()
    } catch (error) {
      if (attempt === maxRetries - 1) throw error
      await delay(500 * Math.pow(2, attempt))
    }
  }
  throw new Error('Unreachable')
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const parseColorToRgb = (color?: string) => {
  if (!color) {
    return undefined
  }

  const text = color.trim().toLowerCase()
  if (!text) {
    return undefined
  }

  const hex = text.startsWith('#') ? text.slice(1) : text
  if (/^[0-9a-f]{3,8}$/i.test(hex)) {
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16)
      const g = parseInt(hex[1] + hex[1], 16)
      const b = parseInt(hex[2] + hex[2], 16)
      return rgb(r / 255, g / 255, b / 255)
    }

    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      return rgb(r / 255, g / 255, b / 255)
    }
  }

  const match = text.match(/rgba?\(([^)]+)\)/)
  if (match) {
    const parts = match[1].split(',').map((part) => part.trim())
    if (parts.length >= 3) {
      const r = clamp(Number(parts[0]), 0, 255)
      const g = clamp(Number(parts[1]), 0, 255)
      const b = clamp(Number(parts[2]), 0, 255)
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return rgb(r / 255, g / 255, b / 255)
      }
    }
  }

  return undefined
}

const buildWidgetStyle = (field: FieldModel) => {
  const borderColor = parseColorToRgb(field.appearance.borderColor)
  const backgroundColor = parseColorToRgb(field.appearance.backgroundColor)
  const textColor = parseColorToRgb(field.appearance.textColor ?? field.appearance.borderColor)
  const borderWidth = clamp(field.appearance.borderWidth ?? 1, 0.5, 6)

  return {
    borderColor,
    backgroundColor,
    textColor,
    borderWidth,
  }
}

const hasPrefix = (bytes: Uint8Array, prefix: number[]) =>
  bytes.length >= prefix.length && prefix.every((value, index) => bytes[index] === value)

const isOtfCffBytes = (bytes: Uint8Array) => hasPrefix(bytes, [0x4f, 0x54, 0x54, 0x4f])

const isSupportedFontBytes = (bytes: Uint8Array) => {
  // OTF: OTTO
  if (hasPrefix(bytes, [0x4f, 0x54, 0x54, 0x4f])) {
    return true
  }
  // TTF: 00 01 00 00
  if (hasPrefix(bytes, [0x00, 0x01, 0x00, 0x00])) {
    return true
  }
  // TTC: ttcf
  if (hasPrefix(bytes, [0x74, 0x74, 0x63, 0x66])) {
    return true
  }
  return false
}

const loadBuiltinFontBytes = async (family: BuiltinFont): Promise<Uint8Array> => {
  const cached = builtinFontCache.get(family)
  if (cached) return cloneBytes(cached)

  const urls = BUILTIN_FONT_URLS[family]
  for (const url of urls) {
    try {
      const buffer = await fetchWithRetry(url)
      const bytes = new Uint8Array(buffer)
      if (!isSupportedFontBytes(bytes)) continue
      builtinFontCache.set(family, bytes)
      return cloneBytes(bytes)
    } catch {
      continue
    }
  }

  const label = family === 'source-han-serif' ? '思源宋体' : '思源黑体'
  throw new Error(
    `未加载到有效的${label}字体文件。请将字体文件放到以下任一路径：${urls.join(', ')}`,
  )
}

/**
 * 根据 FontFamily 获取字体对象
 * - StandardFont: 使用 pdf-lib 内置标准字体（不需要嵌入、不需要 fontkit）
 * - BuiltinFont: 加载 public/fonts/ 中的字体文件（需要 fontkit）
 * - SystemFont: 通过 fontService 加载系统字体（需要 fontkit）
 */
const getFont = async (
  pdfDocument: PDFDocument,
  fontFamily: string | undefined,
  fontCache: Map<string, PDFFont>,
): Promise<PDFFont> => {
  const family = fontFamily || 'Helvetica'

  const cached = fontCache.get(family)
  if (cached) return cached

  let font: PDFFont

  // PDF 标准字体
  if (family === 'Helvetica' || family === 'TimesRoman' || family === 'Courier') {
    const standardFontName =
      family === 'TimesRoman' ? StandardFonts.TimesRoman
        : family === 'Courier' ? StandardFonts.Courier
        : StandardFonts.Helvetica
    font = await pdfDocument.embedFont(standardFontName)
  }
  // 内置中文字体
  else if (family === 'source-han-sans' || family === 'source-han-serif') {
    pdfDocument.registerFontkit(fontkit)
    const fontBytes = await loadBuiltinFontBytes(family as BuiltinFont)
    font = await pdfDocument.embedFont(fontBytes, { subset: !isOtfCffBytes(fontBytes) })
  }
  // 系统字体
  else if (family.startsWith('system:')) {
    pdfDocument.registerFontkit(fontkit)
    const postscriptName = family.slice(7)
    const fontData = await loadSystemFontData(postscriptName)
    font = await pdfDocument.embedFont(new Uint8Array(fontData), { subset: true })
  }
  // Fallback
  else {
    font = await pdfDocument.embedFont(StandardFonts.Helvetica)
  }

  fontCache.set(family, font)
  return font
}

const getTargetPage = (pdfDocument: PDFDocument, pageIndex: number) => {
  const pages = pdfDocument.getPages()
  return pages[pageIndex] ?? pages[0]
}

const ensureTextField = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
  const style = buildWidgetStyle(field)
  try {
    return form.getTextField(field.fieldName)
  } catch {
    const page = getTargetPage(pdfDocument, field.pageIndex)
    const created = form.createTextField(field.fieldName)
    created.addToPage(page, {
      x: field.rectPdf.x,
      y: field.rectPdf.y,
      width: field.rectPdf.width,
      height: field.rectPdf.height,
      ...style,
    })
    return created
  }
}

const ensureCheckBox = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
  const style = buildWidgetStyle(field)
  try {
    return form.getCheckBox(field.fieldName)
  } catch {
    const page = getTargetPage(pdfDocument, field.pageIndex)
    const created = form.createCheckBox(field.fieldName)
    created.addToPage(page, {
      x: field.rectPdf.x,
      y: field.rectPdf.y,
      width: field.rectPdf.width,
      height: field.rectPdf.height,
      ...style,
    })
    return created
  }
}

const ensureChoice = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
  const style = buildWidgetStyle(field)
  try {
    return form.getDropdown(field.fieldName)
  } catch {
    const page = getTargetPage(pdfDocument, field.pageIndex)
    const created = form.createDropdown(field.fieldName)
    created.addToPage(page, {
      x: field.rectPdf.x,
      y: field.rectPdf.y,
      width: field.rectPdf.width,
      height: field.rectPdf.height,
      ...style,
    })
    return created
  }
}

const ensureRadioGroup = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
  const style = buildWidgetStyle(field)
  const groupName = field.radio?.groupName ?? field.fieldName
  try {
    return form.getRadioGroup(groupName)
  } catch {
    const created = form.createRadioGroup(groupName)
    const page = getTargetPage(pdfDocument, field.pageIndex)
    created.addOptionToPage(field.radio?.optionValue ?? 'option-1', page, {
      x: field.rectPdf.x,
      y: field.rectPdf.y,
      width: field.rectPdf.width,
      height: field.rectPdf.height,
      ...style,
    })
    return created
  }
}

/** 将字段的 rectPdf 写入 widget 的 /Rect，确保拖动后位置同步到 PDF */
const updateWidgetRect = (target: unknown, rect: { x: number; y: number; width: number; height: number }): void => {
  try {
    const acroField = (target as { acroField?: { dict?: PDFDict } }).acroField
    if (!acroField?.dict) return
    const dict = acroField.dict
    const { x, y, width, height } = rect
    const rectArray = [x, y, x + width, y + height]

    const kids = dict.lookup(PDFName.of('Kids'))
    if (kids instanceof PDFArray && kids.size() > 0) {
      // 字段有独立的 widget Kids
      for (let i = 0; i < kids.size(); i++) {
        const kid = kids.lookup(i)
        if (kid instanceof PDFDict) {
          kid.set(PDFName.of('Rect'), kid.context.obj(rectArray))
        }
      }
    } else {
      // 合并的 field+widget（字段自身即为 widget）
      dict.set(PDFName.of('Rect'), dict.context.obj(rectArray))
    }
  } catch { /* 静默 */ }
}

/** 获取字段的底层 PDFDict（处理 acroField 层级） */
const getFieldDict = (target: unknown): PDFDict | null => {
  try {
    const acroField = (target as { acroField?: { dict?: unknown } }).acroField
    if (!acroField) return null
    const dict = (acroField as { dict?: unknown }).dict
    return dict instanceof PDFDict ? dict : null
  } catch {
    return null
  }
}

/** 获取字段的所有 Widget 字典（处理 Kids 结构） */
const getWidgetDicts = (dict: PDFDict): PDFDict[] => {
  try {
    const dicts: PDFDict[] = [dict]
    const kids = dict.lookup(PDFName.of('Kids'))
    if (kids instanceof PDFArray) {
      for (let i = 0; i < kids.size(); i++) {
        const kid = kids.lookup(i)
        if (kid instanceof PDFDict) dicts.push(kid)
      }
    }
    return dicts
  } catch {
    return [dict]
  }
}

/** 修改 /DA 中的字号 */
const setDaFontSize = (dict: PDFDict, fontSize: number): void => {
  try {
    const daValue = dict.lookup(PDFName.of('DA'))
    if (!daValue) return
    let daText: string
    if (daValue instanceof PDFString) {
      daText = daValue.asString()
    } else if (daValue instanceof PDFHexString) {
      daText = daValue.decodeText()
    } else {
      daText = String(daValue)
    }
    const updatedDa = daText
      .replace(/\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\d+(?:\.\d+)?(?=\s+Tf)/, String(fontSize))
    dict.set(PDFName.of('DA'), PDFString.of(updatedDa))
  } catch { /* 静默 */ }
}

/** 将 /AP /N 替换为空外观流 */
const replaceApWithEmptyStream = (widgetDict: PDFDict, pdfDocument: PDFDocument): void => {
  try {
    const ap = widgetDict.lookup(PDFName.of('AP'))
    if (!(ap instanceof PDFDict)) return
    const normalAppearance = ap.lookup(PDFName.of('N'))
    if (!(normalAppearance instanceof PDFStream)) return
    const bbox = normalAppearance.dict.get(PDFName.of('BBox'))
    const subtype = normalAppearance.dict.get(PDFName.of('Subtype'))
    const emptyStream = pdfDocument.context.stream(new Uint8Array([0x71, 0x20, 0x51])) // 'q Q'
    if (bbox) emptyStream.dict.set(PDFName.of('BBox'), bbox)
    if (subtype) emptyStream.dict.set(PDFName.of('Subtype'), subtype)
    ap.set(PDFName.of('N'), pdfDocument.context.register(emptyStream))
  } catch { /* 静默 */ }
}

/** 将字段标志（readOnly / required）写入 /Ff */
const applyFieldFlags = (target: unknown, field: FieldModel): void => {
  const dict = getFieldDict(target)
  if (!dict) return
  try {
    const ffValue = dict.lookup(PDFName.of('Ff'))
    let flags = 0
    if (ffValue instanceof PDFNumber) {
      flags = ffValue.asNumber()
    }
    if (field.flags.readOnly) {
      flags |= FIELD_FLAG_READ_ONLY
    } else {
      flags &= ~FIELD_FLAG_READ_ONLY
    }
    if (field.flags.required) {
      flags |= FIELD_FLAG_REQUIRED
    } else {
      flags &= ~FIELD_FLAG_REQUIRED
    }
    dict.set(PDFName.of('Ff'), PDFNumber.of(flags))
  } catch { /* 静默 */ }
}

/** 将 visibility 写入 widget 注解的 /F 标志 */
const applyVisibility = (target: unknown, field: FieldModel): void => {
  const dict = getFieldDict(target)
  if (!dict) return
  try {
    const widgetDicts = getWidgetDicts(dict)
    for (const widgetDict of widgetDicts) {
      const fValue = widgetDict.lookup(PDFName.of('F'))
      let annotFlags = 0
      if (fValue instanceof PDFNumber) {
        annotFlags = fValue.asNumber()
      }
      if (field.flags.visibility === 'hidden') {
        annotFlags |= ANNOT_FLAG_HIDDEN
        annotFlags |= ANNOT_FLAG_NO_VIEW
      } else {
        annotFlags &= ~ANNOT_FLAG_HIDDEN
        annotFlags &= ~ANNOT_FLAG_NO_VIEW
      }
      widgetDict.set(PDFName.of('F'), PDFNumber.of(annotFlags))
    }
  } catch { /* 静默 */ }
}

/** 将 alignment 写入字段的 /Q (Quadding) */
const applyAlignment = (target: unknown, field: FieldModel): void => {
  if (field.appearance.align === undefined) return
  const dict = getFieldDict(target)
  if (!dict) return
  try {
    const quadding = field.appearance.align === 'center' ? 1 : field.appearance.align === 'right' ? 2 : 0
    dict.set(PDFName.of('Q'), PDFNumber.of(quadding))
  } catch { /* 静默 */ }
}

/** 将文本颜色写入 /DA 中的 rg 操作符 */
const setDaTextColor = (dict: PDFDict, colorHex: string): void => {
  try {
    const daValue = dict.lookup(PDFName.of('DA'))
    if (!daValue) return
    let daText: string
    if (daValue instanceof PDFString) {
      daText = daValue.asString()
    } else if (daValue instanceof PDFHexString) {
      daText = daValue.decodeText()
    } else {
      daText = String(daValue)
    }
    const hex = colorHex.replace('#', '')
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return
    const r = parseInt(hex.slice(0, 2), 16) / 255
    const g = parseInt(hex.slice(2, 4), 16) / 255
    const b = parseInt(hex.slice(4, 6), 16) / 255
    const normalized = daText.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()
    const updatedDa = normalized.replace(
      /[\d.]+\s+[\d.]+\s+[\d.]+\s+rg/,
      `${r} ${g} ${b} rg`,
    )
    dict.set(PDFName.of('DA'), PDFString.of(updatedDa))
  } catch { /* 静默 */ }
}

/** 应用 autoSize 设置：/DA 字号=0 + /AP 存在（/DR 由 ensureAcroFormDR 统一设置） */
const applyAutoSize = (field: FieldModel, target: unknown, pdfDocument: PDFDocument): void => {
  if (field.fieldType !== 'text' || field.multiline) return
  if (!field.appearance.autoSize) return

  const dict = getFieldDict(target)
  if (!dict) return

  // /DA 字号设为 0 启用 autoSize
  setDaFontSize(dict, 0)

  // /AP 作为失焦回退渲染（"q Q" 空流即可）
  const widgetDicts = getWidgetDicts(dict)
  for (const widgetDict of widgetDicts) {
    replaceApWithEmptyStream(widgetDict, pdfDocument)
  }
}

/** 确保 AcroForm 上存在 /DR（Default Resources），包含所用字体引用。
 *  PDF 阅读器需要 /DR 中的字体度量来计算 autoSize 字号。
 *  注意：pdf-lib 的 updateAppearances(font) 不会设置 AcroForm 级别的 /DR。 */
const ensureAcroFormDR = (
  form: ReturnType<PDFDocument['getForm']>,
  fontCache: Map<string, PDFFont>,
): void => {
  try {
    const acroFormDict = form.acroForm.dict
    // 如果已有 /DR 则保留
    if (acroFormDict.lookup(PDFName.of('DR'))) return

    const ctx = acroFormDict.context
    const fontsDict = ctx.obj({})

    for (const [name, font] of fontCache.entries()) {
      ;(fontsDict as PDFDict).set(PDFName.of(name), font.ref)
    }

    const drDict = ctx.obj({ Font: fontsDict })
    acroFormDict.set(PDFName.of('DR'), ctx.register(drDict))
  } catch { /* 静默 */ }
}

export const exportPdf = async (bytes: Uint8Array, fields: FieldModel[]): Promise<Uint8Array> => {
  const pdfDocument = await PDFDocument.load(cloneBytes(bytes))
  const form = pdfDocument.getForm()
  const fontCache = new Map<string, PDFFont>()

  for (const field of fields) {
    if (field.fieldType === 'text') {
      const textField = ensureTextField(form, field, pdfDocument)
      const font = await getFont(pdfDocument, field.appearance.fontFamily, fontCache)
      textField.setText(typeof field.defaultValue === 'string' ? field.defaultValue : '')
      // 对所有 text 字段（包括 autoSize）都显式设置字号，
      // 确保 updateAppearances 生成的 /AP 外观流有有效字号
      const fontSize = field.appearance.fontSize && field.appearance.fontSize > 0
        ? field.appearance.fontSize
        : 12
      textField.setFontSize(fontSize)
      if (field.multiline) {
        textField.enableMultiline()
      } else {
        textField.disableMultiline()
      }
      if (field.maxLen && field.maxLen > 0) {
        textField.setMaxLength(field.maxLen)
      }
      // 写入 /DA 文本颜色（在 updateAppearances 之前，以便 AP 流使用正确颜色）
      const textColor = field.appearance.textColor
      if (textColor) {
        const dict = getFieldDict(textField)
        if (dict) setDaTextColor(dict, textColor)
      }
      // 写入 /Q 对齐方式（在 updateAppearances 之前，以便 AP 流使用正确对齐）
      applyAlignment(textField, field)
      // 始终调用 updateAppearances 生成外观并嵌入字体资源，autoSize 字段保留 /AP 作为兼容回退
      textField.updateAppearances(font)
      applyAutoSize(field, textField, pdfDocument)
      applyFieldFlags(textField, field)
      applyVisibility(textField, field)
      updateWidgetRect(textField, field.rectPdf)
      continue
    }

    if (field.fieldType === 'checkbox') {
      const checkbox = ensureCheckBox(form, field, pdfDocument)
      if (field.defaultValue) {
        checkbox.check()
      } else {
        checkbox.uncheck()
      }
      applyFieldFlags(checkbox, field)
      applyVisibility(checkbox, field)
      updateWidgetRect(checkbox, field.rectPdf)
      continue
    }

    if (field.fieldType === 'choice') {
      const choice = ensureChoice(form, field, pdfDocument)
      if (field.appearance.fontSize && field.appearance.fontSize > 0) {
        try {
          choice.setFontSize(field.appearance.fontSize)
        } catch {
          // 某些字段在特定 PDF 上不支持修改字号，忽略即可。
        }
      }
      const options = field.options ?? []
      if (options.length > 0) {
        choice.setOptions(options)
      }
      if (typeof field.defaultValue === 'string' && field.defaultValue.length > 0) {
        try {
          choice.select(field.defaultValue)
        } catch {
          // 用户输入可能不在 options 中：首版按宽松策略忽略。
        }
      }

      const font = await getFont(pdfDocument, field.appearance.fontFamily, fontCache)
      // 写入 /DA 文本颜色
      const choiceTextColor = field.appearance.textColor
      if (choiceTextColor) {
        const dict = getFieldDict(choice)
        if (dict) setDaTextColor(dict, choiceTextColor)
      }
      ;(choice as unknown as { updateAppearances?: (font: PDFFont) => void }).updateAppearances?.(
          font,
        )
      applyFieldFlags(choice, field)
      applyVisibility(choice, field)
      updateWidgetRect(choice, field.rectPdf)
      continue
    }

    if (field.fieldType === 'radio') {
      const optionValue = field.radio?.optionValue ?? 'option-1'
      const radio = ensureRadioGroup(form, field, pdfDocument)
      try {
        radio.select(optionValue)
      } catch {
        const page = getTargetPage(pdfDocument, field.pageIndex)
        radio.addOptionToPage(optionValue, page, {
          x: field.rectPdf.x,
          y: field.rectPdf.y,
          width: field.rectPdf.width,
          height: field.rectPdf.height,
          ...buildWidgetStyle(field),
        })
        radio.select(optionValue)
      }
      applyFieldFlags(radio, field)
      applyVisibility(radio, field)
      updateWidgetRect(radio, field.rectPdf)
    }
  }

  // 设置 AcroForm /DR，PDF 阅读器需要它来计算 autoSize 字体大小
  ensureAcroFormDR(form, fontCache)

  const saved = await pdfDocument.save()
  return new Uint8Array(saved)
}
