import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useThemeStore } from '../../src/stores/theme.store'

describe('theme store', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    setActivePinia(createPinia())
  })

  it('defaults to modern theme and sets data-theme attribute', () => {
    const store = useThemeStore()
    expect(store.theme).toBe('modern')
    expect(store.isPixel).toBe(false)
    expect(document.documentElement.getAttribute('data-theme')).toBe('modern')
  })

  it('toggles between modern and pixel themes and persists to localStorage', () => {
    const store = useThemeStore()
    store.toggleTheme()
    expect(store.theme).toBe('pixel')
    expect(store.isPixel).toBe(true)
    expect(document.documentElement.getAttribute('data-theme')).toBe('pixel')
    expect(window.localStorage.getItem('mpdf-ui-theme')).toBe('pixel')

    store.toggleTheme()
    expect(store.theme).toBe('modern')
    expect(store.isPixel).toBe(false)
    expect(document.documentElement.getAttribute('data-theme')).toBe('modern')
    expect(window.localStorage.getItem('mpdf-ui-theme')).toBe('modern')
  })

  it('restores saved pixel theme from localStorage', () => {
    window.localStorage.setItem('mpdf-ui-theme', 'pixel')
    const store = useThemeStore()
    expect(store.theme).toBe('pixel')
    expect(store.isPixel).toBe(true)
    expect(document.documentElement.getAttribute('data-theme')).toBe('pixel')
  })
})
