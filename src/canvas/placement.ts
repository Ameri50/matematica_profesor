import type { BoardImage, Stroke } from './types'

type Rect = { x: number; y: number; width: number; height: number }

function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

export function placeBesideStrokes(strokes: Stroke[], images: BoardImage[], viewport: Rect, size: { width: number; height: number }): Rect & { visible: boolean } {
  const points = strokes.flatMap((stroke) => stroke.points)
  const padding = strokes.reduce((max, stroke) => Math.max(max, stroke.width / 2), 0)
  const bounds = points.reduce((result, point) => ({
    minX: Math.min(result.minX, point.x), minY: Math.min(result.minY, point.y),
    maxX: Math.max(result.maxX, point.x), maxY: Math.max(result.maxY, point.y),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
  if (!points.length) {
    const x = images.reduce((right, image) => Math.max(right, image.x + image.width + 20), viewport.x + 12)
    const y = viewport.y + 12
    return { x, y, ...size, visible: x + size.width <= viewport.x + viewport.width && y + size.height <= viewport.y + viewport.height }
  }
  const { minX, minY, maxX, maxY } = {
    minX: bounds.minX - padding, minY: bounds.minY - padding,
    maxX: bounds.maxX + padding, maxY: bounds.maxY + padding,
  }
  const gap = 20
  const contentBottom = images.reduce((bottom, image) => Math.max(bottom, image.y + image.height), maxY)
  const candidates = [
    { x: maxX + gap, y: minY, ...size },
    { x: minX, y: maxY + gap, ...size },
    { x: minX - gap - size.width, y: minY, ...size },
    { x: minX, y: minY - gap - size.height, ...size },
    { x: minX, y: contentBottom + gap, ...size },
  ]
  const visible = (rect: Rect) => rect.x >= viewport.x && rect.y >= viewport.y
    && rect.x + rect.width <= viewport.x + viewport.width
    && rect.y + rect.height <= viewport.y + viewport.height
  const clear = (rect: Rect) => images.every((image) => !intersects(rect, image))
  const match = candidates.find((candidate) => visible(candidate) && clear(candidate))
  if (match) return { ...match, visible: true }

  // Keep the result outside existing content when the current viewport is too small.
  const rightEdge = images.reduce((right, image) => Math.max(right, image.x + image.width), maxX)
  const fallback = { x: rightEdge + gap, y: minY, ...size }
  return { ...fallback, visible: visible(fallback) }
}
