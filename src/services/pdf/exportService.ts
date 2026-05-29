import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib'
import type { FieldModel } from '../../models/field'
import { cloneBytes } from '../../utils/binary'

const AUTO_SIZE_FLAG_BIT13 = 1 << 12

const safeExportName = (field: FieldModel) => `${field.fieldName}-${field.id.slice(0, 6)}`
const SOURCE_HAN_SANS_URLS = [
  '/fonts/SourceHanSansSC-Regular.ttf',
  '/fonts/SourceHanSansSC-Regular.otf',
] as const
let sourceHanSansCache: Uint8Array | null = null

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

const loadSourceHanSansBytes = async (): Promise<Uint8Array> => {
  if (sourceHanSansCache) {
    return cloneBytes(sourceHanSansCache)
  }

  for (const url of SOURCE_HAN_SANS_URLS) {
    const response = await fetch(url)
    if (!response.ok) {
      continue
    }

    const bytes = new Uint8Array(await response.arrayBuffer())
    if (!isSupportedFontBytes(bytes)) {
      continue
    }

    sourceHanSansCache = bytes
    return cloneBytes(bytes)
  }

  throw new Error(
    '未加载到有效的思源黑体字体文件。' +
      `请将 OTF 或 TTF 文件放到以下任一路径：${SOURCE_HAN_SANS_URLS.join(', ')}`,
  )
}

const prepareChineseFont = async (pdfDocument: PDFDocument): Promise<PDFFont> => {
  pdfDocument.registerFontkit(fontkit)
  const fontBytes = await loadSourceHanSansBytes()
  return pdfDocument.embedFont(fontBytes, { subset: !isOtfCffBytes(fontBytes) })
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
    const created = form.createTextField(safeExportName(field))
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
    const created = form.createCheckBox(safeExportName(field))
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
    const created = form.createDropdown(safeExportName(field))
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

const applyAutoSize = (field: FieldModel, target: unknown) => {
  const acroField = (target as {
    acroField?: {
      setFlagTo?: (flag: number, enable: boolean) => void
      setFontSize?: (fontSize: number) => void
    }
  }).acroField

  if (!acroField) {
    return
  }

  const autoSize = Boolean(field.appearance.autoSize)
  try {
    acroField.setFlagTo?.(AUTO_SIZE_FLAG_BIT13, autoSize)
  } catch {
    // 忽略不支持的字段标志写入。
  }

  if (!autoSize) {
    return
  }

  try {
    acroField.setFontSize?.(0)
  } catch {
    // 某些字段不允许设置 0 字号，忽略即可。
  }
}

export const exportPdf = async (bytes: Uint8Array, fields: FieldModel[]): Promise<Uint8Array> => {
  const pdfDocument = await PDFDocument.load(cloneBytes(bytes))
  const form = pdfDocument.getForm()
  const chineseFont = await prepareChineseFont(pdfDocument)
  const hasAutoSizeField = fields.some(
    (field) =>
      Boolean(field.appearance.autoSize) && (field.fieldType === 'text' || field.fieldType === 'choice'),
  )

  for (const field of fields) {
    if (field.fieldType === 'text') {
      const textField = ensureTextField(form, field, pdfDocument)
      applyAutoSize(field, textField)
      textField.setText(typeof field.defaultValue === 'string' ? field.defaultValue : '')
      if (!field.appearance.autoSize && field.appearance.fontSize && field.appearance.fontSize > 0) {
        textField.setFontSize(field.appearance.fontSize)
      }
      if (field.multiline) {
        textField.enableMultiline()
      } else {
        textField.disableMultiline()
      }
      if (field.maxLen && field.maxLen > 0) {
        textField.setMaxLength(field.maxLen)
      }
      if (!field.appearance.autoSize) {
        textField.updateAppearances(chineseFont)
      }
      continue
    }

    if (field.fieldType === 'checkbox') {
      const checkbox = ensureCheckBox(form, field, pdfDocument)
      if (field.defaultValue) {
        checkbox.check()
      } else {
        checkbox.uncheck()
      }
      continue
    }

    if (field.fieldType === 'choice') {
      const choice = ensureChoice(form, field, pdfDocument)
      applyAutoSize(field, choice)
      if (!field.appearance.autoSize && field.appearance.fontSize && field.appearance.fontSize > 0) {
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

      if (!field.appearance.autoSize) {
        ;(choice as unknown as { updateAppearances?: (font: PDFFont) => void }).updateAppearances?.(
          chineseFont,
        )
      }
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
    }
  }

  if (!hasAutoSizeField) {
    form.updateFieldAppearances(chineseFont)
  }

  const saved = await pdfDocument.save()
  return new Uint8Array(saved)
}
