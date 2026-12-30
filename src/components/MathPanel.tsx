import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LoaderCircle, ScanLine, X } from 'lucide-react'
import { latestFormulaStrokes } from '../canvas/formulaStrokes'
import { createRecognitionImage } from '../canvas/recognitionImage'
import type { Stroke } from '../canvas/types'
import { createFormulaImage } from '../math/formulaImage'
import { compileGraphModel } from '../math/graph'
import { createGraphImage } from '../math/graphImage'
import { forgetLegacyRecognitionUrl, getGeminiKey, hasSameOriginRecognition, recognizeWithGemini, setGeminiKey } from '../services/recognition'

type Props = {
  strokes: Stroke[]
  onClose: () => void
  onInsert: (images: Array<{ src: string; width: number; height: number }>, anchor?: Stroke[]) => void
}

export function MathPanel({ strokes, onClose, onInsert }: Props) {
  const currentStrokes = useRef(strokes)
  const active = useRef(false)
  const autoInserted = useRef(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [latex, setLatex] = useState('')
  const [insertedLatex, setInsertedLatex] = useState<string | null>(null)
  const [insertNotice, setInsertNotice] = useState('')
  const [scope, setScope] = useState<'latest' | 'page'>('latest')
  const [sameOriginServer, setSameOriginServer] = useState<boolean | null>(null)
  const [geminiKey, setGeminiKeyState] = useState(() => getGeminiKey())
  const [recognizedStrokes, setRecognizedStrokes] = useState<Stroke[] | null>(null)
  const [recognizedAnchor, setRecognizedAnchor] = useState<Stroke[]>([])
  const [rendered, setRendered] = useState<{ latex: string; image?: { src: string; width: number; height: number }; error?: string } | null>(null)
  const current = recognizedStrokes === strokes
  const preview = rendered?.latex === latex ? rendered : null

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  useEffect(() => {
    forgetLegacyRecognitionUrl()
    let mounted = true
    hasSameOriginRecognition().then((ok) => {
      if (mounted) setSameOriginServer(ok)
    })
    return () => { mounted = false }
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

  const insert = () => {
    if (!latex || !preview?.image || currentStrokes.current !== recognizedStrokes) return
    setError('')
    const anchor = recognizedAnchor
    const images: Array<{ src: string; width: number; height: number }> = [preview.image]
    try {
      const model = compileGraphModel(latex)
      images.push({ src: createGraphImage(model.curves, model.implicit), width: 300, height: 225 })
      onInsert(images, anchor)
      setInsertNotice(model.curves.length > 1
        ? 'Fórmula y gráfica agregadas junto a la escritura. La gráfica muestra ambos lados de la ecuación; los puntos marcan las soluciones.'
        : model.curves.length === 0
          ? 'Fórmula y gráfica agregadas junto a la escritura. La gráfica dibuja la ecuación con x e y.'
          : 'Fórmula y gráfica agregadas junto a la escritura.')
    } catch (reason) {
      onInsert([preview.image], anchor)
      setInsertNotice(`Fórmula agregada junto a la escritura. No se agregó la gráfica: ${reason instanceof Error ? reason.message : 'no se puede graficar esta expresión.'}`)
    }
    setInsertedLatex(latex)
  }

  const readyToInsert = current && !!latex && !!preview?.image
  useEffect(() => {
    if (!readyToInsert || autoInserted.current) return
    autoInserted.current = true
    insert()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyToInsert])

  const recognize = async () => {
    setError('')
    setLoading(true)
    const snapshot = strokes
    try {
      const local = sameOriginServer ?? await hasSameOriginRecognition()
      if (sameOriginServer === null) setSameOriginServer(local)
      const target = scope === 'page' ? snapshot : latestFormulaStrokes(snapshot)
      const image = await createRecognitionImage(target)
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      let recognized: string
      if (local) {
        const response = await fetch('/api/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'image/png', 'X-Mathteacher-Request': '1' },
          body: image,
        })
        const data: unknown = await response.json().catch(() => null)
        if (!response.ok) {
          const detail = data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string'
            ? data.detail : 'El servidor local de reconocimiento no está disponible.'
          throw new Error(detail)
        }
        if (!data || typeof data !== 'object' || !('latex' in data) || typeof data.latex !== 'string' || !data.latex.trim() || data.latex.length > 300) {
          throw new Error('El reconocimiento no devolvió una fórmula válida.')
        }
        recognized = data.latex
      } else {
        recognized = await recognizeWithGemini(image, geminiKey)
      }
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      setRecognizedStrokes(snapshot)
      setRecognizedAnchor(target)
      setLatex(recognized)
      setInsertedLatex(null)
      setInsertNotice('')
      autoInserted.current = false
    } catch (reason) {
      if (active.current) {
        setError(reason instanceof TypeError
          ? 'No se pudo conectar con el servicio de reconocimiento. Revisa tu conexión e inténtalo de nuevo.'
          : reason instanceof Error ? reason.message : 'Error inesperado durante el reconocimiento.')
      }
    } finally {
      if (active.current) setLoading(false)
    }
  }

  return (
    <section className="math-panel" aria-label="Reconocer escritura">
      <div className="math-panel-heading">
        <div><h2>Tu escritura en la misma pizarra</h2><p>Escribe una fórmula con el lápiz y pulsa Reconocer escritura: la fórmula y su gráfica se agregan solas junto a tu escritura. Si no es correcta, corrígela y pulsa Agregar corrección.</p></div>
        <button className="icon-btn" aria-label="Cerrar herramientas de reconocimiento" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="math-actions">
        {sameOriginServer === true
          ? <p className="math-hint" role="status">Reconocimiento privado en este equipo (servidor local conectado).</p>
          : sameOriginServer === false && <>
            <label className="formula-correction">
              Clave personal de Gemini (se guarda solo en este dispositivo)
              <input
                type="password"
                value={geminiKey}
                placeholder="Pega aquí tu clave de Google AI Studio"
                maxLength={300}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-label="Clave personal de Gemini"
                onChange={(event) => setGeminiKeyState(setGeminiKey(event.target.value))}
              />
            </label>
            <p className="math-hint gemini-key-hint">
              Cada persona usa su propia clave, gratis en{' '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>.
              Al reconocer, la imagen de tu fórmula se envía directamente a Google Gemini con tu clave; no pasa por otro servidor.
            </p>
          </>}
        <label className="formula-correction">
          ¿Qué reconocer?
          <select aria-label="Qué reconocer" value={scope} onChange={(event) => setScope(event.target.value === 'page' ? 'page' : 'latest')}>
            <option value="latest">La última fórmula escrita</option>
            <option value="page">Toda la página</option>
          </select>
        </label>
        <button className="outline-button recognize-button" onClick={recognize} disabled={loading || !strokes.length}>
          {loading ? <LoaderCircle className="spin" size={18} /> : <ScanLine size={18} />}
          {loading ? 'Reconociendo…' : 'Reconocer escritura'}
        </button>
        {latex && current && <>
          <div className="formula-preview" aria-label="Fórmula reconocida">{preview?.image ? <img src={preview.image.src} width={preview.image.width} height={preview.image.height} alt={latex} /> : <span>{preview?.error ? 'Fórmula no válida' : 'Preparando fórmula…'}</span>}</div>
          <label className="formula-correction">
            Fórmula reconocida (puedes corregirla)
            <input
              value={latex}
              maxLength={300}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(event) => { setLatex(event.target.value); setInsertedLatex(null); setInsertNotice('') }}
            />
          </label>
          <button className="primary-button" onClick={insert} disabled={!preview?.image || insertedLatex === latex}>
            {insertedLatex === latex ? 'Agregada a la pizarra' : insertedLatex === null ? 'Agregar a la pizarra' : 'Agregar corrección a la pizarra'}
          </button>
          {insertedLatex === latex && insertNotice && <p className="math-hint" role="status">{insertNotice}</p>}
        </>}
      </div>
      <p className="math-hint">Si eliges «La última fórmula escrita» se reconoce solo el grupo de trazos más reciente, para no mezclar fórmulas anteriores. La fórmula y la gráfica (si se puede graficar) se agregan automáticamente al lado de los trazos reconocidos; si algo no está bien, corrige el texto y pulsa «Agregar corrección a la pizarra». Los trazos originales no se modifican. El reconocimiento usa tu clave personal de Gemini (o el modelo local si abres la pizarra desde tu computadora).</p>
      {preview?.error && current && <p className="storage-error" role="alert">{preview.error}</p>}
      {error && <p className="storage-error" role="alert">{error}</p>}
    </section>
  )
}
