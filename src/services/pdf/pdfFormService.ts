import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  type PDFField,
} from 'pdf-lib'
import type { FieldModel, FieldType, RectPdf } from '../../models/field'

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

type PdfWidget = {
  getRectangle?: () => RectPdf
  P?: () => { ref?: unknown }
  dict?: { get?: (name: string) => { objectNumber?: number; generationNumber?: number } | undefined }
}

const getWidgets = (field: PDFField): PdfWidget[] => {
  const widgets = (field as unknown as { acroField?: { getWidgets?: () => unknown[] } }).acroField?.getWidgets?.()
  return Array.isArray(widgets) ? (widgets as PdfWidget[]) : []
}

const rectOfWidget = (widget?: PdfWidget): RectPdf => {
  const rectangle = widget?.getRectangle?.()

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
    return field.getText() ?? ''
  }
  if (fieldType === 'checkbox' && field instanceof PDFCheckBox) {
    return field.isChecked()
  }
  if (fieldType === 'choice' && field instanceof PDFDropdown) {
    return field.getSelected()[0] ?? ''
  }
  if (fieldType === 'choice' && field instanceof PDFOptionList) {
    return field.getSelected()[0] ?? ''
  }
  return undefined
}

export const extractPdfFields = async (pdfBytes: Uint8Array): Promise<FieldModel[]> => {
  const document = await PDFDocument.load(pdfBytes)
  const form = document.getForm()

  return form.getFields().map((field, index) => {
    const fieldType = getFieldType(field)
    const widgets = getWidgets(field)
    const firstWidget = widgets[0]
    const rectPdf = rectOfWidget(firstWidget)
    const pageIndex = extractWidgetPageIndex(document, firstWidget)
    const defaultValue = inferDefaultValue(field, fieldType)

    const options =
      fieldType === 'choice' && field instanceof PDFDropdown
        ? field.getOptions()
        : fieldType === 'choice' && field instanceof PDFOptionList
          ? field.getOptions()
          : undefined

    return {
      id: `${field.getName()}-${index}`,
      fieldType,
      fieldName: field.getName(),
      pageIndex,
      rectPdf,
      flags: {
        readOnly: false,
        required: false,
        visibility: 'visible',
      },
      appearance: {
        fontSize: 12,
        borderColor: '#409eff',
        backgroundColor: '#ffffff',
        align: 'left',
      },
      defaultValue,
      multiline: fieldType === 'text' && field instanceof PDFTextField ? field.isMultiline() : false,
      maxLen: fieldType === 'text' && field instanceof PDFTextField ? field.getMaxLength() ?? 128 : undefined,
      options,
      radio:
        fieldType === 'radio'
          ? {
              groupName: field.getName(),
              optionValue: 'option-1',
            }
          : undefined,
    } satisfies FieldModel
  })
}
