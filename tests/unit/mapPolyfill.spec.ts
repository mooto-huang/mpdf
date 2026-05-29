import { describe, expect, it } from 'vitest'
import '../../src/polyfills/promiseWithResolvers'

describe('Map polyfills', () => {
  it('should provide Map.getOrInsertComputed for pdf.js compatibility', () => {
    const map = new Map<string, number>()
    expect(typeof map.getOrInsertComputed).toBe('function')

    if (!map.getOrInsertComputed) {
      throw new Error('Map.getOrInsertComputed is not available')
    }

    const first = map.getOrInsertComputed('a', () => 1)
    const second = map.getOrInsertComputed('a', () => 2)

    expect(first).toBe(1)
    expect(second).toBe(1)
    expect(map.get('a')).toBe(1)
  })
})
