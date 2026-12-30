import type { BoardImage } from './types'

export function resizeFromCorner(startWidth: number, startHeight: number, dx: number, dy: number, minSide = 24, maxFactor = 12): { width: number; height: number } {
  const horizontal = Math.abs(dx) / Math.max(1, startWidth) >= Math.abs(dy) / Math.max(1, startHeight)
  const raw = horizontal ? (startWidth + dx) / startWidth : (startHeight + dy) / startHeight
  const minFactor = Math.max(minSide / startWidth, minSide / startHeight)
  const factor = Math.max(minFactor, Math.min(maxFactor, raw))
  return { width: startWidth * factor, height: startHeight * factor }
}

export function scaleGraphAroundCenter(graph: BoardImage, factor: number, minWidth = 32, maxWidth = 12000): BoardImage {
  const width = Math.max(minWidth, Math.min(maxWidth, graph.width * factor))
  const height = width * (graph.height / graph.width)
  return {
    ...graph,
    x: graph.x - (width - graph.width) / 2,
    y: graph.y - (height - graph.height) / 2,
    width,
    height,
  }
}
