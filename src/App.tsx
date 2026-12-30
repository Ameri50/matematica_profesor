import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDown, ArrowDownToLine, ArrowUp, ChevronLeft, ChevronRight, CircleHelp, Eraser, FileDown, FileUp,
  Hand, Maximize2, Minimize2, Minus, Moon, MousePointer2, PanelLeftClose, PanelLeftOpen, PenLine, Pencil, Plus, Redo2, RotateCcw, Scissors, Sparkles, Sun, Trash2, Undo2, ZoomIn, ZoomOut,
} from 'lucide-react'
import { Board } from './canvas/Board'
import type { BoardHandle, BoardImage, BoardStyle, Page, Stroke, Tool } from './canvas/types'
import { scaleGraphAroundCenter } from './canvas/graphTransform'
import { loadPages, savePages } from './services/storage'
import './App.css'

const loadMathPanel = () => import('./components/MathPanel')
const MathPanel = lazy(() => loadMathPanel().then((module) => ({ default: module.MathPanel })))
const makePage = (): Page => ({ id: crypto.randomUUID(), strokes: [] })
const colors = ['#25334f', '#3b69e6', '#e75d57', '#12a886', '#e1a632']
const boardStyles: { value: BoardStyle; label: string }[] = [
  { value: 'dots', label: 'Puntos' }, { value: 'grid', label: 'Cuadriculado' },
  { value: 'lines', label: 'Rayado' }, { value: 'blank', label: 'Blanco' },
  { value: 'paper', label: 'Papel crema' },
]

type Content = { strokes: Stroke[]; graphs: BoardImage[]; background?: BoardImage }
type History = { past: Content[]; future: Content[] }
type Theme = 'light' | 'dark'
const THEME_KEY = 'mathteacher-theme'
const emptyHistory = (): History => ({ past: [], future: [] })
const contentOf = (page: Page): Content => ({ strokes: page.strokes, graphs: page.graphs ?? [], background: page.background })
const fitBackgroundScale = (container: HTMLElement, background: BoardImage) =>
  Math.max(0.2, Math.min(1, (container.clientWidth - 20) / background.width))
const readTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function App() {
  const [pages, setPages] = useState<Page[]>([])
  const [pageId, setPageId] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState('Cargando…')
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(colors[0])
  const [width, setWidth] = useState(3)
  const penOnly = true
  const [lastPointer, setLastPointer] = useState('Aún no detectado')
  const [scale, setScale] = useState(1)
  const [histories, setHistories] = useState<Record<string, History>>({})
  const [help, setHelp] = useState(false)
  const [showMath, setShowMath] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const [insertNotice, setInsertNotice] = useState('')
  const [pdfExporting, setPdfExporting] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [editingPageId, setEditingPageId] = useState<string | null>(null)
  const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null)
  const [titleDraft, setTitleDraft] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 1024)
  const [theme, setTheme] = useState<Theme>(readTheme)
  const renameCancelled = useRef(false)
  const boardRef = useRef<BoardHandle>(null)
  const canvasContainerRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const saveQueue = useRef(Promise.resolve())
  const fittedScaleRef = useRef<number | null>(null)
  const scaleRef = useRef(1)
  const page = pages.find((item) => item.id === pageId)
  const pageIndex = pages.findIndex((item) => item.id === pageId)
  const history = histories[pageId] ?? emptyHistory()
  const selectedGraph = page?.graphs?.find((item) => item.id === selectedGraphId)
  const showGraphControls = !!selectedGraph && (tool === 'select' || tool === 'cut')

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

  useEffect(() => {
    if (!pageId) return
    const background = page?.background
    const container = canvasContainerRef.current
    if (background && container) {
      const next = fitBackgroundScale(container, background)
      fittedScaleRef.current = next
      setScale(next)
    } else {
      fittedScaleRef.current = null
      setScale(1)
    }
    setInsertNotice('')
  }, [pageId, page?.background])

  useEffect(() => { scaleRef.current = scale }, [scale])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#141d30' : '#496ce9')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // El tema sigue funcionando aunque el navegador no permita guardarlo.
    }
  }, [theme])

  useEffect(() => {
    // Precarga las herramientas matemáticas cuando el navegador está libre para que el panel abra al instante.
    const preload = () => { void loadMathPanel() }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = window.setTimeout(preload, 2000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const container = canvasContainerRef.current
    const background = page?.background
    if (!container || !background) return
    const observer = new ResizeObserver(() => {
      if (fittedScaleRef.current === null || scaleRef.current !== fittedScaleRef.current) return
      const next = fitBackgroundScale(container, background)
      fittedScaleRef.current = next
      setScale(next)
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [page?.background])

  const commit = useCallback((strokes: Stroke[], graphs: BoardImage[], background?: BoardImage) => {
    if (!page) return
    setHistories((previous) => ({
      ...previous,
      [page.id]: { past: [...(previous[page.id]?.past ?? []), contentOf(page)].slice(-50), future: [] },
    }))
    setPages((previous) => previous.map((item) => item.id === page.id
      ? { ...item, strokes, graphs, ...(background !== undefined ? { background } : {}) }
      : item))
  }, [page])

  const undo = () => {
    if (!page || history.past.length === 0) return
    const previous = history.past[history.past.length - 1]
    setPages((items) => items.map((item) => item.id === page.id ? { ...item, ...previous } : item))
    setHistories((items) => ({ ...items, [page.id]: { past: history.past.slice(0, -1), future: [contentOf(page), ...history.future] } }))
  }
  const redo = () => {
    if (!page || history.future.length === 0) return
    const [next, ...future] = history.future
    setPages((items) => items.map((item) => item.id === page.id ? { ...item, ...next } : item))
    setHistories((items) => ({ ...items, [page.id]: { past: [...history.past, contentOf(page)], future } }))
  }
  const isNarrow = () => window.matchMedia('(max-width: 1024px)').matches
  const choosePage = (id: string) => {
    setPageId(id)
    setSelectedGraphId(null)
    if (tool === 'cut' && !pages.find((item) => item.id === id)?.background) setTool('pen')
    if (isNarrow()) setSidebarOpen(false)
  }
  const addPage = () => {
    const next = makePage()
    setPages((items) => [...items, next])
    setPageId(next.id)
    setSelectedGraphId(null)
    if (tool === 'cut') setTool('pen')
    if (isNarrow()) setSidebarOpen(false)
  }
  const removePage = () => {
    if (!page || !window.confirm('¿Eliminar esta página? No podrás recuperarla.')) return
    const remaining = pages.filter((item) => item.id !== page.id)
    if (!remaining.length) remaining.push(makePage())
    const next = remaining[Math.min(pageIndex, remaining.length - 1)]
    setPages(remaining)
    setPageId(next.id)
    setSelectedGraphId(null)
    if (tool === 'cut' && !next.background) setTool('pen')
    setHistories((items) => {
      const copy = { ...items }
      delete copy[page.id]
      return copy
    })
  }
  const startRename = () => {
    if (!page) return
    renameCancelled.current = false
    setTitleDraft(page.title ?? '')
    setEditingPageId(page.id)
  }
  const finishRename = () => {
    if (editingPageId === null) return
    const id = editingPageId
    setEditingPageId(null)
    if (renameCancelled.current) {
      renameCancelled.current = false
      return
    }
    const title = titleDraft.trim()
    setPages((items) => items.map((item) => item.id === id ? { ...item, title: title || undefined } : item))
  }
  const clearAllPages = () => {
    if (!loaded || !window.confirm('¿Borrar todas las páginas y su contenido? No se podrá recuperar.')) return
    const fresh = makePage()
    setPages([fresh])
    setPageId(fresh.id)
    setSelectedGraphId(null)
    setHistories({})
    setEditingPageId(null)
    setTool('pen')
    setShowMath(false)
    setExpanded(false)
    setImportNotice('')
    setInsertNotice('')
    setImportError('')
    setPdfError('')
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }

  const insertMath = (images: Array<{ src: string; width: number; height: number }>, anchor?: Stroke[]) => {
    if (!page || !boardRef.current) return
    const positions = boardRef.current.insertPositions(images.map((image) => ({ width: image.width, height: image.height })), anchor)
    const graphs = images.map((image, index) => {
      const position = positions[index]
      return { id: crypto.randomUUID(), src: image.src, x: position.x, y: position.y, width: position.width, height: position.height }
    })
    commit(page.strokes, [...(page.graphs ?? []), ...graphs])
    setInsertNotice(positions.every((position) => position.visible) ? '' : 'El resultado se agregó junto a la escritura, fuera de la vista. Usa la mano o aleja la pizarra para verlo.')
  }

  const scaleSelectedGraph = (factor: number) => {
    if (!page || !selectedGraph) return
    commit(page.strokes, (page.graphs ?? []).map((graph) => graph.id === selectedGraph.id ? scaleGraphAroundCenter(graph, factor) : graph))
  }

  const moveSelectedGraph = (direction: -1 | 1) => {
    if (!page || !selectedGraph) return
    const step = 60 / Math.max(0.2, scale)
    commit(page.strokes, (page.graphs ?? []).map((graph) => graph.id === selectedGraph.id ? { ...graph, y: graph.y + direction * step } : graph))
  }

  const loadImportDocument = () => import('./services/importDocument')

  const openImportPicker = () => {
    if (!loaded || importing) return
    // Empieza a cargar el módulo mientras el usuario elige el archivo.
    void loadImportDocument().catch(() => {})
    fileRef.current?.click()
  }

  const importFile = async (file: File) => {
    setImportError('')
    setImportNotice('')
    setImporting(true)
    try {
      const { importDocument } = await loadImportDocument()
      const imported = await importDocument(file, (done, total) => setImportNotice(`Importando página ${done} de ${total}…`))
      setPages((items) => [...items, ...imported])
      setPageId(imported[0].id)
      setImportNotice('')
      const moveHint = 'Para mover un ejercicio, pulsa «Mover ejercicio» y rodéalo con el lápiz o el dedo.'
      if (/\.docx$/i.test(file.name)) setImportNotice(`Word se convierte a páginas de imagen: el diseño y algunas fórmulas u objetos pueden cambiar o no aparecer. Comprueba el documento original. ${moveHint}`)
      else setImportNotice(`Página importada. ${moveHint}`)
      setShowMath(false)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : ''
      setImportError(/dynamically imported module|module script failed|error loading dynamically imported module|NetworkError|Failed to fetch/i.test(message)
        ? 'No se pudo cargar el lector de PDF y Word. Comprueba tu conexión a Internet e inténtalo de nuevo.'
        : reason instanceof Error ? `No se pudo importar el archivo: ${reason.message}` : 'No se pudo importar el archivo.')
    } finally {
      setImporting(false)
    }
  }

  const exportPdf = async () => {
    setPdfError('')
    setPdfExporting(true)
    try {
      const { exportPagesToPdf } = await import('./canvas/exportPdf')
      await exportPagesToPdf(pages)
    } catch (reason) {
      setPdfError(reason instanceof Error ? `No se pudo exportar el PDF: ${reason.message}` : 'No se pudo exportar el PDF.')
    } finally {
      setPdfExporting(false)
    }
  }

  useEffect(() => {
    if (!expanded) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])

  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setExpanded(false) }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleExpanded = () => {
    const next = !expanded
    setExpanded(next)
    if (next) {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => {})
      }
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-icon">M<span>∑</span></div><div><strong>MathTeacher <em>AI</em></strong><small>Tu espacio para enseñar</small></div></div>
        <div className="document-title"><span>MI PIZARRA</span><strong>Clase de matemáticas</strong></div>
        <div className="top-actions"><span className="save-status"><i /><span className="save-status-text">{saveState}</span></span><span className="topbar-divider" aria-hidden="true" /><button className="icon-btn" aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'} aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button><button className="icon-btn" onClick={() => setHelp(true)} aria-label="Ayuda" title="Ayuda"><CircleHelp size={20} /></button></div>
      </header>

      <input ref={fileRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importFile(file) }} />
      <main className="workspace">
        {sidebarOpen && <button className="sidebar-backdrop" aria-label="Cerrar espacio de trabajo" onClick={() => setSidebarOpen(false)} />}
        {sidebarOpen && <aside className="sidebar">
          <div className="sidebar-heading sidebar-top">
            <span>ESPACIO DE TRABAJO</span>
            <button className="icon-btn small" aria-label="Ocultar espacio de trabajo" title="Ocultar espacio de trabajo" onClick={() => setSidebarOpen(false)}><PanelLeftClose size={16} /></button>
          </div>
          <div className="workspace-card"><span className="workspace-icon">✳</span><div><strong>Pizarra principal</strong><small>Guardada en tu dispositivo</small></div></div>
          <div className="sidebar-heading pages-heading">
            <span>PÁGINAS</span>
            <div className="pages-actions">
              <button className="icon-btn small" aria-label="Editar nombre de la página" title="Editar nombre de la página" onClick={startRename} disabled={!page}><Pencil size={15} /></button>
              <button className="icon-btn small danger" aria-label="Borrar todas las páginas" title="Borrar todas las páginas" onClick={clearAllPages} disabled={!loaded}><Trash2 size={15} /></button>
              <button className="icon-btn small" aria-label="Añadir página" title="Añadir página" onClick={addPage} disabled={!loaded}><Plus size={17} /></button>
            </div>
          </div>
          <div className="page-list">
            {pages.map((item, index) => editingPageId === item.id
              ? <div key={item.id} className="page-item active page-item-editing">
                <span className="page-thumb"><PenLine size={17} /></span>
                <span className="page-item-text">
                  <strong>Página {index + 1}</strong>
                  <input
                    className="page-title-input"
                    autoFocus
                    maxLength={60}
                    placeholder="Nombre de la página"
                    value={titleDraft}
                    onChange={(event) => setTitleDraft(event.target.value)}
                    onBlur={finishRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { renameCancelled.current = false; event.currentTarget.blur() }
                      else if (event.key === 'Escape') { renameCancelled.current = true; event.currentTarget.blur() }
                    }}
                  />
                </span>
              </div>
              : <button key={item.id} className={`page-item ${item.id === pageId ? 'active' : ''}`} onClick={() => choosePage(item.id)}><span className="page-thumb"><PenLine size={17} /></span><span className="page-item-text"><strong>Página {index + 1}</strong><small>{item.title ?? `${item.strokes.length} trazos`}</small></span></button>)}
          </div>
          <div className="sidebar-bottom"><span className="status-dot" /> Funciona sin conexión <small>Los cambios se guardan en este dispositivo.</small></div>
        </aside>}

        <section className={`board-area ${expanded ? 'board-expanded' : ''}`} aria-label="Pizarra">
          <div className="board-header">
            <div className="board-header-left">
              {!sidebarOpen && <button className="outline-button sidebar-toggle" aria-label="Mostrar espacio de trabajo" title="Mostrar páginas" onClick={() => setSidebarOpen(true)}><PanelLeftOpen size={17} /><span>Páginas</span></button>}
              <div><div className="breadcrumb">MI PIZARRA <span>/</span> PÁGINA {pageIndex + 1}</div><h1>Pizarra de clase <span>✦</span></h1><p>Un espacio para explicar, explorar y aprender.</p></div>
            </div>
            <div className="header-buttons">
              <button className="primary-button math-open" onClick={() => setShowMath((open) => !open)} aria-expanded={showMath}><Sparkles size={17} /> Reconocer y graficar</button>
              <div className="action-cluster">
                <button className="cluster-btn" aria-label="Importar PDF o Word" title="Importar PDF o Word" disabled={!loaded || importing} onClick={openImportPicker}><FileUp size={16} /><span>{importing ? 'Importando…' : 'Importar PDF o Word'}</span></button>
                <button className="cluster-btn" aria-label="Exportar PDF" title="Exportar todas las páginas en PDF" disabled={!loaded || !pages.length || pdfExporting} onClick={() => void exportPdf()}><FileDown size={16} /><span>{pdfExporting ? 'Generando PDF…' : 'Exportar PDF'}</span></button>
                <button className="cluster-btn" aria-label="Exportar PNG" title="Exportar la vista actual en PNG" disabled={!page} onClick={() => boardRef.current?.exportPng()}><ArrowDownToLine size={16} /><span>Exportar PNG</span></button>
              </div>
              <div className="action-cluster">
                <button className="cluster-btn" aria-label={expanded ? 'Reducir pizarra' : 'Agrandar pizarra'} title={expanded ? 'Reducir pizarra' : 'Agrandar pizarra'} onClick={toggleExpanded}>{expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span>{expanded ? 'Reducir' : 'Agrandar'}</span></button>
                <button className="cluster-btn danger" disabled={!page} aria-label="Eliminar página" title="Eliminar página" onClick={removePage}><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
          {saveState.startsWith('No se pudo') && <p className="storage-error" role="alert">{saveState}</p>}
          {importError && <p className="storage-error" role="alert">{importError}</p>}
          {pdfError && <p className="storage-error" role="alert">{pdfError}</p>}
          {importNotice && <p className="import-notice" role="status">{importNotice}</p>}
          <div className="board-frame">
            <div className="toolbar">
              <div className="tool-group">
                <button className={`tool ${tool === 'pen' ? 'selected' : ''}`} title="Escribir" aria-label="Escribir" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}><PenLine size={19} /></button>
                <button className={`tool ${tool === 'eraser' ? 'selected' : ''}`} title="Borrar trazos o resultados" aria-label="Borrar trazos o resultados" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}><Eraser size={19} /></button>
                <button className={`tool ${tool === 'select' ? 'selected' : ''}`} title="Seleccionar y mover trazos o resultados" aria-label="Seleccionar y mover trazos o resultados" aria-pressed={tool === 'select'} onClick={() => setTool('select')}><MousePointer2 size={19} /></button>
                <button className={`tool ${tool === 'pan' ? 'selected' : ''}`} title="Mover pizarra" aria-label="Mover pizarra" aria-pressed={tool === 'pan'} onClick={() => setTool('pan')}><Hand size={19} /></button>
                {page?.background && <button className={`tool cut-tool ${tool === 'cut' ? 'selected' : ''}`} title="Mover ejercicio del PDF o Word" aria-label="Mover ejercicio del PDF o Word" aria-pressed={tool === 'cut'} onClick={() => { setImportNotice(''); setTool(tool === 'cut' ? 'pen' : 'cut') }}><Scissors size={18} /><span>Mover ejercicio</span></button>}
              </div>
              <span className="divider" />
              <div className="tool-group colors">{colors.map((item) => <button key={item} className={`color ${color === item ? 'chosen' : ''}`} style={{ backgroundColor: item }} aria-label={`Color ${item}`} aria-pressed={color === item} onClick={() => { setColor(item); setTool('pen') }} />)}</div>
              <span className="divider" />
              <label className="size-control"><span>Grosor</span> <input aria-label="Grosor del lápiz" type="range" min="1" max="12" value={width} onChange={(event) => setWidth(Number(event.target.value))} /><span>{width}</span></label>
              <div className="toolbar-spacer" />
              <div className="tool-group"><button className="tool" aria-label="Deshacer" title="Deshacer" onClick={undo} disabled={!history.past.length}><Undo2 size={19} /></button><button className="tool" aria-label="Rehacer" title="Rehacer" onClick={redo} disabled={!history.future.length}><Redo2 size={19} /></button></div>
            </div>
            {showMath && page && <Suspense fallback={<p className="math-loading">Cargando herramientas matemáticas…</p>}><MathPanel key={page.id} strokes={page.strokes} onClose={() => setShowMath(false)} onInsert={insertMath} /></Suspense>}
            {tool === 'cut' && page?.background && <p className="cut-hint" role="status">Rodea un ejercicio con el lápiz o el dedo para recortarlo; después arrástralo con el mismo dedo. Con dos dedos desplazas la página. Usa los botones debajo del recorte o el círculo de la esquina para agrandarlo o achicarlo.</p>}
            {insertNotice && <p className="insert-notice" role="status">{insertNotice}</p>}
            <div className="canvas-container" ref={canvasContainerRef}>
              {page && <Board key={page.id} ref={boardRef} strokes={page.strokes} graphs={page.graphs ?? []} background={page.background} tool={tool} color={color} width={width} scale={scale} style={page.style ?? 'dots'} penOnly={penOnly} onCommit={commit} onSelectGraph={setSelectedGraphId} onPointerInfo={setLastPointer} />}
              {!loaded && <div className="loading-board">{saveState}</div>}
              {page && !page.background && !page.strokes.length && !page.graphs?.length && <div className="canvas-hint">✦ &nbsp; Tu próxima gran idea comienza aquí</div>}
              <div className="canvas-controls">
                <button aria-label="Alejar" onClick={() => { fittedScaleRef.current = null; setScale((n) => Math.max(.2, Math.round((n - .1) * 10) / 10)) }}><Minus size={16} /></button><span>{Math.round(scale * 100)}%</span><button aria-label="Acercar" onClick={() => { fittedScaleRef.current = null; setScale((n) => Math.min(3, Math.round((n + .1) * 10) / 10)) }}><Plus size={16} /></button><button aria-label="Restablecer vista" title="Restablecer vista" onClick={() => { boardRef.current?.resetView(); const background = page?.background; const container = canvasContainerRef.current; if (background && container) { const next = fitBackgroundScale(container, background); fittedScaleRef.current = next; setScale(next) } else { fittedScaleRef.current = null; setScale(1) } }}><RotateCcw size={15} /></button>
              </div>
              {showGraphControls && <div className="selection-controls" role="group" aria-label="Cambiar tamaño o mover la imagen">
                <button aria-label="Achicar imagen" title="Achicar imagen" onClick={() => scaleSelectedGraph(1 / 1.2)}><ZoomOut size={16} /><span>Achicar</span></button>
                <button aria-label="Agrandar imagen" title="Agrandar imagen" onClick={() => scaleSelectedGraph(1.2)}><ZoomIn size={16} /><span>Agrandar</span></button>
                <i aria-hidden="true" />
                <button aria-label="Subir imagen" title="Subir imagen" onClick={() => moveSelectedGraph(-1)}><ArrowUp size={16} /></button>
                <button aria-label="Bajar imagen" title="Bajar imagen" onClick={() => moveSelectedGraph(1)}><ArrowDown size={16} /></button>
              </div>}
              {expanded && <div className="expanded-float">
                <button className={`float-btn ${showMath ? 'active' : ''}`} aria-pressed={showMath} onClick={() => setShowMath((open) => !open)}><Sparkles size={15} /><span>Reconocer</span></button>
                <button className="float-btn" aria-label="Importar PDF o Word" title="Importar PDF o Word" disabled={!loaded || importing} onClick={openImportPicker}><FileUp size={15} /><span>{importing ? 'Importando…' : 'Importar'}</span></button>
                <button className="float-btn" onClick={toggleExpanded}><Minimize2 size={15} /><span>Reducir</span></button>
              </div>}
            </div>
            <div className="board-footer"><div className="page-nav"><button aria-label="Página anterior" disabled={pageIndex <= 0} onClick={() => setPageId(pages[pageIndex - 1].id)}><ChevronLeft size={17} /></button><span>Página {pageIndex + 1} de {pages.length}</span><button aria-label="Página siguiente" disabled={pageIndex >= pages.length - 1} onClick={() => setPageId(pages[pageIndex + 1].id)}><ChevronRight size={17} /></button><button className="add-page" onClick={addPage} disabled={!loaded}><Plus size={15} /> Añadir página</button></div><label className="board-style-label"><span>Estilo de pizarra</span> <select aria-label="Estilo de pizarra" value={page?.style ?? 'dots'} disabled={!page} onChange={(event) => { const style = boardStyles.find((item) => item.value === event.target.value)?.value; if (style) setPages((items) => items.map((item) => item.id === pageId ? { ...item, style } : item)) }}>{boardStyles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div>
          </div>
          <div className="device-bar"><span><span className="status-dot" /> Entrada: {lastPointer}</span><span>Lápiz escribe · dedo desplaza la pizarra</span></div>
        </section>
      </main>
      {help && <div className="dialog-backdrop" onClick={() => setHelp(false)}><div className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}><h2 id="help-title">Cómo usar la pizarra</h2><p>Escribe únicamente con el lápiz. Usa el borrador para quitar trazos completos y la herramienta de selección para moverlos. La mano o el dedo desplazan la pizarra; en páginas importadas (PDF o Word) la página se ajusta al ancho y se recorre deslizando el dedo.</p><p>La presión solo se usa cuando el dispositivo la proporciona. El botón de luna o sol en la barra superior cambia entre modo claro y oscuro.</p><p>Las páginas se guardan en este navegador. Borrar los datos del navegador también puede eliminarlas. Exporta una copia PNG cuando la necesites.</p><button className="primary-button" onClick={() => setHelp(false)}>Entendido</button></div></div>}
    </div>
  )
}

export default App
