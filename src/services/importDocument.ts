import type { BoardImage, Page } from '../canvas/types'

const MAX_FILE_SIZE = 40 * 1024 * 1024
const PDF_MAX_PAGES = 60
const WORD_MAX_PAGES = 30
const PDF_WIDTH = 1600
const PDF_MAX_HEIGHT = 2400
const WORD_WIDTH = 900
const WORD_PAGE_HEIGHT = 1200

function imagePage(canvas: HTMLCanvasElement, title: string, format: 'png' | 'jpeg' = 'jpeg'): Page {
  const background: BoardImage = {
    id: crypto.randomUUID(),
    src: format === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.92),
    x: 0, y: 0, width: canvas.width, height: canvas.height,
  }
  return { id: crypto.randomUUID(), strokes: [], background, title, style: 'blank' }
}

async function importPdf(file: File, onProgress?: (done: number, total: number) => void): Promise<Page[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
  try {
    const pdf = await task.promise
    if (!pdf.numPages || pdf.numPages > PDF_MAX_PAGES) throw new Error(`El PDF debe tener entre 1 y ${PDF_MAX_PAGES} páginas.`)
    const pages: Page[] = []
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index)
      const viewport = page.getViewport({ scale: 1 })
      if (!Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) || viewport.width <= 0 || viewport.height <= 0) {
        throw new Error(`La página ${index} del PDF tiene dimensiones inválidas.`)
      }
      const scale = Math.min(PDF_WIDTH / viewport.width, PDF_MAX_HEIGHT / viewport.height)
      const scaled = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(scaled.width)
      canvas.height = Math.ceil(scaled.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No se pudo preparar la página del PDF.')
      await page.render({ canvas, canvasContext: context, viewport: scaled, background: '#ffffff' }).promise
      pages.push(imagePage(canvas, `${file.name} · ${index}`, 'png'))
      onProgress?.(index, pdf.numPages)
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

const allowedTags = new Set(['P', 'DIV', 'SPAN', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'SUP', 'SUB', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'IMG'])

function copySafeContent(source: Node, destination: Node) {
  if (source.nodeType === Node.TEXT_NODE) {
    destination.appendChild(document.createTextNode(source.textContent ?? ''))
    return
  }
  if (!(source instanceof HTMLElement)) return
  if (source.tagName === 'SCRIPT' || source.tagName === 'STYLE') return
  const target = allowedTags.has(source.tagName) ? document.createElement(source.tagName) : document.createDocumentFragment()
  if (source.tagName === 'IMG' && target instanceof HTMLImageElement) {
    const src = source.getAttribute('src') ?? ''
    if (!/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(src)) return
    target.src = src
  }
  source.childNodes.forEach((child) => copySafeContent(child, target))
  destination.appendChild(target)
}

async function importWord(file: File): Promise<Page[]> {
  const [{ default: mammoth }, { default: html2canvas }] = await Promise.all([import('mammoth/mammoth.browser'), import('html2canvas')])
  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
  const parsed = new DOMParser().parseFromString(result.value, 'text/html')
  const container = document.createElement('div')
  container.className = 'document-import-render'
  parsed.body.childNodes.forEach((child) => copySafeContent(child, container))
  document.body.appendChild(container)
  try {
    await Promise.all(Array.from(container.querySelectorAll('img'), (image) => image.decode()))
    const height = Math.max(1, Math.ceil(container.scrollHeight))
    if (height > WORD_PAGE_HEIGHT * WORD_MAX_PAGES) throw new Error(`El documento es demasiado largo. El máximo es ${WORD_MAX_PAGES} páginas.`)
    const rendered = await html2canvas(container, { backgroundColor: '#ffffff', scale: 1, width: WORD_WIDTH, height, windowWidth: WORD_WIDTH })
    const pages: Page[] = []
    for (let y = 0; y < height; y += WORD_PAGE_HEIGHT) {
      const canvas = document.createElement('canvas')
      canvas.width = WORD_WIDTH
      canvas.height = Math.min(WORD_PAGE_HEIGHT, height - y)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No se pudo preparar la página del documento.')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(rendered, 0, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
      pages.push(imagePage(canvas, `${file.name} · ${pages.length + 1}`))
    }
    return pages
  } finally {
    container.remove()
  }
}

export async function importDocument(file: File, onProgress?: (done: number, total: number) => void): Promise<Page[]> {
  if (file.size > MAX_FILE_SIZE) throw new Error('El archivo supera el límite de 40 MB.')
  if (!file.size) throw new Error('El archivo está vacío.')
  if (/\.pdf$/i.test(file.name)) return importPdf(file, onProgress)
  if (/\.docx$/i.test(file.name)) return importWord(file)
  throw new Error('Selecciona un archivo PDF o Word .docx.')
}
