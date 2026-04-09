import type { FieldDraft } from '../models/field'

export const validateFieldDraft = (draft: FieldDraft): string | null => {
  if (!draft.fieldName.trim()) {
    return '字段名称不能为空'
  }

  if (draft.visibility !== 'visible' && draft.visibility !== 'hidden') {
    return '可见性仅支持 visible / hidden'
  }

  if (draft.fieldType === 'text') {
    if (typeof draft.maxLen !== 'number' || Number.isNaN(draft.maxLen) || draft.maxLen < 1) {
      return '文本框最大字符数必须大于 0'
    }
  }

  if (draft.fieldType === 'radio') {
    if (!draft.radioGroupName?.trim()) {
      return '单选按钮必须填写组名'
    }
    if (!draft.radioOptionValue?.trim()) {
      return '单选按钮必须填写选项值'
    }
  }

  return null
}
