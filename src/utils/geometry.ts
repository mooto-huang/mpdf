export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const clampRect = (
  rect: Rect,
  maxWidth: number,
  maxHeight: number,
  minWidth = 16,
  minHeight = 16,
): Rect => {
  const width = Math.min(Math.max(rect.width, minWidth), maxWidth)
  const height = Math.min(Math.max(rect.height, minHeight), maxHeight)
  const x = Math.min(Math.max(rect.x, 0), Math.max(0, maxWidth - width))
  const y = Math.min(Math.max(rect.y, 0), Math.max(0, maxHeight - height))

  return { x, y, width, height }
}

export const resizeRectByHandle = (
  sourceRect: Rect,
  handle: ResizeHandle,
  deltaX: number,
  deltaY: number,
  maxWidth: number,
  maxHeight: number,
  minWidth = 16,
  minHeight = 16,
): Rect => {
  let { x, y, width, height } = sourceRect

  if (handle.includes('e')) {
    width += deltaX
  }
  if (handle.includes('s')) {
    height += deltaY
  }
  if (handle.includes('w')) {
    x += deltaX
    width -= deltaX
  }
  if (handle.includes('n')) {
    y += deltaY
    height -= deltaY
  }

  if (width < minWidth) {
    if (handle.includes('w')) {
      x -= minWidth - width
    }
    width = minWidth
  }

  if (height < minHeight) {
    if (handle.includes('n')) {
      y -= minHeight - height
    }
    height = minHeight
  }

  return clampRect({ x, y, width, height }, maxWidth, maxHeight, minWidth, minHeight)
}
