type TextImage = { src: string; width: number; height: number }

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (!words.length) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

export function createExplanationImage(title: string, explanation: string): TextImage | null {
  const cleanTitle = title.trim()
  const cleanText = explanation.trim()
  if (!cleanTitle && !cleanText) return null
  const width = 820
  const padding = 46
  const titleFont = '700 34px system-ui, -apple-system, "Segoe UI", sans-serif'
  const bodyFont = '27px system-ui, -apple-system, "Segoe UI", sans-serif'
  const titleLine = 44
  const bodyLine = 37
  const maxWidth = width - padding * 2
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) return null
  measure.font = titleFont
  const titleLines = cleanTitle ? wrapText(measure, cleanTitle, maxWidth).slice(0, 2) : []
  measure.font = bodyFont
  let bodyLines = cleanText ? wrapText(measure, cleanText, maxWidth) : []
  const maxBodyLines = 14
  if (bodyLines.length > maxBodyLines) {
    bodyLines = bodyLines.slice(0, maxBodyLines)
    bodyLines[maxBodyLines - 1] = `${bodyLines[maxBodyLines - 1].replace(/\s+\S*$/, '')}…`
  }
  const titleBlock = titleLines.length ? titleLines.length * titleLine + (bodyLines.length ? 16 : 0) : 0
  const height = Math.max(128, padding * 2 + titleBlock + bodyLines.length * bodyLine)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#d5deee'
  ctx.lineWidth = 2
  const x0 = 1
  const y0 = 1
  const w = width - 2
  const h = height - 2
  const r = 18
  ctx.beginPath()
  ctx.moveTo(x0 + r, y0)
  ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r)
  ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r)
  ctx.arcTo(x0, y0 + h, x0, y0, r)
  ctx.arcTo(x0, y0, x0 + w, y0, r)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  let y = padding
  ctx.fillStyle = '#2b4ec9'
  ctx.font = titleFont
  for (const line of titleLines) {
    ctx.fillText(line, padding, y, maxWidth)
    y += titleLine
  }
  if (titleLines.length && bodyLines.length) y += 16
  ctx.fillStyle = '#25334f'
  ctx.font = bodyFont
  for (const line of bodyLines) {
    ctx.fillText(line, padding, y, maxWidth)
    y += bodyLine
  }
  return { src: canvas.toDataURL('image/png'), width: width / 2, height: height / 2 }
}
