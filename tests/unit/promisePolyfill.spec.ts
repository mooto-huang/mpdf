import { describe, expect, it } from 'vitest'
import '../../src/polyfills/promiseWithResolvers'

describe('Promise polyfills', () => {
  it('should provide resolver pair when native API is missing', async () => {
    expect(typeof Promise.withResolvers).toBe('function')

    if (!Promise.withResolvers) {
      throw new Error('Promise.withResolvers is not available')
    }

    const { promise, resolve } = Promise.withResolvers<number>()
    resolve(42)

    await expect(promise).resolves.toBe(42)
  })

  it('should provide Promise.try and resolve returned value', async () => {
    expect(typeof Promise.try).toBe('function')

    if (!Promise.try) {
      throw new Error('Promise.try is not available')
    }

    await expect(Promise.try(() => 7)).resolves.toBe(7)
  })

  it('should make Promise.try reject when callback throws', async () => {
    if (!Promise.try) {
      throw new Error('Promise.try is not available')
    }

    await expect(
      Promise.try(() => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
  })
})
