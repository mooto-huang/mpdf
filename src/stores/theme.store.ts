import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type AppTheme = 'modern' | 'pixel'

const THEME_STORAGE_KEY = 'mpdf-ui-theme'

const readInitialTheme = (): AppTheme => {
  if (typeof window === 'undefined') {
    return 'modern'
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    return saved === 'pixel' ? 'pixel' : 'modern'
  } catch {
    return 'modern'
  }
}

const applyThemeAttribute = (theme: AppTheme) => {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme)
  }
}

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<AppTheme>(readInitialTheme())
  applyThemeAttribute(theme.value)

  const isPixel = computed(() => theme.value === 'pixel')

  const setTheme = (nextTheme: AppTheme) => {
    theme.value = nextTheme
    applyThemeAttribute(nextTheme)
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
      } catch {
        // 忽略隐私模式或存储受限异常
      }
    }
  }

  const toggleTheme = () => {
    setTheme(theme.value === 'modern' ? 'pixel' : 'modern')
  }

  return {
    theme,
    isPixel,
    setTheme,
    toggleTheme,
  }
})
