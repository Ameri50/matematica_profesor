import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LoaderCircle, ScanLine, X } from 'lucide-react'
import { latestFormulaStrokes } from '../canvas/formulaStrokes'
import { createRecognitionImage } from '../canvas/recognitionImage'
import type { Stroke } from '../canvas/types'
import { createExplanationImage } from '../math/explanationImage'
import { createFormulaImage } from '../math/formulaImage'
import { compileGraphModel, type GraphFunction, type ImplicitFunction } from '../math/graph'
import { createGraphImage } from '../math/graphImage'
import { forgetLegacyRecognitionUrl, getGeminiKey, hasSameOriginRecognition, recognizeWithGemini, setGeminiKey, type RecognitionResult } from '../services/recognition'

type InsertImage = { src: string; width: number; height: number }
type Diagram = { title: string; expressions: string[]; explanation: string }
type RenderedDiagram = { key: string; images: InsertImage[]; preview?: InsertImage; graphIncluded: boolean; error?: string }

type Props = {
  strokes: Stroke[]
  onClose: () => void
  onInsert: (images: InsertImage[], anchor?: Stroke[]) => void
}

function keyOfDiagram(diagram: Diagram): string {
  return `${diagram.title}\u0001${diagram.expressions.join('\n')}\u0001${diagram.explanation}`
}

export function MathPanel({ strokes, onClose, onInsert }: Props) {
  const currentStrokes = useRef(strokes)
  const active = useRef(false)
  const autoInserted = useRef(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [latex, setLatex] = useState('')
  const [diagram, setDiagram] = useState<Diagram | null>(null)
  const [rendered, setRendered] = useState<{ latex: string; image?: InsertImage; error?: string } | null>(null)
  const [diagramRendered, setDiagramRendered] = useState<RenderedDiagram | null>(null)
  const [insertedKey, setInsertedKey] = useState<string | null>(null)
  const [insertNotice, setInsertNotice] = useState('')
  const [scope, setScope] = useState<'latest' | 'page'>('latest')
  const [sameOriginServer, setSameOriginServer] = useState<boolean | null>(null)
  const [geminiKey, setGeminiKeyState] = useState(() => getGeminiKey())
  const [recognizedStrokes, setRecognizedStrokes] = useState<Stroke[] | null>(null)
  const [recognizedAnchor, setRecognizedAnchor] = useState<Stroke[]>([])
  const current = recognizedStrokes === strokes
  const preview = rendered?.latex === latex ? rendered : null
  const diagramKey = diagram ? keyOfDiagram(diagram) : ''
  const diagramCurrent = !!diagram && !!diagramRendered && diagramRendered.key === diagramKey
  const diagramReady = diagramCurrent && !!diagramRendered?.images.length
  const diagramPreview = diagramCurrent ? diagramRendered?.preview : undefined
  const resultKey = diagram ? `d:${diagramKey}` : latex ? `f:${latex}` : ''
  const inserted = !!resultKey && insertedKey === resultKey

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

  useEffect(() => {
    if (!diagram) return
    let active = true
    const key = keyOfDiagram(diagram)
    const expressions = diagram.expressions.map((expression) => expression.trim()).filter(Boolean)
    const build = async () => {
      const images: InsertImage[] = []
      const curves: GraphFunction[] = []
      const implicit: ImplicitFunction[] = []
      for (const expression of expressions) {
        try {
          const model = compileGraphModel(expression)
          curves.push(...model.curves)
          implicit.push(...model.implicit)
        } catch {
          // La expresión corregida puede ser una fórmula no graficable; se muestra igual.
        }
      }
      const graphIncluded = curves.length > 0 || implicit.length > 0
      const preview = graphIncluded ? { src: createGraphImage(curves, implicit), width: 300, height: 225 } : undefined
      if (preview) images.push(preview)
      for (const expression of expressions) {
        try {
          images.push(await createFormulaImage(expression))
        } catch {
          // Se omite la fórmula que no sea LaTeX válido.
        }
      }
      const card = createExplanationImage(diagram.title, diagram.explanation)
      if (card) images.push(card)
      if (!active) return
      if (!images.length) {
        setDiagramRendered({ key, images: [], graphIncluded: false, error: 'No se pudo preparar el diagrama para la pizarra. Corrige las ecuaciones o inténtalo de nuevo.' })
        return
      }
      setDiagramRendered({ key, images, preview, graphIncluded })
    }
    build().catch((reason: unknown) => {
      if (active) setDiagramRendered({ key, images: [], graphIncluded: false, error: reason instanceof Error ? reason.message : 'No se pudo preparar el diagrama.' })
    })
    return () => { active = false }
  }, [diagram])

  const insert = () => {
    if (!current || currentStrokes.current !== recognizedStrokes || !resultKey) return
    setError('')
    const anchor = recognizedAnchor
    if (diagram) {
      if (!diagramReady || !diagramRendered) return
      onInsert(diagramRendered.images, anchor)
      const hasExpressions = diagram.expressions.some((expression) => expression.trim())
      setInsertNotice(diagramRendered.graphIncluded
        ? 'Diagrama corregido, explicado y graficado junto a la escritura.'
        : hasExpressions
          ? 'Explicación del diagrama agregada junto a la escritura. Las ecuaciones corregidas no se pudieron graficar.'
          : 'Explicación del diagrama agregada junto a la escritura.')
      setInsertedKey(resultKey)
      return
    }
    if (!preview?.image) return
    const images: InsertImage[] = [preview.image]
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
    setInsertedKey(resultKey)
  }

  const readyToInsert = current && (diagram ? diagramReady : !!latex && !!preview?.image)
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
      let result: RecognitionResult
      if (local && !geminiKey.trim()) {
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
        result = { kind: 'formula', latex: data.latex }
      } else {
        result = await recognizeWithGemini(image, geminiKey)
      }
      if (!active.current) return
      if (currentStrokes.current !== snapshot) throw new Error('La pizarra cambió durante el reconocimiento. Vuelve a intentarlo.')
      setRecognizedStrokes(snapshot)
      setRecognizedAnchor(target)
      setInsertedKey(null)
      setInsertNotice('')
      if (result.kind === 'formula') {
        setDiagram(null)
        setDiagramRendered(null)
        setLatex(result.latex)
      } else {
        setLatex('')
        setRendered(null)
        setDiagram({ title: result.title, expressions: result.expressions, explanation: result.explanation })
      }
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

  const updateExpressions = (value: string) => {
    if (!diagram) return
    setDiagram({ ...diagram, expressions: value.split(/\r?\n/).slice(0, 3) })
    setInsertNotice('')
  }

  const keyInput = (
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
  )

  const keyLink = <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>

  return (
    <section className="math-panel" aria-label="Reconocer escritura">
      <div className="math-panel-heading">
        <div><h2>Tu escritura en la misma pizarra</h2><p>Escribe una fórmula o dibuja un diagrama con el lápiz y pulsa Reconocer escritura: se agregan solos la fórmula o el diagrama corregido (con su explicación y gráfica) junto a tu escritura. Si no es correcto, corrígelo y pulsa Agregar corrección.</p></div>
        <button className="icon-btn" aria-label="Cerrar herramientas de reconocimiento" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="math-actions">
        {sameOriginServer === true
          ? <>
            <p className="math-hint" role="status">Reconocimiento privado en este equipo (servidor local conectado).</p>
            <details className="gemini-optional">
              <summary>{geminiKey ? 'Gemini activado en este equipo para diagramas (clave guardada)' : 'Leer también diagramas dibujados con Gemini (opcional)'}</summary>
              {keyInput}
              <p className="math-hint gemini-key-hint">
                Con tu clave se leen fórmulas y diagramas con Gemini directamente desde este dispositivo; si la dejas vacía, se usa el modelo local de este equipo (solo fórmulas). Obtén una clave gratis en {keyLink}.
              </p>
            </details>
          </>
          : sameOriginServer === false && <>
            {keyInput}
            <p className="math-hint gemini-key-hint">
              Cada persona usa su propia clave, gratis en {keyLink}.
              Al reconocer, la imagen de tu fórmula o diagrama se envía directamente a Google Gemini con tu clave; no pasa por otro servidor.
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
        {diagram && current && <div className="diagram-result">
          {diagram.title && <p className="diagram-title">{diagram.title}</p>}
          {diagram.explanation && <p className="diagram-explanation">{diagram.explanation}</p>}
          <div className="formula-preview diagram-preview" aria-label="Diagrama corregido">
            {diagramPreview
              ? <img src={diagramPreview.src} width={diagramPreview.width} height={diagramPreview.height} alt={diagram.title || 'Diagrama corregido'} />
              : <span>{diagramCurrent && diagramRendered?.error ? diagramRendered.error : 'Preparando diagrama…'}</span>}
          </div>
          <label className="formula-correction diagram-expressions">
            Ecuaciones corregidas (opcional, una por línea; puedes editarlas)
            <textarea
              value={diagram.expressions.join('\n')}
              rows={Math.min(3, Math.max(1, diagram.expressions.length))}
              maxLength={400}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="Ecuaciones corregidas del diagrama"
              onChange={(event) => updateExpressions(event.target.value)}
            />
          </label>
          <button className="primary-button" onClick={insert} disabled={!diagramReady || inserted}>
            {inserted ? 'Agregada a la pizarra' : insertedKey === null ? 'Agregar a la pizarra' : 'Agregar corrección a la pizarra'}
          </button>
          {inserted && insertNotice && <p className="math-hint" role="status">{insertNotice}</p>}
        </div>}
        {latex && !diagram && current && <>
          <div className="formula-preview" aria-label="Fórmula reconocida">{preview?.image ? <img src={preview.image.src} width={preview.image.width} height={preview.image.height} alt={latex} /> : <span>{preview?.error ? 'Fórmula no válida' : 'Preparando fórmula…'}</span>}</div>
          <label className="formula-correction">
            Fórmula reconocida (puedes corregirla)
            <input
              value={latex}
              maxLength={300}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(event) => { setLatex(event.target.value); setInsertNotice('') }}
            />
          </label>
          <button className="primary-button" onClick={insert} disabled={!preview?.image || inserted}>
            {inserted ? 'Agregada a la pizarra' : insertedKey === null ? 'Agregar a la pizarra' : 'Agregar corrección a la pizarra'}
          </button>
          {inserted && insertNotice && <p className="math-hint" role="status">{insertNotice}</p>}
        </>}
      </div>
      <p className="math-hint">Si eliges «La última fórmula escrita» se reconoce solo el grupo de trazos más reciente, para no mezclar fórmulas anteriores. Si es una fórmula se agregan solos la fórmula y su gráfica; si dibujaste un diagrama (ejes, rectas, curvas, figuras), se interpreta aunque esté imperfecto, se corrige, se explica y se agrega su gráfica junto a los trazos. Si algo no está bien, corrige el texto y pulsa «Agregar corrección a la pizarra». Los trazos originales no se modifican. El reconocimiento usa tu clave personal de Gemini (fórmulas y diagramas) o el modelo local si abres la pizarra desde tu computadora (solo fórmulas).</p>
      {preview?.error && current && !diagram && <p className="storage-error" role="alert">{preview.error}</p>}
      {error && <p className="storage-error" role="alert">{error}</p>}
    </section>
  )
}
