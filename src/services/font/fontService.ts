/**
 * 系统字体查询服务
 * 使用 window.queryLocalFonts() API（仅 Chromium 103+ 支持）
 */

export interface LocalFontInfo {
  family: string
  fullName: string
  postscriptName: string  // 唯一标识符，用于加载字体数据
  style: string
}

// 缓存
let cachedFonts: LocalFontInfo[] | null = null
const fontDataCache = new Map<string, ArrayBuffer>()

/**
 * 检查浏览器是否支持 Local Font Access API
 */
export const isLocalFontsSupported = (): boolean => {
  return typeof window !== 'undefined' && 'queryLocalFonts' in window
}

/**
 * 查询系统字体列表（首次调用会触发用户授权弹窗）
 * 结果会被缓存，后续调用不会重复请求授权
 */
export const querySystemFonts = async (): Promise<LocalFontInfo[]> => {
  if (cachedFonts) return cachedFonts

  if (!isLocalFontsSupported()) {
    return []
  }

  try {
    // @ts-ignore - queryLocalFonts 类型定义可能不存在
    const fonts: FontData[] = await window.queryLocalFonts()
    cachedFonts = fonts.map((font: any) => ({
      family: font.family,
      fullName: font.fullName,
      postscriptName: font.postscriptName,
      style: font.style,
    }))
    return cachedFonts
  } catch (error) {
    // 用户拒绝授权或其他错误
    console.warn('[FontService] Failed to query local fonts:', error)
    return []
  }
}

/**
 * 加载指定系统字体的二进制数据
 * @param postscriptName 字体的 PostScript 名称
 */
export const loadSystemFontData = async (postscriptName: string): Promise<ArrayBuffer> => {
  const cached = fontDataCache.get(postscriptName)
  if (cached) return cached

  if (!isLocalFontsSupported()) {
    throw new Error('Local Font Access API not supported')
  }

  // @ts-ignore
  const fonts: FontData[] = await window.queryLocalFonts({ postscriptNames: [postscriptName] })
  if (fonts.length === 0) {
    throw new Error(`Font not found: ${postscriptName}`)
  }

  const blob = await (fonts[0] as any).blob()
  const buffer = await blob.arrayBuffer()
  fontDataCache.set(postscriptName, buffer)
  return buffer
}

/**
 * 清除缓存（用于刷新字体列表）
 */
export const clearFontCache = () => {
  cachedFonts = null
  fontDataCache.clear()
}
