import { mathjax } from '@mathjax/src/js/mathjax.js'
import { TeX } from '@mathjax/src/js/input/tex.js'
import { SVG } from '@mathjax/src/js/output/svg.js'
import { browserAdaptor } from '@mathjax/src/js/adaptors/browserAdaptor.js'
import { RegisterHTMLHandler } from '@mathjax/src/js/handlers/html.js'

const adaptor = browserAdaptor()
RegisterHTMLHandler(adaptor)
const mathDocument = mathjax.document(document, {
  InputJax: new TeX({ packages: ['base'] }),
  OutputJax: new SVG({ fontCache: 'local', linebreaks: { inline: false } }),
})

export async function createFormulaImage(latex: string): Promise<{ src: string; width: number; height: number }> {
  const rendered = await mathDocument.convertPromise(latex, { display: false })
  if (!(rendered instanceof HTMLElement)) throw new Error('No se pudo mostrar la fórmula.')
  const svg = rendered.querySelector('svg')
  if (!svg || svg.querySelector('[data-mml-node="merror"]')) {
    throw new Error('No se pudo interpretar la fórmula. Vuelve a reconocerla o corrígela.')
  }
  const box = svg.getAttribute('viewBox')?.trim().split(/\s+/).map(Number)
  if (!box || box.length !== 4 || box.some((value) => !Number.isFinite(value)) || box[2] <= 0 || box[3] <= 0) {
    throw new Error('No se pudo preparar la fórmula para la pizarra.')
  }
  const padding = 120
  const width = (box[2] + padding * 2) * 0.032
  const height = (box[3] + padding * 2) * 0.032
  svg.setAttribute('viewBox', `${box[0] - padding} ${box[1] - padding} ${box[2] + padding * 2} ${box[3] + padding * 2}`)
  svg.setAttribute('width', String(width * 2))
  svg.setAttribute('height', String(height * 2))
  svg.setAttribute('style', 'color: #25334f')
  return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`, width, height }
}
