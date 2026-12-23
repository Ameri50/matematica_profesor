import type { Stroke } from './types'

type Box = { minX: number; minY: number; maxX: number; maxY: number }

const MINIMUM_GAP = 10

function strokeBox(stroke: Stroke): Box {
  const points = stroke.points.length ? stroke.points : [{ x: 0, y: 0 }]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  const radius = stroke.width / 2
  return { minX: minX - radius, minY: minY - radius, maxX: maxX + radius, maxY: maxY + radius }
}

function touches(a: Box, b: Box, gap: number) {
  return a.minX - gap <= b.maxX && b.minX - gap <= a.maxX && a.minY - gap <= b.maxY && b.minY - gap <= a.maxY
}

export function latestFormulaStrokes(strokes: Stroke[]): Stroke[] {
  if (!strokes.length) return []
  const boxes = strokes.map(strokeBox)
  const extents = boxes.map((box) => Math.max(box.maxX - box.minX, box.maxY - box.minY)).sort((a, b) => a - b)
  const gap = Math.max(MINIMUM_GAP, extents[Math.floor(extents.length / 2)] * 0.7)
  const last = strokes.length - 1
  const included = new Set<number>([last])
  const cluster: Box = { ...boxes[last] }
  let changed = true
  while (changed) {
    changed = false
    for (let index = 0; index < strokes.length; index += 1) {
      if (included.has(index) || !touches(cluster, boxes[index], gap)) continue
      included.add(index)
      cluster.minX = Math.min(cluster.minX, boxes[index].minX)
      cluster.minY = Math.min(cluster.minY, boxes[index].minY)
      cluster.maxX = Math.max(cluster.maxX, boxes[index].maxX)
      cluster.maxY = Math.max(cluster.maxY, boxes[index].maxY)
      changed = true
    }
  }
  return strokes.filter((_, index) => included.has(index))
}
