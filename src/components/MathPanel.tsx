import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, ScanLine, X } from 'lucide-react'
import JXG from 'jsxgraph'
import '../../node_modules/jsxgraph/distrib/jsxgraph.css'
import { MathfieldElement } from 'mathlive'
import { createRecognitionImage } from '../canvas/recognitionImage'
import type { Stroke } from '../canvas/types'
import { compileGraph } from '../math/graph'
import { createGraphImage } from '../math/graphImage'

MathfieldElement.fontsDirectory = '/mathlive-fonts'
MathfieldElement.keypressSound = null
MathfieldElement.plonkSound = null

type Props = { strokes: Stroke[]; onClose: () => void; onInsertGraph: (src: string) => void }

export function MathPanel({ strokes, onClose, onInsertGraph }: Props) {
  const fieldContainer = useRef<HTMLDivElement>(null)
  const field = useRef<MathfieldElement | null>(null)
  const graphContainer = useRef<HTMLDivElement>(null)
  const currentStrokes = useRef(strokes)
  const active = useRef(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [graph, setGraph] = useState<((x: number) => number) | null>(null)
  const [latex, setLatex] = useState('')

  useEffect(() => { currentStrokes.current = strokes }, [strokes])

  useEffect(() => {
    active.current = true
    const container = fieldContainer.current
    if (!container) return
    const element = new MathfieldElement()
    element.mathVirtualKeyboardPolicy = 'auto'
    element.setAttribute('aria-label', 'Expresión matemática editable')
    element.setAttribute('placeholder', 'Escribe una función, por ejemplo y=x^2')
    const changed = () => {
      setLatex(element.value)
      setGraph(null)
      setError('')
    }
    element.addEventListener('input', changed)
    container.appendChild(element)
    field.current = element
    return () => {
      active.current = false
      element.removeEventListener('input', changed)
      element.remove()
      field.current = null
    }
  }, [])

  useEffect(() => {
    if (!graph || !graphContainer.current) return
    const container = document.createElement('div')
    container.className = 'jxgbox math-graph'
    graphContainer.current.appendChild(container)
    const board = JXG.JSXGraph.initBoard(container, {
      boundingbox: [-6, 6, 6, -6],
      title: 'Gráfico de la función',
      axis: true,
      grid: true,
      keepaspectratio: true,
      showCopyright: false,
      showNavigation: true,
      resize: { enabled: false, throttle: 0 },
      pan: { enabled: true },
      zoom: { wheel: true },
    })
    board.create('functiongraph', [graph], { strokeColor: '#496ce9', strokeWidth: 3 })
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) board.resizeContainer(width, height, true)
    })
    observer.observe(container)
    return () => { observer.disconnect(); JXG.JSXGraph.freeBoard(board); container.remove() }
  }, [graph])

  const recognize = async () => {
    setError('')
    setLoading(true)
    const snapshot = strokes
    try {
      const image = await createRecognitionImage(snapshot)
      const response = await fetch('/api/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'image/png', 'X-Mathteacher-Request': '1' },
        body: image,
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string'
          ? data.detail : 'El servidor local no pudo reconocer la fórmula. Inícialo siguiendo el README.'
        throw new Error(detail)
      }
      if (!data || typeof data !== 'object' || !('latex' in data) || typeof data.latex !== 'string' || !data.latex.trim()) {
        throw new Error('El reconocimiento no devolvió una fórmula válida.')
      }
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      if (field.current) field.current.value = data.latex
      setLatex(data.latex)
      setGraph(null)
    } catch (reason) {
      if (active.current) setError(reason instanceof TypeError
        ? 'No se pudo conectar al servidor local. Inícialo siguiendo el README.'
        : reason instanceof Error ? reason.message : 'Error inesperado durante el reconocimiento.')
    } finally {
      if (active.current) setLoading(false)
    }
  }

  const showGraph = () => {
    try {
      const fn = compileGraph(latex)
      setGraph(() => fn)
      setError('')
    } catch (reason) {
      setGraph(null)
      setError(reason instanceof Error ? reason.message : 'No se pudo interpretar la función.')
    }
  }

  const insertGraph = () => {
    if (!graph) return
    try {
      onInsertGraph(createGraphImage(graph))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo insertar el gráfico.')
    }
  }

  return (
    <section className="math-panel" aria-label="Reconocer y graficar">
      <div className="math-panel-heading">
        <div><h2>De la pizarra al gráfico</h2><p>Reconoce una fórmula, revísala y crea su gráfica.</p></div>
        <button className="icon-btn" aria-label="Cerrar panel matemático" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="math-panel-grid">
        <div className="math-editor">
          <button className="outline-button recognize-button" onClick={recognize} disabled={loading || !strokes.length}>
            {loading ? <LoaderCircle className="spin" size={18} /> : <ScanLine size={18} />}
            {loading ? 'Reconociendo…' : 'Reconocer escritura'}
          </button>
          <p>Escribe solo una fórmula por página. Se procesará en tu computadora, sin enviarla a servicios externos.</p>
          <label className="formula-label" id="formula-label">Expresión reconocida o escrita</label>
          <div className="math-field-container" ref={fieldContainer} />
          <p>Comprueba y corrige la expresión antes de graficar. La escritura original permanece intacta.</p>
          <button className="primary-button" onClick={showGraph} disabled={!latex.trim()}>Graficar función</button>
          {graph && <button className="outline-button insert-graph" onClick={insertGraph}>Insertar gráfica en la pizarra</button>}
          {graph && <p>Se insertará la vista inicial de la función. Luego puedes moverla con la herramienta de selección.</p>}
          <p className="math-hint">Admite y = f(x) o una expresión en x. Ejemplos: y = x² - 3, sin(x), 1/x.</p>
          {error && <p className="storage-error" role="alert">{error}</p>}
        </div>
        <div className="graph-panel">
          <div ref={graphContainer} hidden={!graph} className="graph-host" />
          {!graph && <div className="graph-empty"><span>ƒ(x)</span><strong>Tu gráfico aparecerá aquí</strong><small>Revisa la expresión y pulsa «Graficar función».</small></div>}
        </div>
      </div>
    </section>
  )
}
