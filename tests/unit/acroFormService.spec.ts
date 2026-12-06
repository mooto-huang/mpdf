import { PDFDocument, PDFName, PDFString } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { extractPdfFields, mapPdfFontNameToFontFamily } from '../../src/services/pdf/pdfFormService'
import { exportPdf } from '../../src/services/pdf/exportService'

const createFixturePdf = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create()
  const page1 = doc.addPage([600, 800])
  const page2 = doc.addPage([600, 800])
  const form = doc.getForm()

  const textField = form.createTextField('username')
  textField.setText('Alice')
  textField.addToPage(page1, { x: 40, y: 700, width: 180, height: 30, borderWidth: 0 })
  // 模拟常见 PDF 默认灰度 + autoSize /DA
  textField.acroField.dict.set(PDFName.of('DA'), PDFString.of('0 g /Helv 0 Tf'))
  textField.setMaxLength(50)

  const checkbox = form.createCheckBox('agree')
  checkbox.check()
  checkbox.addToPage(page1, { x: 40, y: 640, width: 20, height: 20, borderWidth: 0 })

  const radio = form.createRadioGroup('gender')
  radio.addOptionToPage('male', page1, { x: 50, y: 580, width: 20, height: 20, borderWidth: 0 })
  radio.addOptionToPage('female', page2, { x: 120, y: 500, width: 20, height: 20, borderWidth: 0 })
  radio.select('male')

  const list = form.createOptionList('cities')
  list.setOptions(['Beijing', 'Shanghai', 'Shenzhen'])
  list.select('Shanghai')
  list.addToPage(page1, { x: 40, y: 400, width: 140, height: 60, borderWidth: 0 })

  form.updateFieldAppearances()
  textField.acroField.dict.set(PDFName.of('DA'), PDFString.of('0 g /Helv 0 Tf'))
  for (const w of textField.acroField.getWidgets()) {
    w.dict.delete(PDFName.of('MK'))
  }

  return new Uint8Array(await doc.save())
}

describe('AcroForm parse and export lifecycle', () => {
  it('maps PDF internal font names to FontFamily cleanly', () => {
    expect(mapPdfFontNameToFontFamily('/Helv')).toBe('Helvetica')
    expect(mapPdfFontNameToFontFamily('ABCDEF+TimesNewRoman')).toBe('TimesRoman')
    expect(mapPdfFontNameToFontFamily('/Cour')).toBe('Courier')
    expect(mapPdfFontNameToFontFamily('/SourceHanSansSC-Regular')).toBe('source-han-sans')
    expect(mapPdfFontNameToFontFamily('/SourceHanSerifCN-Regular')).toBe('source-han-serif')
    expect(mapPdfFontNameToFontFamily('/UnknownCustomFont')).toBeUndefined()
  })

  it('extracts all radio widgets across pages, option lists, autoSize, and borderless defaults', async () => {
    const bytes = await createFixturePdf()
    const fields = await extractPdfFields(bytes)

    const radioItems = fields.filter((f) => f.fieldType === 'radio')
    expect(radioItems).toHaveLength(2)
    expect(radioItems[0].radio).toEqual({ groupName: 'gender', optionValue: 'male' })
    expect(radioItems[0].pageIndex).toBe(0)
    expect(radioItems[0].rectPdf.x).toBeCloseTo(50, 1)
    expect(radioItems[1].radio).toEqual({ groupName: 'gender', optionValue: 'female' })
    expect(radioItems[1].pageIndex).toBe(1)
    expect(radioItems[1].rectPdf.x).toBeCloseTo(120, 1)

    const optionList = fields.find((f) => f.fieldName === 'cities')
    expect(optionList?.fieldType).toBe('choice')
    expect(optionList?.options).toEqual(['Beijing', 'Shanghai', 'Shenzhen'])
    expect(optionList?.defaultValue).toBe('Shanghai')

    const text = fields.find((f) => f.fieldName === 'username')
    expect(text?.appearance.fontFamily).toBe('Helvetica')
    expect(text?.appearance.autoSize).toBe(true)
    expect(text?.appearance.textColor).toBe('#000000')
    expect(text?.appearance.borderColor).toBeUndefined()
    expect(text?.appearance.backgroundColor).toBeUndefined()
  })

  it('synchronizes deletions, renames, duplicates, radio coordinates, colors, and DR on export', async () => {
    const bytes = await createFixturePdf()
    const fields = await extractPdfFields(bytes)

    // 1. 删除 checkbox('agree')
    const edited = fields.filter((f) => f.fieldName !== 'agree')

    // 2. 重命名 username -> full_name，更新样式并清除 maxLen
    const textField = edited.find((f) => f.fieldName === 'username')!
    textField.fieldName = 'full_name'
    textField.defaultValue = 'Bob'
    textField.maxLen = undefined
    textField.appearance.autoSize = false
    textField.appearance.textColor = '#123456'
    textField.appearance.borderColor = '#ff0000'
    textField.appearance.backgroundColor = '#f0f9ff'

    // 3. 复制一个同名字段到不同位置
    edited.push({
      ...textField,
      id: 'dup-full-name',
      sourceFieldName: undefined,
      sourceWidgetIndex: undefined,
      rectPdf: { x: 300, y: 700, width: 150, height: 30 },
      appearance: { ...textField.appearance },
      flags: { ...textField.flags },
    })

    // 4. 移动第二个单选按钮并切换默认选中项为 female
    const radioFemale = edited.find((f) => f.radio?.optionValue === 'female')!
    radioFemale.rectPdf = { x: 220, y: 420, width: 24, height: 24 }
    for (const item of edited.filter((f) => f.fieldType === 'radio')) {
      item.defaultValue = 'female'
    }

    const exportedBytes = await exportPdf(bytes, edited)
    const reExtracted = await extractPdfFields(exportedBytes)

    // 原 agree 已删除、原 username 已删除
    expect(reExtracted.some((f) => f.fieldName === 'agree')).toBe(false)
    expect(reExtracted.some((f) => f.fieldName === 'username')).toBe(false)

    // 同名 full_name 两个 widget 各自保留独立坐标与新样式
    const fullNameWidgets = reExtracted.filter((f) => f.fieldName === 'full_name')
    expect(fullNameWidgets).toHaveLength(2)
    expect(fullNameWidgets[0].rectPdf.x).toBeCloseTo(40, 1)
    expect(fullNameWidgets[1].rectPdf.x).toBeCloseTo(300, 1)
    expect(fullNameWidgets[0].maxLen).toBeUndefined()
    expect(fullNameWidgets[0].appearance.textColor).toBe('#123456')
    expect(fullNameWidgets[0].appearance.borderColor).toBe('#ff0000')
    expect(fullNameWidgets[0].appearance.backgroundColor).toBe('#f0f9ff')

    // Radio 两个选项各自保留独立坐标与跨页信息，且选中 female
    const radios = reExtracted.filter((f) => f.fieldType === 'radio')
    expect(radios).toHaveLength(2)
    const male = radios.find((r) => r.radio?.optionValue === 'male')!
    const female = radios.find((r) => r.radio?.optionValue === 'female')!
    expect(male.pageIndex).toBe(0)
    expect(male.rectPdf.x).toBeCloseTo(50, 1)
    expect(female.pageIndex).toBe(1)
    expect(female.rectPdf.x).toBeCloseTo(220, 1)
    expect(female.defaultValue).toBe('female')

    // 验证 /AcroForm /DR /Font 已写入实际字体引用
    const exportedDoc = await PDFDocument.load(exportedBytes)
    const dr = exportedDoc.getForm().acroForm.dict.lookup(PDFName.of('DR'))
    expect(dr).toBeDefined()
  })
})
