import { describe, expect, it } from 'vitest'
import '../../src/polyfills/promiseWithResolvers'

describe('TypedArray polyfills', () => {
  it('should provide Uint8Array.toHex for pdf.js compatibility', () => {
    const bytes = new Uint8Array([0, 15, 255])
    expect(typeof bytes.toHex).toBe('function')

    if (!bytes.toHex) {
      throw new Error('Uint8Array.toHex is not available')
    }

    expect(bytes.toHex()).toBe('000fff')
  })
})
