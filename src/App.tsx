import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine, ChevronLeft, ChevronRight, CircleHelp, Eraser,
  Hand, Minus, MousePointer2, PenLine, Plus, Redo2, RotateCcw, Sparkles, Trash2, Undo2,
} from 'lucide-react'
import { Board } from './canvas/Board'
import type { BoardHandle, Page, Stroke, Tool } from './canvas/types'
import { loadPages, savePages } from './services/storage'
import './App.css'

const MathPanel = lazy(() => import('./components/MathPanel').then((module) => ({ default: module.MathPanel })))
const makePage = (): Page => ({ id: crypto.randomUUID(), strokes: [] })
const colors = ['#25334f', '#3b69e6', '#e75d57', '#12a886', '#e1a632']

type History = { past: Stroke[][]; future: Stroke[][] }
const emptyHistory = (): History => ({ past: [], future: [] })

function App() {
  const [pages, setPages] = useState<Page[]>([])
  const [pageId, setPageId] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState('Cargando…')
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(colors[0])
  const [width, setWidth] = useState(3)
  const [penOnly, setPenOnly] = useState(false)
  const [lastPointer, setLastPointer] = useState('Aún no detectado')
  const [scale, setScale] = useState(1)
  const [grid, setGrid] = useState(true)
  const [histories, setHistories] = useState<Record<string, History>>({})
  const [help, setHelp] = useState(false)
  const [showMath, setShowMath] = useState(false)
  const boardRef = useRef<BoardHandle>(null)
  const saveQueue = useRef(Promise.resolve())
  const page = pages.find((item) => item.id === pageId)
  const pageIndex = pages.findIndex((item) => item.id === pageId)
  const history = histories[pageId] ?? emptyHistory()

  useEffect(() => {
    let active = true
    loadPages().then((saved) => {
      if (!active) return
      const restored = saved.length ? saved : [makePage()]
      setPages(restored)
      setPageId(restored[0].id)
      setLoaded(true)
    }).catch(() => {
      if (active) setSaveState('No se pudo abrir el almacenamiento local. Revisa los permisos del navegador.')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!loaded) return
    const timer = window.setTimeout(() => {
      setSaveState('Guardando…')
      saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
        await savePages(pages)
      })
      saveQueue.current.then(() => setSaveState('Guardado en este dispositivo'))
        .catch(() => setSaveState('No se pudo guardar. Comprueba el espacio y los permisos del navegador.'))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [pages, loaded])

  const commit = useCallback((strokes: Stroke[]) => {
    if (!page) return
    setHistories((previous) => ({
      ...previous,
      [page.id]: { past: [...(previous[page.id]?.past ?? []), page.strokes].slice(-50), future: [] },
    }))
    setPages((previous) => previous.map((item) => item.id === page.id ? { ...item, strokes } : item))
  }, [page])

  const undo = () => {
    if (!page || history.past.length === 0) return
    const previous = history.past[history.past.length - 1]
    setPages((items) => items.map((item) => item.id === page.id ? { ...item, strokes: previous } : item))
    setHistories((items) => ({ ...items, [page.id]: { past: history.past.slice(0, -1), future: [page.strokes, ...history.future] } }))
  }
  const redo = () => {
    if (!page || history.future.length === 0) return
    const [next, ...future] = history.future
    setPages((items) => items.map((item) => item.id === page.id ? { ...item, strokes: next } : item))
    setHistories((items) => ({ ...items, [page.id]: { past: [...history.past, page.strokes], future } }))
  }
  const addPage = () => {
    const next = makePage()
    setPages((items) => [...items, next])
    setPageId(next.id)
  }
  const removePage = () => {
    if (!page || !window.confirm('¿Eliminar esta página? No podrás recuperarla.')) return
    const remaining = pages.filter((item) => item.id !== page.id)
    if (!remaining.length) remaining.push(makePage())
    setPages(remaining)
    setPageId(remaining[Math.min(pageIndex, remaining.length - 1)].id)
    setHistories((items) => {
      const copy = { ...items }
      delete copy[page.id]
      return copy
    })
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-icon">M<span>∑</span></div><div><strong>MathTeacher <em>AI</em></strong><small>Tu espacio para enseñar</small></div></div>
        <div className="document-title"><span>MI PIZARRA</span><strong>Clase de matemáticas</strong></div>
        <div className="top-actions"><span className="save-status"><i />{saveState}</span><button className="icon-btn" onClick={() => setHelp(true)} aria-label="Ayuda"><CircleHelp size={20} /></button></div>
      </header>

      <main className="workspace">
        <aside className="sidebar">
          <div className="sidebar-heading">ESPACIO DE TRABAJO</div>
          <div className="workspace-card"><span className="workspace-icon">✳</span><div><strong>Pizarra principal</strong><small>Guardada en tu dispositivo</small></div></div>
          <div className="sidebar-heading pages-heading"><span>PÁGINAS</span><button className="icon-btn small" aria-label="Añadir página" onClick={addPage} disabled={!loaded}><Plus size={17} /></button></div>
          <div className="page-list">
            {pages.map((item, index) => <button key={item.id} className={`page-item ${item.id === pageId ? 'active' : ''}`} onClick={() => setPageId(item.id)}><span className="page-thumb"><PenLine size={17} /></span><span><strong>Página {index + 1}</strong><small>{item.strokes.length} trazos</small></span></button>)}
          </div>
          <div className="sidebar-bottom"><span className="status-dot" /> Funciona sin conexión <small>Los cambios se guardan en este dispositivo.</small></div>
        </aside>

        <section className="board-area" aria-label="Pizarra">
          <div className="board-header">
            <div><div className="breadcrumb">MI PIZARRA <span>/</span> PÁGINA {pageIndex + 1}</div><h1>Pizarra de clase <span>✦</span></h1><p>Un espacio para explicar, explorar y aprender.</p></div>
            <div className="header-buttons"><button className="primary-button math-open" onClick={() => setShowMath((open) => !open)} aria-expanded={showMath}><Sparkles size={17} /> Reconocer y graficar</button><button className="outline-button" aria-label="Exportar PNG" disabled={!page} onClick={() => boardRef.current?.exportPng()}><ArrowDownToLine size={17} /> <span>Exportar PNG</span></button><button className="icon-btn danger" disabled={!page} aria-label="Eliminar página" onClick={removePage}><Trash2 size={18} /></button></div>
          </div>
          {saveState.startsWith('No se pudo') && <p className="storage-error" role="alert">{saveState}</p>}
          <div className="board-frame">
            <div className="toolbar">
              <div className="tool-group">
                <button className={`tool ${tool === 'pen' ? 'selected' : ''}`} title="Escribir" aria-label="Escribir" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}><PenLine size={19} /></button>
                <button className={`tool ${tool === 'eraser' ? 'selected' : ''}`} title="Borrar trazos" aria-label="Borrar trazos" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}><Eraser size={19} /></button>
                <button className={`tool ${tool === 'select' ? 'selected' : ''}`} title="Seleccionar y mover trazo" aria-label="Seleccionar y mover trazo" aria-pressed={tool === 'select'} onClick={() => setTool('select')}><MousePointer2 size={19} /></button>
                <button className={`tool ${tool === 'pan' ? 'selected' : ''}`} title="Mover pizarra" aria-label="Mover pizarra" aria-pressed={tool === 'pan'} onClick={() => setTool('pan')}><Hand size={19} /></button>
              </div>
              <span className="divider" />
              <div className="tool-group colors">{colors.map((item) => <button key={item} className={`color ${color === item ? 'chosen' : ''}`} style={{ backgroundColor: item }} aria-label={`Color ${item}`} aria-pressed={color === item} onClick={() => { setColor(item); setTool('pen') }} />)}</div>
              <span className="divider" />
              <label className="size-control">Grosor <input aria-label="Grosor del lápiz" type="range" min="1" max="12" value={width} onChange={(event) => setWidth(Number(event.target.value))} /><span>{width}</span></label>
              <div className="toolbar-spacer" />
              <div className="tool-group"><button className="tool" aria-label="Deshacer" title="Deshacer" onClick={undo} disabled={!history.past.length}><Undo2 size={19} /></button><button className="tool" aria-label="Rehacer" title="Rehacer" onClick={redo} disabled={!history.future.length}><Redo2 size={19} /></button></div>
            </div>
            <div className="canvas-container">
              {page && <Board key={page.id} ref={boardRef} strokes={page.strokes} tool={tool} color={color} width={width} scale={scale} grid={grid} penOnly={penOnly} onCommit={commit} onPointerInfo={setLastPointer} />}
              {!loaded && <div className="loading-board">{saveState}</div>}
              <div className="canvas-hint">✦ &nbsp; Tu próxima gran idea comienza aquí</div>
              <div className="canvas-controls">
                <button aria-label="Alejar" onClick={() => setScale((n) => Math.max(.5, Math.round((n - .1) * 10) / 10))}><Minus size={16} /></button><span>{Math.round(scale * 100)}%</span><button aria-label="Acercar" onClick={() => setScale((n) => Math.min(3, Math.round((n + .1) * 10) / 10))}><Plus size={16} /></button><button aria-label="Restablecer vista" title="Restablecer vista" onClick={() => { setScale(1); boardRef.current?.resetView() }}><RotateCcw size={15} /></button>
              </div>
            </div>
            <div className="board-footer"><div className="page-nav"><button aria-label="Página anterior" disabled={pageIndex <= 0} onClick={() => setPageId(pages[pageIndex - 1].id)}><ChevronLeft size={17} /></button><span>Página {pageIndex + 1} de {pages.length}</span><button aria-label="Página siguiente" disabled={pageIndex >= pages.length - 1} onClick={() => setPageId(pages[pageIndex + 1].id)}><ChevronRight size={17} /></button><button className="add-page" onClick={addPage} disabled={!loaded}><Plus size={15} /> Añadir página</button></div><label className="check-label"><input type="checkbox" checked={grid} onChange={(event) => setGrid(event.target.checked)} /> Cuadrícula</label></div>
          </div>
          <div className="device-bar"><span><span className="status-dot" /> Entrada: {lastPointer}</span><label className="check-label"><input type="checkbox" checked={penOnly} onChange={(event) => setPenOnly(event.target.checked)} /> Solo lápiz (reduce contacto de palma)</label></div>
          {showMath && page && <Suspense fallback={<p className="math-loading">Cargando herramientas matemáticas…</p>}><MathPanel key={page.id} strokes={page.strokes} onClose={() => setShowMath(false)} /></Suspense>}
        </section>
      </main>
      {help && <div className="dialog-backdrop" onClick={() => setHelp(false)}><div className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}><h2 id="help-title">Cómo usar la pizarra</h2><p>Escribe con lápiz, dedo o ratón. Usa el borrador para quitar trazos completos y la flecha para moverlos. La mano desplaza la pizarra.</p><p>Activa «Solo lápiz» si tu dispositivo identifica el lápiz como tal; podrás seguir usando la mano para desplazar. La presión solo se usa cuando el dispositivo la proporciona.</p><p>Las páginas se guardan en este navegador. Borrar los datos del navegador también puede eliminarlas. Exporta una copia PNG cuando la necesites.</p><button className="primary-button" onClick={() => setHelp(false)}>Entendido</button></div></div>}
    </div>
  )
}

export default App
