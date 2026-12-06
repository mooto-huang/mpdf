export type FieldType = 'text' | 'checkbox' | 'radio' | 'choice'

export type Visibility = 'visible' | 'hidden'

export type TextAlign = 'left' | 'center' | 'right'

export interface RectPdf {
  x: number
  y: number
  width: number
  height: number
}

// PDF 标准字体（不需要嵌入）
export type StandardFont = 'Helvetica' | 'TimesRoman' | 'Courier'

// 内置字体（需要嵌入到 PDF）
export type BuiltinFont = 'source-han-sans' | 'source-han-serif'

// 系统字体（通过 queryLocalFonts 获取，需要嵌入）
// 存储格式为 `system:${postscriptName}`
export type SystemFont = `system:${string}`

export type FontFamily = StandardFont | BuiltinFont | SystemFont

export interface FieldAppearance {
  fontSize?: number
  autoSize?: boolean
  textColor?: string
  borderColor?: string
  backgroundColor?: string
  borderWidth?: number
  align?: TextAlign
  fontFamily?: FontFamily // 默认为 Helvetica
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
  /** 来源 PDF 中的原始字段名（用于导出时处理重命名/删除同步） */
  sourceFieldName?: string
  /** 来源 PDF 中的 widget 索引（用于区分同字段的多 widget） */
  sourceWidgetIndex?: number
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
  textColor?: string
  borderColor?: string
  backgroundColor?: string
  align?: TextAlign
  fontFamily?: FontFamily
  multiline?: boolean
  maxLen?: number
  optionsText?: string
  radioGroupName?: string
  radioOptionValue?: string
}
