import type { BoardImage, Point } from './types'

export type Rect = { x: number; y: number; width: number; height: number }
export type SourceRect = { sx: number; sy: number; sw: number; sh: number }

export function clampCrop(start: Point, end: Point, bounds: Rect, minSize = 0): Rect | null {
  const x1 = Math.max(bounds.x, Math.min(start.x, end.x))
  const y1 = Math.max(bounds.y, Math.min(start.y, end.y))
  const x2 = Math.min(bounds.x + bounds.width, Math.max(start.x, end.x))
  const y2 = Math.min(bounds.y + bounds.height, Math.max(start.y, end.y))
  const width = x2 - x1
  const height = y2 - y1
  if (width <= 0 || height <= 0 || width < minSize || height < minSize) return null
  return { x: x1, y: y1, width, height }
}

export function sourceRect(rect: Rect, background: Rect, naturalWidth: number, naturalHeight: number): SourceRect {
  const scaleX = naturalWidth / background.width
  const scaleY = naturalHeight / background.height
  const sx = Math.max(0, Math.min(naturalWidth - 1, Math.round((rect.x - background.x) * scaleX)))
  const sy = Math.max(0, Math.min(naturalHeight - 1, Math.round((rect.y - background.y) * scaleY)))
  const sw = Math.max(1, Math.min(naturalWidth - sx, Math.round(rect.width * scaleX)))
  const sh = Math.max(1, Math.min(naturalHeight - sy, Math.round(rect.height * scaleY)))
  return { sx, sy, sw, sh }
}

export function cutExercise(
  background: BoardImage,
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
  rect: Rect,
): { background: BoardImage; src: string } {
  const { sx, sy, sw, sh } = sourceRect(rect, background, naturalWidth, naturalHeight)
  const crop = document.createElement('canvas')
  crop.width = sw
  crop.height = sh
  const cropContext = crop.getContext('2d')
  if (!cropContext) throw new Error('No se pudo preparar el ejercicio.')
  cropContext.fillStyle = '#ffffff'
  cropContext.fillRect(0, 0, sw, sh)
  cropContext.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh)
  const erased = document.createElement('canvas')
  erased.width = naturalWidth
  erased.height = naturalHeight
  const erasedContext = erased.getContext('2d')
  if (!erasedContext) throw new Error('No se pudo recortar el ejercicio.')
  erasedContext.drawImage(source, 0, 0)
  erasedContext.fillStyle = '#ffffff'
  erasedContext.fillRect(sx, sy, sw, sh)
  return {
    background: { ...background, src: erased.toDataURL('image/png') },
    src: crop.toDataURL('image/png'),
  }
}
