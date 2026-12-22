import type { Stroke } from './types'

export async function createRecognitionImage(strokes: Stroke[]): Promise<Blob> {
  const points = strokes.flatMap((stroke) => stroke.points)
  if (!points.length) throw new Error('Escribe primero una fórmula en la pizarra.')
  const bounds = points.reduce((result, point) => ({
    minX: Math.min(result.minX, point.x), minY: Math.min(result.minY, point.y),
    maxX: Math.max(result.maxX, point.x), maxY: Math.max(result.maxY, point.y),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
  const { minX, minY, maxX, maxY } = bounds
  const padding = strokes.reduce((maximum, stroke) => Math.max(maximum, stroke.width * 2), 20)
  const width = Math.max(1, maxX - minX + padding * 2)
  const height = Math.max(1, maxY - minY + padding * 2)
  const scale = Math.min(2, 2400 / width, 1600 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo preparar la imagen de la fórmula.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.scale(scale, scale)
  context.translate(padding - minX, padding - minY)
  context.strokeStyle = '#000'
  context.fillStyle = '#000'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const stroke of strokes) {
    const [first, ...rest] = stroke.points
    if (!first) continue
    if (!rest.length) {
      context.beginPath()
      context.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2)
      context.fill()
    } else {
      context.beginPath()
      context.lineWidth = stroke.width
      context.moveTo(first.x, first.y)
      rest.forEach((point) => context.lineTo(point.x, point.y))
      context.stroke()
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob)
    else reject(new Error('No se pudo preparar la imagen de la fórmula.'))
  }, 'image/png'))
}
