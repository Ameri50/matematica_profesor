import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LoaderCircle, ScanLine, X } from 'lucide-react'
import { createRecognitionImage } from '../canvas/recognitionImage'
import type { Stroke } from '../canvas/types'
import { createFormulaImage } from '../math/formulaImage'
import { compileGraph } from '../math/graph'
import { createGraphImage } from '../math/graphImage'
import { requireLocalRecognition } from '../services/recognition'

type Props = {
  strokes: Stroke[]
  onClose: () => void
  onInsert: (image: { src: string; width: number; height: number }) => void
}

export function MathPanel({ strokes, onClose, onInsert }: Props) {
  const currentStrokes = useRef(strokes)
  const active = useRef(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [latex, setLatex] = useState('')
  const [editing, setEditing] = useState(false)
  const [inserted, setInserted] = useState(false)
  const [recognizedStrokes, setRecognizedStrokes] = useState<Stroke[] | null>(null)
  const [rendered, setRendered] = useState<{ latex: string; image?: { src: string; width: number; height: number }; error?: string } | null>(null)
  const current = recognizedStrokes === strokes
  const preview = rendered?.latex === latex ? rendered : null

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  useLayoutEffect(() => { currentStrokes.current = strokes }, [strokes])

  useEffect(() => {
    if (!latex) return
    let active = true
    createFormulaImage(latex).then((image) => {
      if (active) setRendered({ latex, image })
    }).catch((reason: unknown) => {
      if (active) setRendered({ latex, error: reason instanceof Error ? reason.message : 'No se pudo mostrar la fórmula.' })
    })
    return () => { active = false }
  }, [latex])

  const recognize = async () => {
    setError('')
    setLoading(true)
    const snapshot = strokes
    try {
      await requireLocalRecognition()
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      const image = await createRecognitionImage(snapshot)
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      const response = await fetch('/api/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'image/png', 'X-Mathteacher-Request': '1' },
        body: image,
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string'
          ? data.detail : 'El servidor de reconocimiento no está disponible. Abre la aplicación desde el servidor local configurado en el README.'
        throw new Error(detail)
      }
      if (!data || typeof data !== 'object' || !('latex' in data) || typeof data.latex !== 'string' || !data.latex.trim() || data.latex.length > 300) {
        throw new Error('El reconocimiento no devolvió una fórmula válida.')
      }
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      setRecognizedStrokes(snapshot)
      setLatex(data.latex)
      setInserted(false)
      setEditing(false)
    } catch (reason) {
      if (active.current) setError(reason instanceof TypeError
        ? 'No se pudo conectar al servidor local de reconocimiento. Inícialo siguiendo el README.'
        : reason instanceof Error ? reason.message : 'Error inesperado durante el reconocimiento.')
    } finally {
      if (active.current) setLoading(false)
    }
  }

  const insertFormula = () => {
    if (!current || !preview?.image) return
    onInsert(preview.image)
    setInserted(true)
    setError('')
  }

  const insertGraph = () => {
    try {
      if (!current) throw new Error('La pizarra cambió. Reconoce de nuevo la fórmula.')
      const fn = compileGraph(latex)
      onInsert({ src: createGraphImage(fn), width: 300, height: 225 })
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear el gráfico.')
    }
  }

  const toggleCorrection = () => {
    if (editing && current) {
      setEditing(false)
      return
    }
    if (!current) setLatex('')
    setRecognizedStrokes(strokes)
    setInserted(false)
    setError('')
    setEditing(true)
  }

  return (
    <section className="math-panel" aria-label="Reconocer escritura">
      <div className="math-panel-heading">
        <div><h2>Tu escritura en la misma pizarra</h2><p>Escribe una fórmula con el lápiz y reconoce sus trazos. Revisa el resultado antes de agregarlo.</p></div>
        <button className="icon-btn" aria-label="Cerrar herramientas de reconocimiento" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="math-actions">
        <button className="outline-button recognize-button" onClick={recognize} disabled={loading || !strokes.length}>
          {loading ? <LoaderCircle className="spin" size={18} /> : <ScanLine size={18} />}
          {loading ? 'Reconociendo…' : 'Reconocer escritura'}
        </button>
        {latex && current && <>
          <div className="formula-preview" aria-label="Fórmula reconocida">{preview?.image ? <img src={preview.image.src} width={preview.image.width} height={preview.image.height} alt={latex} /> : <span>{preview?.error ? 'Fórmula no válida' : 'Preparando fórmula…'}</span>}</div>
          <button className="primary-button" onClick={insertFormula} disabled={!preview?.image}>{inserted ? 'Agregar texto otra vez' : 'Agregar texto junto a mi escritura'}</button>
          <button className="outline-button" onClick={insertGraph} disabled={!preview?.image}>Agregar gráfica</button>
        </>}
        <button className="outline-button" onClick={toggleCorrection}>{editing && current ? 'Cerrar corrección' : latex && current ? 'Corregir texto' : 'Escribir con teclado (opcional)'}</button>
      </div>
      {editing && current && <label className="formula-correction">Corrige la fórmula (texto o LaTeX)
        <input value={latex} maxLength={300} onChange={(event) => { setLatex(event.target.value); setInserted(false); setError('') }} />
      </label>}
      <p className="math-hint">Se reconoce una fórmula por página; los trazos originales no se modifican. Si no es correcta, corrígela o vuelve a escribirla. El reconocimiento requiere el servidor local.</p>
      {preview?.error && current && <p className="storage-error" role="alert">{preview.error}</p>}
      {error && <p className="storage-error" role="alert">{error}</p>}
    </section>
  )
}
