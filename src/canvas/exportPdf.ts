import type { BoardImage, Page } from './types'
import { drawPaperPattern, drawStroke } from './draw'

const PADDING = 24
const MAX_WIDTH = 1600
const MAX_HEIGHT = 2200
const EMPTY_WIDTH = 800
const EMPTY_HEIGHT = 600

type Bounds = { minX: number; minY: number; maxX: number; maxY: number }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo cargar una imagen de la pizarra.'))
    image.src = src
  })
}

function pageBounds(page: Page): Bounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const add = (x: number, y: number, width: number, height: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + width)
    maxY = Math.max(maxY, y + height)
  }
  if (page.background) add(page.background.x, page.background.y, page.background.width, page.background.height)
  for (const graph of page.graphs ?? []) add(graph.x, graph.y, graph.width, graph.height)
  for (const stroke of page.strokes) {
    const radius = stroke.width / 2
    for (const point of stroke.points) add(point.x - radius, point.y - radius, radius * 2, radius * 2)
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: EMPTY_WIDTH, maxY: EMPTY_HEIGHT }
  return { minX, minY, maxX, maxY }
}

export type RenderedPage = { width: number; height: number; dataUrl: string }

export async function renderPageForExport(page: Page): Promise<RenderedPage> {
  const bounds = pageBounds(page)
  const contentWidth = bounds.maxX - bounds.minX + PADDING * 2
  const contentHeight = bounds.maxY - bounds.minY + PADDING * 2
  const ratio = Math.min(1, MAX_WIDTH / contentWidth, MAX_HEIGHT / contentHeight)
  const width = Math.max(1, Math.round(contentWidth * ratio))
  const height = Math.max(1, Math.round(contentHeight * ratio))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo preparar la página para el PDF.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.save()
  context.scale(ratio, ratio)
  context.translate(PADDING - bounds.minX, PADDING - bounds.minY)
  drawPaperPattern(context, page.style ?? 'dots', contentWidth, contentHeight)
  const drawBoardImage = async (image: BoardImage) => {
    const source = await loadImage(image.src)
    context.drawImage(source, image.x, image.y, image.width, image.height)
  }
  if (page.background) await drawBoardImage(page.background)
  for (const graph of page.graphs ?? []) await drawBoardImage(graph)
  for (const stroke of page.strokes) drawStroke(context, stroke)
  context.restore()
  return { width, height, dataUrl: canvas.toDataURL('image/jpeg', 0.92) }
}

export async function exportPagesToPdf(pages: Page[], fileName = 'pizarra-mathteacher.pdf'): Promise<void> {
  if (!pages.length) throw new Error('No hay páginas para exportar.')
  const { jsPDF } = await import('jspdf')
  let pdf: InstanceType<typeof jsPDF> | null = null
  for (const page of pages) {
    const rendered = await renderPageForExport(page)
    const orientation = rendered.width >= rendered.height ? 'landscape' : 'portrait'
    if (!pdf) {
      pdf = new jsPDF({ unit: 'pt', format: [rendered.width, rendered.height], orientation, compress: true })
    } else {
      pdf.addPage([rendered.width, rendered.height], orientation)
    }
    pdf.addImage(rendered.dataUrl, 'JPEG', 0, 0, rendered.width, rendered.height)
  }
  pdf?.save(fileName)
}
