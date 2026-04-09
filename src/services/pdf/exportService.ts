import { PDFDocument } from 'pdf-lib'
import type { FieldModel } from '../../models/field'

const safeExportName = (field: FieldModel) => `${field.fieldName}-${field.id.slice(0, 6)}`

const getTargetPage = (pdfDocument: PDFDocument, pageIndex: number) => {
  const pages = pdfDocument.getPages()
  return pages[pageIndex] ?? pages[0]
}

const ensureTextField = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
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
      borderWidth: 1,
    })
    return created
  }
}

const ensureCheckBox = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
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
      borderWidth: 1,
    })
    return created
  }
}

const ensureChoice = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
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
      borderWidth: 1,
    })
    return created
  }
}

const ensureRadioGroup = (
  form: ReturnType<PDFDocument['getForm']>,
  field: FieldModel,
  pdfDocument: PDFDocument,
) => {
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
      borderWidth: 1,
    })
    return created
  }
}

export const exportPdf = async (bytes: Uint8Array, fields: FieldModel[]): Promise<Uint8Array> => {
  const pdfDocument = await PDFDocument.load(bytes)
  const form = pdfDocument.getForm()

  for (const field of fields) {
    if (field.fieldType === 'text') {
      const textField = ensureTextField(form, field, pdfDocument)
      textField.setText(typeof field.defaultValue === 'string' ? field.defaultValue : '')
      if (field.multiline) {
        textField.enableMultiline()
      } else {
        textField.disableMultiline()
      }
      if (field.maxLen && field.maxLen > 0) {
        textField.setMaxLength(field.maxLen)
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
          borderWidth: 1,
        })
        radio.select(optionValue)
      }
    }
  }

  const saved = await pdfDocument.save()
  return new Uint8Array(saved)
}
