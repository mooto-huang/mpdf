import { describe, expect, it } from 'vitest'
import { validateFieldDraft } from '../../src/utils/validation'
import type { FieldDraft } from '../../src/models/field'

const baseDraft: FieldDraft = {
  fieldType: 'text',
  fieldName: 'name',
  defaultValue: '',
  readOnly: false,
  required: false,
  visibility: 'visible',
  fontSize: 12,
  borderColor: '#409eff',
  backgroundColor: '#ffffff',
  align: 'left',
  multiline: false,
  maxLen: 100,
  optionsText: '',
  radioGroupName: '',
  radioOptionValue: '',
}

describe('validateFieldDraft', () => {
  it('should fail when name is empty', () => {
    const message = validateFieldDraft({ ...baseDraft, fieldName: '  ' })
    expect(message).toBe('字段名称不能为空')
  })

  it('should fail for invalid text maxLen', () => {
    const message = validateFieldDraft({ ...baseDraft, fieldType: 'text', maxLen: 0 })
    expect(message).toBe('文本框最大字符数必须大于 0')
  })

  it('should fail for radio with empty group', () => {
    const message = validateFieldDraft({
      ...baseDraft,
      fieldType: 'radio',
      radioGroupName: '',
      radioOptionValue: 'a',
    })
    expect(message).toBe('单选按钮必须填写组名')
  })

  it('should pass for valid radio draft', () => {
    const message = validateFieldDraft({
      ...baseDraft,
      fieldType: 'radio',
      radioGroupName: 'group-1',
      radioOptionValue: 'option-a',
    })
    expect(message).toBeNull()
  })
})
