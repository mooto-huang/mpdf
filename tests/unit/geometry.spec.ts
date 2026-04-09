import { describe, expect, it } from 'vitest'
import { clampRect, resizeRectByHandle } from '../../src/utils/geometry'

describe('geometry helpers', () => {
  it('clampRect should keep rect inside boundary', () => {
    const rect = clampRect({ x: -10, y: -20, width: 80, height: 60 }, 100, 100)
    expect(rect).toEqual({ x: 0, y: 0, width: 80, height: 60 })
  })

  it('resizeRectByHandle should resize from south-east', () => {
    const rect = resizeRectByHandle({ x: 10, y: 10, width: 30, height: 20 }, 'se', 15, 10, 200, 200)
    expect(rect.width).toBe(45)
    expect(rect.height).toBe(30)
  })

  it('resizeRectByHandle should respect min size', () => {
    const rect = resizeRectByHandle({ x: 10, y: 10, width: 20, height: 20 }, 'nw', 40, 40, 200, 200)
    expect(rect.width).toBe(16)
    expect(rect.height).toBe(16)
  })
})
