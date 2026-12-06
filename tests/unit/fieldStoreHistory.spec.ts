import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useFieldStore } from '../../src/stores/field.store'
import type { FieldModel } from '../../src/models/field'

const makeField = (overrides: Partial<FieldModel> = {}): FieldModel => ({
  id: 'f1',
  fieldType: 'text',
  fieldName: 'name',
  pageIndex: 0,
  rectPdf: { x: 10, y: 20, width: 100, height: 30 },
  flags: { readOnly: false, required: false, visibility: 'visible' },
  appearance: { fontSize: 12, autoSize: false, align: 'left' },
  defaultValue: '',
  ...overrides,
})

describe('fieldStore undo/redo and radio sync', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('batches live drag updates into a single undo snapshot', () => {
    const store = useFieldStore()
    store.setFields([makeField()])

    const before = store.cloneSnapshot()
    store.updateRect('f1', { x: 15, y: 25, width: 100, height: 30 }, false)
    store.updateRect('f1', { x: 25, y: 35, width: 100, height: 30 }, false)
    store.updateRect('f1', { x: 60, y: 80, width: 100, height: 30 }, false)
    expect(store.canUndo).toBe(false)

    store.pushSnapshot(before)
    expect(store.canUndo).toBe(true)
    expect(store.fields[0].rectPdf.x).toBe(60)

    store.undo()
    expect(store.fields[0].rectPdf.x).toBe(10)
    expect(store.fields[0].rectPdf.y).toBe(20)

    store.redo()
    expect(store.fields[0].rectPdf.x).toBe(60)
    expect(store.fields[0].rectPdf.y).toBe(80)
  })

  it('syncs selected option across all widgets in the same radio group', () => {
    const store = useFieldStore()
    store.setFields([
      makeField({
        id: 'r1',
        fieldType: 'radio',
        fieldName: 'role',
        defaultValue: 'admin',
        radio: { groupName: 'role', optionValue: 'admin' },
      }),
      makeField({
        id: 'r2',
        fieldType: 'radio',
        fieldName: 'role',
        defaultValue: 'admin',
        radio: { groupName: 'role', optionValue: 'guest' },
      }),
    ])

    store.selectRadioOption('role', 'guest')
    expect(store.fields[0].defaultValue).toBe('guest')
    expect(store.fields[1].defaultValue).toBe('guest')
  })
})
