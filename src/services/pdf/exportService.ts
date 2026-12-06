import fontkit from '@pdf-lib/fontkit'
import {
  PDFArray,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFStream,
  PDFString,
  PDFTextField,
  StandardFonts,
  rgb,
  type PDFField,
  type PDFFont,
} from 'pdf-lib'
import type { BuiltinFont, FieldModel, FieldType } from '../../models/field'
import { loadSystemFontData } from '../font/fontService'
import { cloneBytes } from '../../utils/binary'

/** 字段标志位 (Ff entry, PDF spec Table 221) */
const FIELD_FLAG_READ_ONLY = 1 << 0 // bit 1
const FIELD_FLAG_REQUIRED = 1 << 1 // bit 2

/** 注解标志位 (F entry, PDF spec Table 170) */
const ANNOT_FLAG_HIDDEN = 1 << 1 // bit 2
const ANNOT_FLAG_NO_VIEW = 1 << 5 // bit 6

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

const parseColorRgbComponents = (color?: string): [number, number, number] | undefined => {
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
      const r = parseInt(hex[0] + hex[0], 16) / 255
      const g = parseInt(hex[1] + hex[1], 16) / 255
      const b = parseInt(hex[2] + hex[2], 16) / 255
      return [r, g, b]
    }

    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16) / 255
      const g = parseInt(hex.slice(2, 4), 16) / 255
      const b = parseInt(hex.slice(4, 6), 16) / 255
      return [r, g, b]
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
        return [r / 255, g / 255, b / 255]
      }
    }
  }

  return undefined
}

const parseColorToRgb = (color?: string) => {
  const parts = parseColorRgbComponents(color)
  return parts ? rgb(parts[0], parts[1], parts[2]) : undefined
}

const buildWidgetStyle = (field: FieldModel) => {
  const borderColor = parseColorToRgb(field.appearance.borderColor)
  const backgroundColor = parseColorToRgb(field.appearance.backgroundColor)
  const textColor = parseColorToRgb(field.appearance.textColor) ?? rgb(0, 0, 0)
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
  if (hasPrefix(bytes, [0x4f, 0x54, 0x54, 0x4f])) return true
  if (hasPrefix(bytes, [0x00, 0x01, 0x00, 0x00])) return true
  if (hasPrefix(bytes, [0x74, 0x74, 0x63, 0x66])) return true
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

const getFont = async (
  pdfDocument: PDFDocument,
  fontFamily: string | undefined,
  fontCache: Map<string, PDFFont>,
  usedFonts: Set<PDFFont>,
): Promise<PDFFont> => {
  const family = fontFamily || 'Helvetica'

  const cached = fontCache.get(family)
  if (cached) {
    usedFonts.add(cached)
    return cached
  }

  let font: PDFFont

  if (family === 'Helvetica' || family === 'TimesRoman' || family === 'Courier') {
    const standardFontName =
      family === 'TimesRoman'
        ? StandardFonts.TimesRoman
        : family === 'Courier'
          ? StandardFonts.Courier
          : StandardFonts.Helvetica
    font = await pdfDocument.embedFont(standardFontName)
  } else if (family === 'source-han-sans' || family === 'source-han-serif') {
    pdfDocument.registerFontkit(fontkit)
    const fontBytes = await loadBuiltinFontBytes(family as BuiltinFont)
    font = await pdfDocument.embedFont(fontBytes, { subset: !isOtfCffBytes(fontBytes) })
  } else if (family.startsWith('system:')) {
    pdfDocument.registerFontkit(fontkit)
    const postscriptName = family.slice(7)
    const fontData = await loadSystemFontData(postscriptName)
    font = await pdfDocument.embedFont(new Uint8Array(fontData), { subset: true })
  } else {
    font = await pdfDocument.embedFont(StandardFonts.Helvetica)
  }

  fontCache.set(family, font)
  usedFonts.add(font)
  return font
}

const getTargetPage = (pdfDocument: PDFDocument, pageIndex: number) => {
  const pages = pdfDocument.getPages()
  return pages[pageIndex] ?? pages[0]
}

const matchesPdfFieldType = (pdfField: PDFField, fieldType: FieldType): boolean => {
  if (fieldType === 'text') return pdfField instanceof PDFTextField
  if (fieldType === 'checkbox') return pdfField instanceof PDFCheckBox
  if (fieldType === 'radio') return pdfField instanceof PDFRadioGroup
  if (fieldType === 'choice') return pdfField instanceof PDFDropdown || pdfField instanceof PDFOptionList
  return false
}

const getWidgetCount = (pdfField: PDFField): number => {
  try {
    const widgets = (pdfField as unknown as { acroField?: { getWidgets?: () => unknown[] } }).acroField?.getWidgets?.()
    return Array.isArray(widgets) ? widgets.length : 0
  } catch {
    return 0
  }
}

const extractWidgetPageIdx = (pdfDocument: PDFDocument, widget: unknown): number => {
  try {
    const w = widget as { P?: () => unknown; dict?: PDFDict }
    const pages = pdfDocument.getPages()
    const pVal = w.P?.()
    const pRef = pVal && typeof pVal === 'object' && 'ref' in pVal ? (pVal as { ref?: unknown }).ref : pVal
    const byPRef = pRef ? pages.findIndex((p) => p.ref === pRef) : -1
    if (byPRef >= 0) return byPRef
    const dictP = w.dict?.get?.(PDFName.of('P'))
    const byDict = dictP ? pages.findIndex((p) => p.ref === dictP) : -1
    return byDict >= 0 ? byDict : 0
  } catch {
    return 0
  }
}

/** 获取字段的底层 PDFDict */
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

/** 仅返回真正的 Widget 注解字典列表（存在 Kids 时只返回 Kids，避免污染父字段字典） */
const getWidgetDicts = (dict: PDFDict): PDFDict[] => {
  try {
    const kids = dict.lookup(PDFName.of('Kids'))
    if (kids instanceof PDFArray && kids.size() > 0) {
      const result: PDFDict[] = []
      for (let i = 0; i < kids.size(); i++) {
        const kid = kids.lookup(i)
        if (kid instanceof PDFDict) result.push(kid)
      }
      return result.length > 0 ? result : [dict]
    }
    return [dict]
  } catch {
    return [dict]
  }
}

/** 将单个 widget 的位置、/MK 边框背景、/BS 线宽、/F 可见性写回 PDF */
const applyWidgetVisualStyle = (widgetDict: PDFDict, field: FieldModel): void => {
  try {
    const ctx = widgetDict.context
    const { x, y, width, height } = field.rectPdf
    widgetDict.set(PDFName.of('Rect'), ctx.obj([x, y, x + width, y + height]))

    // /MK：边框色 (BC) 与背景色 (BG)
    let mk = widgetDict.lookup(PDFName.of('MK'))
    const borderRgb = parseColorRgbComponents(field.appearance.borderColor)
    const bgRgb = parseColorRgbComponents(field.appearance.backgroundColor)

    if (borderRgb || bgRgb) {
      if (!(mk instanceof PDFDict)) {
        mk = ctx.obj({})
        widgetDict.set(PDFName.of('MK'), mk)
      }
      const mkDict = mk as PDFDict
      if (borderRgb) {
        mkDict.set(PDFName.of('BC'), ctx.obj(borderRgb))
      } else {
        mkDict.delete(PDFName.of('BC'))
      }
      if (bgRgb) {
        mkDict.set(PDFName.of('BG'), ctx.obj(bgRgb))
      } else {
        mkDict.delete(PDFName.of('BG'))
      }
    } else if (mk instanceof PDFDict) {
      mk.delete(PDFName.of('BC'))
      mk.delete(PDFName.of('BG'))
    }

    // /BS：边框线宽
    if (field.appearance.borderWidth !== undefined) {
      let bs = widgetDict.lookup(PDFName.of('BS'))
      if (!(bs instanceof PDFDict)) {
        bs = ctx.obj({})
        widgetDict.set(PDFName.of('BS'), bs)
      }
      ;(bs as PDFDict).set(PDFName.of('W'), PDFNumber.of(clamp(field.appearance.borderWidth, 0.5, 6)))
    }

    // /F：可见性标志
    const fValue = widgetDict.lookup(PDFName.of('F'))
    let annotFlags = fValue instanceof PDFNumber ? fValue.asNumber() : 4 // bit 3 = Print
    if (field.flags.visibility === 'hidden') {
      annotFlags |= ANNOT_FLAG_HIDDEN | ANNOT_FLAG_NO_VIEW
    } else {
      annotFlags &= ~(ANNOT_FLAG_HIDDEN | ANNOT_FLAG_NO_VIEW)
    }
    widgetDict.set(PDFName.of('F'), PDFNumber.of(annotFlags))
  } catch {
    /* 静默 */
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
  } catch {
    /* 静默 */
  }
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
  } catch {
    /* 静默 */
  }
}

/** 将字段标志（readOnly / required）写入 /Ff */
const applyFieldFlags = (target: unknown, field: FieldModel): void => {
  const dict = getFieldDict(target)
  if (!dict) return
  try {
    const ffValue = dict.lookup(PDFName.of('Ff'))
    let flags = ffValue instanceof PDFNumber ? ffValue.asNumber() : 0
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
  } catch {
    /* 静默 */
  }
}

/** 将 alignment 写入字段的 /Q (Quadding) */
const applyAlignment = (target: unknown, field: FieldModel): void => {
  if (field.appearance.align === undefined) return
  const dict = getFieldDict(target)
  if (!dict) return
  try {
    const quadding = field.appearance.align === 'center' ? 1 : field.appearance.align === 'right' ? 2 : 0
    dict.set(PDFName.of('Q'), PDFNumber.of(quadding))
  } catch {
    /* 静默 */
  }
}

/** 将文本颜色写入 /DA（兼容 RGB `r g b rg`、灰度 `g g` 以及无颜色指令场景） */
const setDaTextColor = (dict: PDFDict, colorHex: string): void => {
  try {
    const rgbParts = parseColorRgbComponents(colorHex)
    if (!rgbParts) return
    const [r, g, b] = rgbParts
    const rgOp = `${r} ${g} ${b} rg`

    const daValue = dict.lookup(PDFName.of('DA'))
    if (!daValue) {
      dict.set(PDFName.of('DA'), PDFString.of(`/Helv 12 Tf ${rgOp}`))
      return
    }

    let daText: string
    if (daValue instanceof PDFString) {
      daText = daValue.asString()
    } else if (daValue instanceof PDFHexString) {
      daText = daValue.decodeText()
    } else {
      daText = String(daValue)
    }

    const normalized = daText.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()
    let updatedDa: string
    if (/[\d.]+\s+[\d.]+\s+[\d.]+\s+rg/.test(normalized)) {
      updatedDa = normalized.replace(/[\d.]+\s+[\d.]+\s+[\d.]+\s+rg/, rgOp)
    } else if (/(?:^|\s)[\d.]+\s+g(?=\s|$)/.test(normalized)) {
      updatedDa = normalized.replace(/(?:^|\s)[\d.]+\s+g(?=\s|$)/, ` ${rgOp}`).trim()
    } else {
      updatedDa = `${normalized} ${rgOp}`.trim()
    }
    dict.set(PDFName.of('DA'), PDFString.of(updatedDa))
  } catch {
    /* 静默 */
  }
}

/** 应用 autoSize 设置：/DA 字号=0 + /AP 处理 */
const applyAutoSize = (field: FieldModel, target: unknown, pdfDocument: PDFDocument): boolean => {
  if (field.fieldType !== 'text' || field.multiline) return false
  if (!field.appearance.autoSize) return false

  const dict = getFieldDict(target)
  if (!dict) return false

  setDaFontSize(dict, 0)

  const widgetDicts = getWidgetDicts(dict)
  for (const widgetDict of widgetDicts) {
    replaceApWithEmptyStream(widgetDict, pdfDocument)
  }
  return true
}

/** 确保 AcroForm /DR/Font 中包含所有实际使用的字体（使用 font.name 与 /DA 保持一致，并合并已有 /DR） */
const ensureAcroFormDR = (
  form: ReturnType<PDFDocument['getForm']>,
  usedFonts: Set<PDFFont>,
  hasAutoSize: boolean,
): void => {
  try {
    const acroFormDict = form.acroForm.dict
    const ctx = acroFormDict.context

    let drDict = acroFormDict.lookup(PDFName.of('DR'))
    if (!(drDict instanceof PDFDict)) {
      drDict = ctx.obj({})
      acroFormDict.set(PDFName.of('DR'), ctx.register(drDict))
    }

    let fontsDict = (drDict as PDFDict).lookup(PDFName.of('Font'))
    if (!(fontsDict instanceof PDFDict)) {
      fontsDict = ctx.obj({})
      ;(drDict as PDFDict).set(PDFName.of('Font'), fontsDict)
    }

    for (const font of usedFonts) {
      ;(fontsDict as PDFDict).set(PDFName.of(font.name), font.ref)
    }

    if (hasAutoSize) {
      acroFormDict.set(PDFName.of('NeedAppearances'), ctx.obj(true))
    }
  } catch {
    /* 静默 */
  }
}

export const exportPdf = async (bytes: Uint8Array, fields: FieldModel[]): Promise<Uint8Array> => {
  const pdfDocument = await PDFDocument.load(cloneBytes(bytes))
  const form = pdfDocument.getForm()
  const fontCache = new Map<string, PDFFont>()
  const usedFonts = new Set<PDFFont>()
  let hasAutoSize = false

  // 按名称对非单选与单选字段分组
  const nonRadioGroups = new Map<string, FieldModel[]>()
  const radioGroups = new Map<string, FieldModel[]>()

  for (const field of fields) {
    if (field.fieldType === 'radio') {
      const groupName = field.radio?.groupName || field.fieldName
      const list = radioGroups.get(groupName) ?? []
      list.push(field)
      radioGroups.set(groupName, list)
    } else {
      const list = nonRadioGroups.get(field.fieldName) ?? []
      list.push(field)
      nonRadioGroups.set(field.fieldName, list)
    }
  }

  // 决定哪些原有 PDFField 可以原地保留，其余（已删除、改名、改类型、跨页、widget 数量变更、radio）先移除再重建
  const existingFields = (() => {
    try {
      return form.getFields()
    } catch {
      return [] as PDFField[]
    }
  })()

  for (const origField of existingFields) {
    const origName = origField.getName()
    const targetGroup = nonRadioGroups.get(origName)

    let canKeepInPlace = false
    if (targetGroup && targetGroup.length > 0 && !radioGroups.has(origName)) {
      const primary = targetGroup[0]
      const origWidgets = (origField as unknown as { acroField?: { getWidgets?: () => unknown[] } }).acroField?.getWidgets?.() ?? []
      const sameType = matchesPdfFieldType(origField, primary.fieldType)
      const sameSource = targetGroup.every(
        (item, idx) =>
          item.sourceFieldName === origName &&
          (item.sourceWidgetIndex ?? idx) === idx &&
          item.fieldType === primary.fieldType,
      )
      const sameCount = getWidgetCount(origField) === targetGroup.length
      const samePages =
        sameCount &&
        targetGroup.every((item, idx) => extractWidgetPageIdx(pdfDocument, origWidgets[idx]) === item.pageIndex)

      canKeepInPlace = sameType && sameSource && sameCount && samePages
    }

    if (!canKeepInPlace) {
      try {
        form.removeField(origField)
      } catch {
        // 某些损坏 PDF 的孤立字段可能移除失败，继续其余字段处理
      }
    }
  }

  // 1) 写回非单选字段（text / checkbox / choice）
  for (const [fieldName, groupItems] of nonRadioGroups.entries()) {
    const primary = groupItems[0]

    if (primary.fieldType === 'text') {
      let textField: PDFTextField
      try {
        textField = form.getTextField(fieldName)
      } catch {
        textField = form.createTextField(fieldName)
        textField.addToPage(getTargetPage(pdfDocument, primary.pageIndex), {
          x: primary.rectPdf.x,
          y: primary.rectPdf.y,
          width: primary.rectPdf.width,
          height: primary.rectPdf.height,
          ...buildWidgetStyle(primary),
        })
      }

      for (let i = 1; i < groupItems.length; i++) {
        const existingCount = getWidgetCount(textField)
        if (i >= existingCount) {
          const item = groupItems[i]
          textField.addToPage(getTargetPage(pdfDocument, item.pageIndex), {
            x: item.rectPdf.x,
            y: item.rectPdf.y,
            width: item.rectPdf.width,
            height: item.rectPdf.height,
            ...buildWidgetStyle(item),
          })
        }
      }

      const font = await getFont(pdfDocument, primary.appearance.fontFamily, fontCache, usedFonts)
      textField.setText(typeof primary.defaultValue === 'string' ? primary.defaultValue : '')
      const fontSize = primary.appearance.fontSize && primary.appearance.fontSize > 0 ? primary.appearance.fontSize : 12
      textField.setFontSize(fontSize)
      if (primary.multiline) {
        textField.enableMultiline()
      } else {
        textField.disableMultiline()
      }

      const fieldDict = getFieldDict(textField)
      if (primary.maxLen && primary.maxLen > 0) {
        textField.setMaxLength(primary.maxLen)
      } else if (fieldDict) {
        fieldDict.delete(PDFName.of('MaxLen'))
      }

      if (fieldDict) {
        setDaTextColor(fieldDict, primary.appearance.textColor ?? '#000000')
      }
      applyAlignment(textField, primary)
      textField.updateAppearances(font)
      if (applyAutoSize(primary, textField, pdfDocument)) {
        hasAutoSize = true
      }
      applyFieldFlags(textField, primary)

      if (fieldDict) {
        const widgetDicts = getWidgetDicts(fieldDict)
        groupItems.forEach((item, idx) => {
          const targetDict = widgetDicts[idx] ?? widgetDicts[0]
          if (targetDict) applyWidgetVisualStyle(targetDict, item)
        })
      }
      continue
    }

    if (primary.fieldType === 'checkbox') {
      let checkbox: PDFCheckBox
      try {
        checkbox = form.getCheckBox(fieldName)
      } catch {
        checkbox = form.createCheckBox(fieldName)
        checkbox.addToPage(getTargetPage(pdfDocument, primary.pageIndex), {
          x: primary.rectPdf.x,
          y: primary.rectPdf.y,
          width: primary.rectPdf.width,
          height: primary.rectPdf.height,
          ...buildWidgetStyle(primary),
        })
      }

      for (let i = 1; i < groupItems.length; i++) {
        if (i >= getWidgetCount(checkbox)) {
          const item = groupItems[i]
          checkbox.addToPage(getTargetPage(pdfDocument, item.pageIndex), {
            x: item.rectPdf.x,
            y: item.rectPdf.y,
            width: item.rectPdf.width,
            height: item.rectPdf.height,
            ...buildWidgetStyle(item),
          })
        }
      }

      if (primary.defaultValue) {
        checkbox.check()
      } else {
        checkbox.uncheck()
      }
      applyFieldFlags(checkbox, primary)

      const fieldDict = getFieldDict(checkbox)
      if (fieldDict) {
        const widgetDicts = getWidgetDicts(fieldDict)
        groupItems.forEach((item, idx) => {
          const targetDict = widgetDicts[idx] ?? widgetDicts[0]
          if (targetDict) applyWidgetVisualStyle(targetDict, item)
        })
      }
      continue
    }

    if (primary.fieldType === 'choice') {
      let choice: PDFDropdown | PDFOptionList
      const existingMaybe = (() => {
        try {
          return form.getFieldMaybe(fieldName)
        } catch {
          return undefined
        }
      })()

      if (existingMaybe instanceof PDFOptionList || existingMaybe instanceof PDFDropdown) {
        choice = existingMaybe
      } else {
        const created = form.createDropdown(fieldName)
        created.addToPage(getTargetPage(pdfDocument, primary.pageIndex), {
          x: primary.rectPdf.x,
          y: primary.rectPdf.y,
          width: primary.rectPdf.width,
          height: primary.rectPdf.height,
          ...buildWidgetStyle(primary),
        })
        choice = created
      }

      for (let i = 1; i < groupItems.length; i++) {
        if (i >= getWidgetCount(choice)) {
          const item = groupItems[i]
          choice.addToPage(getTargetPage(pdfDocument, item.pageIndex), {
            x: item.rectPdf.x,
            y: item.rectPdf.y,
            width: item.rectPdf.width,
            height: item.rectPdf.height,
            ...buildWidgetStyle(item),
          })
        }
      }

      if (primary.appearance.fontSize && primary.appearance.fontSize > 0) {
        try {
          choice.setFontSize(primary.appearance.fontSize)
        } catch {
          // 忽略部分字段不支持修改字号
        }
      }

      const options = primary.options ?? []
      if (options.length > 0) {
        choice.setOptions(options)
      }
      if (typeof primary.defaultValue === 'string' && primary.defaultValue.length > 0) {
        try {
          choice.select(primary.defaultValue)
        } catch {
          // 忽略不在选项中的值
        }
      } else {
        try {
          choice.clear()
        } catch {
          /* 静默 */
        }
      }

      const font = await getFont(pdfDocument, primary.appearance.fontFamily, fontCache, usedFonts)
      const fieldDict = getFieldDict(choice)
      if (fieldDict) {
        setDaTextColor(fieldDict, primary.appearance.textColor ?? '#000000')
      }
      ;(choice as unknown as { updateAppearances?: (f: PDFFont) => void }).updateAppearances?.(font)
      applyFieldFlags(choice, primary)

      if (fieldDict) {
        const widgetDicts = getWidgetDicts(fieldDict)
        groupItems.forEach((item, idx) => {
          const targetDict = widgetDicts[idx] ?? widgetDicts[0]
          if (targetDict) applyWidgetVisualStyle(targetDict, item)
        })
      }
    }
  }

  // 2) 写回单选按钮组（按组聚合各 option widget，各自保留独立坐标/页码/样式）
  for (const [groupName, groupItems] of radioGroups.entries()) {
    if (groupItems.length === 0) continue

    // 若恰好与非单选字段同名，先清理以免 createRadioGroup 冲突
    const conflict = form.getFieldMaybe(groupName)
    if (conflict) {
      try {
        form.removeField(conflict)
      } catch {
        /* 静默 */
      }
    }

    const radioGroup = form.createRadioGroup(groupName)
    const optionValues: string[] = []

    for (let idx = 0; idx < groupItems.length; idx++) {
      const item = groupItems[idx]
      const rawOption = item.radio?.optionValue?.trim() || `option-${idx + 1}`
      // 防止同一组内出现重复 optionValue 导致选择冲突
      const optionValue = optionValues.includes(rawOption) ? `${rawOption}-${idx + 1}` : rawOption
      optionValues.push(optionValue)

      radioGroup.addOptionToPage(optionValue, getTargetPage(pdfDocument, item.pageIndex), {
        x: item.rectPdf.x,
        y: item.rectPdf.y,
        width: item.rectPdf.width,
        height: item.rectPdf.height,
        ...buildWidgetStyle(item),
      })
    }

    applyFieldFlags(radioGroup, groupItems[0])

    const selectedCandidate = groupItems.find(
      (item, idx) => typeof item.defaultValue === 'string' && item.defaultValue === optionValues[idx],
    )
    const fallbackSelected = groupItems.find(
      (item) => typeof item.defaultValue === 'string' && item.defaultValue.trim().length > 0,
    )
    const selectedValue =
      (selectedCandidate ? optionValues[groupItems.indexOf(selectedCandidate)] : undefined) ??
      (typeof fallbackSelected?.defaultValue === 'string' && optionValues.includes(fallbackSelected.defaultValue)
        ? fallbackSelected.defaultValue
        : undefined)

    if (selectedValue) {
      try {
        radioGroup.select(selectedValue)
      } catch {
        radioGroup.clear()
      }
    } else {
      radioGroup.clear()
    }

    const fieldDict = getFieldDict(radioGroup)
    if (fieldDict) {
      const widgetDicts = getWidgetDicts(fieldDict)
      groupItems.forEach((item, idx) => {
        const targetDict = widgetDicts[idx]
        if (targetDict) applyWidgetVisualStyle(targetDict, item)
      })
    }
  }

  ensureAcroFormDR(form, usedFonts, hasAutoSize)

  const saved = await pdfDocument.save()
  return new Uint8Array(saved)
}
