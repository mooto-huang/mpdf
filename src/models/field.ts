export type FieldType = 'text' | 'checkbox' | 'radio' | 'choice'

export type Visibility = 'visible' | 'hidden'

export type TextAlign = 'left' | 'center' | 'right'

export interface RectPdf {
  x: number
  y: number
  width: number
  height: number
}

export interface FieldAppearance {
  fontSize?: number
  autoSize?: boolean
  textColor?: string
  borderColor?: string
  backgroundColor?: string
  borderWidth?: number
  align?: TextAlign
}

export interface FieldFlags {
  readOnly: boolean
  required: boolean
  visibility: Visibility
}

export interface RadioConfig {
  groupName: string
  optionValue: string
}

export interface FieldModel {
  id: string
  fieldType: FieldType
  fieldName: string
  pageIndex: number
  rectPdf: RectPdf
  flags: FieldFlags
  appearance: FieldAppearance
  defaultValue?: string | boolean
  multiline?: boolean
  maxLen?: number
  options?: string[]
  radio?: RadioConfig
}

export interface FieldDraft {
  fieldType: FieldType
  fieldName: string
  defaultValue?: string | boolean
  readOnly: boolean
  required: boolean
  visibility: Visibility
  fontSize?: number
  autoSize: boolean
  borderColor?: string
  backgroundColor?: string
  align?: TextAlign
  multiline?: boolean
  maxLen?: number
  optionsText?: string
  radioGroupName?: string
  radioOptionValue?: string
}
