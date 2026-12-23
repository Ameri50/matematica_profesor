import { findIntersections, type GraphFunction, type ImplicitFunction } from './graph'

const curveColors = ['#496ce9', '#e75d57', '#12a886', '#e1a632']

function formatCoordinate(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

function drawImplicitCurve(ctx: CanvasRenderingContext2D, fn: ImplicitFunction, color: string, unit: number, centerX: number, centerY: number) {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  const minX = -centerX / unit
  const maxX = (width - centerX) / unit
  const minY = -(height - centerY) / unit
  const maxY = centerY / unit
  const step = 0.08
  const columns = Math.ceil((maxX - minX) / step)
  const rows = Math.ceil((maxY - minY) / step)
  const values = new Float64Array((columns + 1) * (rows + 1))
  for (let row = 0; row <= rows; row += 1) {
    const y = minY + row * step
    for (let column = 0; column <= columns; column += 1) {
      values[row * (columns + 1) + column] = fn(minX + column * step, y)
    }
  }
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x0 = minX + column * step
      const y0 = minY + row * step
      const x1 = x0 + step
      const y1 = y0 + step
      const v0 = values[row * (columns + 1) + column]
      const v1 = values[row * (columns + 1) + column + 1]
      const v2 = values[(row + 1) * (columns + 1) + column + 1]
      const v3 = values[(row + 1) * (columns + 1) + column]
      if (!Number.isFinite(v0) || !Number.isFinite(v1) || !Number.isFinite(v2) || !Number.isFinite(v3)) continue
      const crossings: Array<[number, number]> = []
      const crossing = (a: number, b: number, ax: number, ay: number, bx: number, by: number) => {
        if ((a >= 0) === (b >= 0)) return
        const t = a / (a - b)
        crossings.push([centerX + (ax + (bx - ax) * t) * unit, centerY - (ay + (by - ay) * t) * unit])
      }
      crossing(v0, v1, x0, y0, x1, y0)
      crossing(v1, v2, x1, y0, x1, y1)
      crossing(v2, v3, x1, y1, x0, y1)
      crossing(v3, v0, x0, y1, x0, y0)
      if (crossings.length === 2) {
        ctx.moveTo(crossings[0][0], crossings[0][1])
        ctx.lineTo(crossings[1][0], crossings[1][1])
      } else if (crossings.length === 4) {
        ctx.moveTo(crossings[0][0], crossings[0][1])
        ctx.lineTo(crossings[1][0], crossings[1][1])
        ctx.moveTo(crossings[2][0], crossings[2][1])
        ctx.lineTo(crossings[3][0], crossings[3][1])
      }
    }
  }
  ctx.stroke()
}

export function createGraphImage(curves: GraphFunction[], implicit: ImplicitFunction[] = []): string {
  const canvas = document.createElement('canvas')
  canvas.width = 800
  canvas.height = 600
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo crear la imagen del gráfico.')
  const width = canvas.width
  const height = canvas.height
  const unit = 50
  const centerX = width / 2
  const centerY = height / 2
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.font = '16px sans-serif'
  ctx.textAlign = 'center'
  ctx.strokeStyle = '#e4e9f2'
  ctx.lineWidth = 1
  for (let x = centerX % unit; x <= width; x += unit) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke()
  }
  for (let y = centerY % unit; y <= height; y += unit) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke()
  }
  ctx.strokeStyle = '#69778d'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, centerY); ctx.lineTo(width, centerY)
  ctx.moveTo(centerX, 0); ctx.lineTo(centerX, height)
  ctx.stroke()
  ctx.fillStyle = '#59677c'
  for (let i = -7; i <= 7; i++) {
    if (i !== 0) ctx.fillText(String(i), centerX + i * unit, centerY + 19)
  }
  for (let i = -5; i <= 5; i++) {
    if (i !== 0) ctx.fillText(String(i), centerX - 18, centerY - i * unit + 5)
  }
  ctx.fillText('x', width - 15, centerY - 10)
  ctx.fillText('y', centerX + 14, 17)
  curves.forEach((fn, index) => {
    ctx.strokeStyle = curveColors[index % curveColors.length]
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    ctx.beginPath()
    let previous: number | null = null
    for (let px = 0; px <= width; px += 1) {
      const value = fn((px - centerX) / unit)
      const py = centerY - value * unit
      if (!Number.isFinite(py) || Math.abs(py) > height * 4) {
        previous = null
        continue
      }
      if (previous === null || Math.abs(py - previous) > height / 2) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
      previous = py
    }
    ctx.stroke()
  })
  implicit.forEach((fn, index) => {
    drawImplicitCurve(ctx, fn, curveColors[(curves.length + index) % curveColors.length], unit, centerX, centerY)
  })
  if (curves.length === 2) {
    ctx.fillStyle = '#25334f'
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'left'
    for (const solution of findIntersections(curves[0], curves[1])) {
      const value = curves[0](solution)
      const px = centerX + solution * unit
      const py = centerY - value * unit
      if (!Number.isFinite(py) || py < 0 || py > height) continue
      ctx.beginPath()
      ctx.arc(px, py, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillText(`(${formatCoordinate(solution)}, ${formatCoordinate(value)})`, Math.min(px + 9, width - 120), Math.max(py - 10, 18))
    }
  }
  return canvas.toDataURL('image/png')
}
