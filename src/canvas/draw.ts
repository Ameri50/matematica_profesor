import type { BoardStyle, Stroke } from './types'

export function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  const points = stroke.points
  context.strokeStyle = stroke.color
  context.fillStyle = stroke.color
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (points.length === 1) {
    context.beginPath()
    context.arc(points[0].x, points[0].y, stroke.width * points[0].pressure / 2, 0, Math.PI * 2)
    context.fill()
    return
  }
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]
    const b = points[index]
    context.lineWidth = stroke.width * (a.pressure + b.pressure) / 2
    context.beginPath()
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
    context.stroke()
  }
}

export function drawPaperPattern(ctx: CanvasRenderingContext2D, style: BoardStyle, width: number, height: number) {
  ctx.fillStyle = style === 'paper' ? '#fffaf0' : '#fff'
  ctx.fillRect(0, 0, width, height)
  if (style === 'blank' || style === 'paper') return
  const step = 24
  ctx.strokeStyle = '#dce3f0'
  ctx.fillStyle = '#dce3f0'
  ctx.lineWidth = 1
  ctx.beginPath()
  if (style === 'dots') {
    for (let x = 0; x < width; x += step) {
      for (let y = 0; y < height; y += step) {
        ctx.moveTo(x + 1, y); ctx.arc(x, y, 1, 0, Math.PI * 2)
      }
    }
    ctx.fill()
  } else {
    for (let y = 0; y < height; y += step) { ctx.moveTo(0, y); ctx.lineTo(width, y) }
    if (style === 'grid') {
      for (let x = 0; x < width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, height) }
    }
    ctx.stroke()
  }
}
