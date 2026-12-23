import { findIntersections, type GraphFunction } from './graph'

const curveColors = ['#496ce9', '#e75d57', '#12a886', '#e1a632']

function formatCoordinate(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

export function createGraphImage(curves: GraphFunction[]): string {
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
