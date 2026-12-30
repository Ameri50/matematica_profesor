import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { BoardHandle, BoardImage, BoardStyle, Point, Stroke, Tool } from './types'
import { drawStroke } from './draw'
import { placeBesideStrokes } from './placement'
import { clampCrop, cutExercise } from './cropExercise'
import { resizeFromCorner } from './graphTransform'

type Props = {
  strokes: Stroke[]
  graphs: BoardImage[]
  background?: BoardImage
  tool: Tool
  color: string
  width: number
  scale: number
  style: BoardStyle
  penOnly: boolean
  onCommit: (strokes: Stroke[], graphs: BoardImage[], background?: BoardImage) => void
  onSelectGraph?: (id: string | null) => void
  onPointerInfo: (text: string) => void
}

type Gesture = {
  id: number
  mode: Tool
  start: Point
  last: Point
  lastClient: { x: number; y: number }
  touch?: boolean
  startOffset: { x: number; y: number }
  stroke?: Stroke
  selectedId?: string
  selectedGraphId?: string
  resizing?: boolean
  cropEnd?: Point
  original: Stroke[]
  current: Stroke[]
  originalGraphs: BoardImage[]
  currentGraphs: BoardImage[]
}

type MultiPan = {
  pointers: Map<number, { x: number; y: number }>
  mid: { x: number; y: number }
  startOffset: { x: number; y: number }
}

function midpoint(pointers: Map<number, { x: number; y: number }>): { x: number; y: number } {
  let x = 0
  let y = 0
  for (const point of pointers.values()) { x += point.x; y += point.y }
  const count = pointers.size || 1
  return { x: x / count, y: y / count }
}

function placeSelectionControls(canvas: HTMLCanvasElement, selected: BoardImage, offset: { x: number; y: number }, scale: number, width: number, height: number) {
  const bar = canvas.parentElement?.querySelector<HTMLElement>('.selection-controls')
  if (!bar) return
  const barWidth = bar.offsetWidth
  const barHeight = bar.offsetHeight
  if (!barWidth || !barHeight) return
  const gap = 10
  let left = offset.x + (selected.x + selected.width / 2) * scale - barWidth / 2
  let top = offset.y + (selected.y + selected.height) * scale + gap
  left = Math.max(8, Math.min(width - barWidth - 8, left))
  if (top + barHeight > height - 8) top = offset.y + selected.y * scale - barHeight - gap
  top = Math.max(8, Math.min(height - barHeight - 8, top))
  bar.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  bar.style.visibility = 'visible'
}

function distance(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy)
}

function hit(stroke: Stroke, point: Point, radius: number) {
  return stroke.points.some((p, index) => distance(point, stroke.points[index - 1] ?? p, p) <= radius + stroke.width / 2)
}

function drawBackground(ctx: CanvasRenderingContext2D, style: BoardStyle, width: number, height: number, offset: { x: number; y: number }, scale: number) {
  ctx.fillStyle = style === 'paper' ? '#fffaf0' : '#fff'
  ctx.fillRect(0, 0, width, height)
  if (style === 'blank' || style === 'paper') return
  const step = 24 * scale
  const startX = ((offset.x % step) + step) % step
  const startY = ((offset.y % step) + step) % step
  ctx.strokeStyle = '#dce3f0'
  ctx.fillStyle = '#dce3f0'
  ctx.lineWidth = 1
  ctx.beginPath()
  if (style === 'dots') {
    for (let x = startX; x < width; x += step) {
      for (let y = startY; y < height; y += step) {
        ctx.moveTo(x + 1, y); ctx.arc(x, y, 1, 0, Math.PI * 2)
      }
    }
    ctx.fill()
  } else {
    for (let y = startY; y < height; y += step) { ctx.moveTo(0, y); ctx.lineTo(width, y) }
    if (style === 'grid') {
      for (let x = startX; x < width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, height) }
    }
    ctx.stroke()
  }
}

type LayerKey = {
  pixelWidth: number
  pixelHeight: number
  ratio: number
  offsetX: number
  offsetY: number
  scale: number
  style: BoardStyle
  strokes: Stroke[]
  graphs: BoardImage[]
  background?: BoardImage
  imageVersion: number
}

function sameLayer(a: LayerKey, b: LayerKey) {
  return a.pixelWidth === b.pixelWidth && a.pixelHeight === b.pixelHeight && a.ratio === b.ratio &&
    a.offsetX === b.offsetX && a.offsetY === b.offsetY && a.scale === b.scale &&
    a.style === b.style && a.strokes === b.strokes && a.graphs === b.graphs &&
    a.background === b.background && a.imageVersion === b.imageVersion
}

export const Board = memo(forwardRef<BoardHandle, Props>(function Board(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const propsRef = useRef(props)
  const gestureRef = useRef<Gesture | null>(null)
  const panRef = useRef<MultiPan | null>(null)
  const offsetRef = useRef({ x: 0, y: 0 })
  const frameRef = useRef(0)
  const imagesRef = useRef(new Map<string, HTMLImageElement>())
  const imageVersionRef = useRef(0)
  const layerRef = useRef<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; key: LayerKey } | null>(null)
  const selectedGraphRef = useRef<string | null>(null)
  const suppressSelectionRef = useRef(false)
  useLayoutEffect(() => { propsRef.current = props }, [props])

  const render = useCallback(() => {
    frameRef.current = 0
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = window.devicePixelRatio || 1
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const pixelWidth = Math.round(width * ratio)
    const pixelHeight = Math.round(height * ratio)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const p = propsRef.current
    const gesture = gestureRef.current
    const offset = offsetRef.current
    const graphs = gesture ? gesture.currentGraphs : p.graphs
    const strokes = gesture ? gesture.current : p.strokes
    const key: LayerKey = {
      pixelWidth, pixelHeight, ratio, offsetX: offset.x, offsetY: offset.y, scale: p.scale,
      style: p.style, strokes, graphs, background: p.background, imageVersion: imageVersionRef.current,
    }
    let layer = layerRef.current
    // La capa estática (fondo, cuadrícula, imágenes y trazos ya confirmados) solo se redibuja
    // cuando cambia algo; mientras se escribe se reutiliza y encima solo se dibuja el trazo activo.
    if (!layer || !sameLayer(layer.key, key)) {
      if (!layer) {
        const layerCanvas = document.createElement('canvas')
        const layerContext = layerCanvas.getContext('2d')
        if (!layerContext) return
        layer = { canvas: layerCanvas, ctx: layerContext, key }
        layerRef.current = layer
      } else {
        layer.key = key
      }
      if (layer.canvas.width !== pixelWidth || layer.canvas.height !== pixelHeight) {
        layer.canvas.width = pixelWidth
        layer.canvas.height = pixelHeight
      }
      const lctx = layer.ctx
      lctx.setTransform(1, 0, 0, 1, 0, 0)
      lctx.clearRect(0, 0, pixelWidth, pixelHeight)
      lctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      drawBackground(lctx, p.style, width, height, offset, p.scale)
      lctx.translate(offset.x, offset.y)
      lctx.scale(p.scale, p.scale)
      const drawImage = (image: BoardImage) => {
        const source = imagesRef.current.get(image.src)
        if (source?.complete && source.naturalWidth) lctx.drawImage(source, image.x, image.y, image.width, image.height)
      }
      if (p.background) drawImage(p.background)
      graphs.forEach(drawImage)
      strokes.forEach((stroke) => drawStroke(lctx, stroke))
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, pixelWidth, pixelHeight)
    ctx.drawImage(layer.canvas, 0, 0)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.translate(offset.x, offset.y)
    ctx.scale(p.scale, p.scale)
    if (gesture?.stroke) drawStroke(ctx, gesture.stroke)
    const cropPreview = gesture?.mode === 'cut' && !!gesture.cropEnd && !gesture.selectedGraphId && p.background
    if (cropPreview && gesture?.cropEnd && p.background) {
      const rect = clampCrop(gesture.start, gesture.cropEnd, p.background)
      if (rect) {
        ctx.fillStyle = 'rgba(73, 108, 233, 0.12)'
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
        ctx.strokeStyle = '#496ce9'
        ctx.lineWidth = 2 / p.scale
        ctx.setLineDash([6 / p.scale, 4 / p.scale])
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height)
        ctx.setLineDash([])
      }
    }
    const selected = graphs.find((graph) => graph.id === selectedGraphRef.current)
    if (selected && (p.tool === 'select' || p.tool === 'cut') && !suppressSelectionRef.current && !cropPreview) {
      ctx.strokeStyle = '#496ce9'
      ctx.lineWidth = 2 / p.scale
      ctx.setLineDash([6 / p.scale, 4 / p.scale])
      ctx.strokeRect(selected.x, selected.y, selected.width, selected.height)
      ctx.setLineDash([])
      const radius = 10 / p.scale
      ctx.beginPath()
      ctx.arc(selected.x + selected.width, selected.y + selected.height, radius, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.lineWidth = 2 / p.scale
      ctx.strokeStyle = '#496ce9'
      ctx.stroke()
      placeSelectionControls(canvas, selected, offset, p.scale, width, height)
    } else {
      const bar = canvas.parentElement?.querySelector<HTMLElement>('.selection-controls')
      if (bar) bar.style.visibility = 'hidden'
    }
  }, [])

  const schedule = useCallback(() => {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(render)
  }, [render])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(schedule)
    observer.observe(canvas)
    schedule()
    return () => { observer.disconnect(); cancelAnimationFrame(frameRef.current); frameRef.current = 0 }
  }, [schedule])

  useEffect(() => {
    const sources = [...props.graphs, ...(props.background ? [props.background] : [])].map((image) => image.src)
    const required = new Set(sources)
    for (const key of imagesRef.current.keys()) {
      if (!required.has(key)) imagesRef.current.delete(key)
    }
    for (const source of required) {
      if (!imagesRef.current.has(source)) {
        const image = new Image()
        image.onload = () => { imageVersionRef.current += 1; schedule() }
        image.onerror = () => window.alert('No se pudo mostrar una imagen guardada en la pizarra.')
        image.src = source
        imagesRef.current.set(source, image)
      }
    }
    schedule()
  }, [props.graphs, props.background, schedule])

  useEffect(() => { schedule() }, [props.strokes, props.scale, props.style, props.tool, schedule])

  useImperativeHandle(ref, () => ({
    resetView: () => { offsetRef.current = { x: 0, y: 0 }; schedule() },
    insertPosition: (size) => {
      const canvas = canvasRef.current
      const scale = propsRef.current.scale
      return placeBesideStrokes(propsRef.current.strokes, propsRef.current.graphs, {
        x: -offsetRef.current.x / scale, y: -offsetRef.current.y / scale,
        width: (canvas?.clientWidth ?? 800) / scale, height: (canvas?.clientHeight ?? 600) / scale,
      }, size)
    },
    insertPositions: (sizes, anchor) => {
      const canvas = canvasRef.current
      const scale = propsRef.current.scale
      const viewport = {
        x: -offsetRef.current.x / scale, y: -offsetRef.current.y / scale,
        width: (canvas?.clientWidth ?? 800) / scale, height: (canvas?.clientHeight ?? 600) / scale,
      }
      const images = propsRef.current.graphs.map((image) => ({ ...image }))
      const strokes = anchor?.length ? anchor : propsRef.current.strokes
      return sizes.map((size) => {
        const position = placeBesideStrokes(strokes, images, viewport, size)
        images.push({ id: crypto.randomUUID(), src: '', x: position.x, y: position.y, width: size.width, height: size.height })
        return position
      })
    },
    exportPng: () => {
      const { background, graphs } = propsRef.current
      const images = [...graphs, ...(background ? [background] : [])]
      if (images.some(({ src }) => {
        const image = imagesRef.current.get(src)
        return !image?.complete || !image.naturalWidth
      })) {
        window.alert('Espera a que se carguen las imágenes de la pizarra antes de exportar.')
        return
      }
      suppressSelectionRef.current = true
      render()
      suppressSelectionRef.current = false
      const source = canvasRef.current
      if (!source) return
      const output = document.createElement('canvas')
      output.width = source.width
      output.height = source.height
      const ctx = output.getContext('2d')
      if (!ctx) { window.alert('No se pudo exportar la pizarra.'); return }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, output.width, output.height)
      ctx.drawImage(source, 0, 0)
      schedule()
      output.toBlob((blob) => {
        if (!blob) { window.alert('No se pudo exportar la pizarra.'); return }
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'pizarra-mathteacher.png'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }, 'image/png')
    },
  }), [render, schedule])

  const pointFor = (event: PointerEvent | ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget instanceof HTMLCanvasElement
      ? event.currentTarget.getBoundingClientRect()
      : canvasRef.current!.getBoundingClientRect()
    const pressure = event.pointerType === 'pen' && event.pressure > 0 && event.pressure !== 0.5
      ? Math.max(0.2, event.pressure * 2) : 1
    return { x: (event.clientX - rect.left - offsetRef.current.x) / propsRef.current.scale, y: (event.clientY - rect.top - offsetRef.current.y) / propsRef.current.scale, pressure }
  }

  const updateSelection = (id: string | null) => {
    if (selectedGraphRef.current === id) return
    selectedGraphRef.current = id
    propsRef.current.onSelectGraph?.(id)
  }

  const pointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const activePan = panRef.current
    if (activePan) {
      if (event.pointerType === 'touch') {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        activePan.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
        activePan.mid = midpoint(activePan.pointers)
        activePan.startOffset = { ...offsetRef.current }
      }
      return
    }
    const activeGesture = gestureRef.current
    if (activeGesture?.touch && event.pointerType === 'touch') {
      // Un segundo dedo cancela el recorte o movimiento en curso y desplaza la pizarra.
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      gestureRef.current = null
      const pointers = new Map<number, { x: number; y: number }>([[activeGesture.id, activeGesture.lastClient], [event.pointerId, { x: event.clientX, y: event.clientY }]])
      panRef.current = { pointers, mid: midpoint(pointers), startOffset: { ...offsetRef.current } }
      schedule()
      return
    }
    if (activeGesture || (event.pointerType === 'mouse' && event.button !== 0)) return
    const { tool, penOnly, strokes, graphs, color, width, scale, onPointerInfo } = propsRef.current
    const kind = event.pointerType === 'pen' ? 'Lápiz' : event.pointerType === 'touch' ? 'Dedo' : 'Ratón'
    onPointerInfo(`${kind}${event.pointerType === 'pen' && event.pressure > 0 && event.pressure !== 0.5 ? ' · presión detectada' : ''}`)
    const point = pointFor(event)
    const graphAtPoint = [...graphs].reverse().find((graph) => point.x >= graph.x && point.x <= graph.x + graph.width && point.y >= graph.y && point.y <= graph.y + graph.height)
    const previous = (tool === 'select' || tool === 'cut') && selectedGraphRef.current
      ? graphs.find((graph) => graph.id === selectedGraphRef.current)
      : undefined
    const onHandle = !!previous && Math.hypot(point.x - (previous.x + previous.width), point.y - (previous.y + previous.height)) <= 18 / scale
    const touchTool = tool === 'pan' || tool === 'cut'
    const fingerOnGraph = penOnly && event.pointerType === 'touch' && tool === 'select' && (!!graphAtPoint || onHandle)
    const fingerPan = penOnly && event.pointerType === 'touch' && !touchTool && !fingerOnGraph
    if (penOnly && event.pointerType !== 'pen' && !touchTool && !fingerPan && !fingerOnGraph) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const mode: Tool = fingerPan ? 'pan' : tool
    const gesture: Gesture = { id: event.pointerId, mode, start: point, last: point, lastClient: { x: event.clientX, y: event.clientY }, touch: event.pointerType === 'touch', startOffset: { ...offsetRef.current }, original: strokes, current: strokes, originalGraphs: graphs, currentGraphs: graphs }
    const startingCrop = mode === 'cut' && !graphAtPoint
    if (!onHandle && !startingCrop) updateSelection(null)
    if (mode === 'pen') gesture.stroke = { id: crypto.randomUUID(), color, width, points: [point] }
    if (mode === 'eraser') {
      gesture.current = strokes.filter((stroke) => !hit(stroke, point, 12 / scale))
      if (gesture.current.length === strokes.length && graphAtPoint) gesture.currentGraphs = graphs.filter((graph) => graph.id !== graphAtPoint.id)
    }
    if (onHandle && previous) {
      gesture.selectedGraphId = previous.id
      gesture.resizing = true
      updateSelection(previous.id)
    } else if (mode === 'select') {
      gesture.selectedId = [...strokes].reverse().find((stroke) => hit(stroke, point, 12 / scale))?.id
      if (graphAtPoint && (fingerOnGraph || !gesture.selectedId)) {
        gesture.selectedId = undefined
        gesture.selectedGraphId = graphAtPoint.id
        updateSelection(graphAtPoint.id)
      }
    } else if (mode === 'cut') {
      if (graphAtPoint) {
        gesture.selectedGraphId = graphAtPoint.id
        updateSelection(graphAtPoint.id)
      } else {
        gesture.cropEnd = point
      }
    }
    gestureRef.current = gesture
    schedule()
  }

  const pointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pan = panRef.current
    if (pan?.pointers.has(event.pointerId)) {
      event.preventDefault()
      pan.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const mid = midpoint(pan.pointers)
      offsetRef.current = { x: pan.startOffset.x + (mid.x - pan.mid.x), y: pan.startOffset.y + (mid.y - pan.mid.y) }
      schedule()
      return
    }
    const gesture = gestureRef.current
    if (!gesture || gesture.id !== event.pointerId) return
    event.preventDefault()
    const nativeEvents = event.nativeEvent.getCoalescedEvents?.()
    const events = nativeEvents?.length ? nativeEvents : [event.nativeEvent]
    for (const sample of events) {
      const point = pointFor(sample)
      gesture.last = point
      gesture.lastClient = { x: sample.clientX, y: sample.clientY }
      if (gesture.mode === 'pen') gesture.stroke?.points.push(point)
      if (gesture.mode === 'eraser') gesture.current = gesture.current.filter((stroke) => !hit(stroke, point, 12 / propsRef.current.scale))
      if (gesture.mode === 'select' && gesture.selectedId) {
        const dx = point.x - gesture.start.x
        const dy = point.y - gesture.start.y
        gesture.current = gesture.original.map((stroke) => stroke.id !== gesture.selectedId ? stroke : {
          ...stroke, points: stroke.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
        })
      }
      if ((gesture.mode === 'select' || gesture.mode === 'cut') && gesture.selectedGraphId) {
        const dx = point.x - gesture.start.x
        const dy = point.y - gesture.start.y
        if (gesture.resizing) {
          const start = gesture.originalGraphs.find((graph) => graph.id === gesture.selectedGraphId)
          if (start) {
            const size = resizeFromCorner(start.width, start.height, dx, dy)
            gesture.currentGraphs = gesture.originalGraphs.map((graph) => graph.id !== gesture.selectedGraphId ? graph : { ...graph, width: size.width, height: size.height })
          }
        } else {
          gesture.currentGraphs = gesture.originalGraphs.map((graph) => graph.id !== gesture.selectedGraphId ? graph : { ...graph, x: graph.x + dx, y: graph.y + dy })
        }
      }
      if (gesture.mode === 'cut' && !gesture.selectedGraphId) gesture.cropEnd = point
      if (gesture.mode === 'pan') {
        offsetRef.current = {
          x: gesture.startOffset.x + (point.x - gesture.start.x) * propsRef.current.scale + offsetRef.current.x - gesture.startOffset.x,
          y: gesture.startOffset.y + (point.y - gesture.start.y) * propsRef.current.scale + offsetRef.current.y - gesture.startOffset.y,
        }
      }
    }
    schedule()
  }

  const finish = (event: ReactPointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const pan = panRef.current
    if (pan?.pointers.has(event.pointerId)) {
      pan.pointers.delete(event.pointerId)
      if (pan.pointers.size < 2) panRef.current = null
      else {
        pan.mid = midpoint(pan.pointers)
        pan.startOffset = { ...offsetRef.current }
      }
      schedule()
      return
    }
    const gesture = gestureRef.current
    if (!gesture || gesture.id !== event.pointerId) return
    gestureRef.current = null
    if (cancelled && gesture.mode === 'pan') offsetRef.current = gesture.startOffset
    if (!cancelled) {
      if (gesture.stroke) propsRef.current.onCommit([...gesture.original, gesture.stroke], gesture.currentGraphs)
      else if (gesture.mode === 'eraser' && (gesture.current.length !== gesture.original.length || gesture.currentGraphs.length !== gesture.originalGraphs.length)) propsRef.current.onCommit(gesture.current, gesture.currentGraphs)
      else if (gesture.mode === 'cut') {
        if (gesture.currentGraphs !== gesture.originalGraphs) propsRef.current.onCommit(gesture.current, gesture.currentGraphs)
        else if (gesture.cropEnd) {
          const p = propsRef.current
          const rect = p.background ? clampCrop(gesture.start, gesture.cropEnd, p.background, 12 / p.scale) : null
          if (p.background && rect) {
            const source = imagesRef.current.get(p.background.src)
            if (!source?.complete || !source.naturalWidth) {
              window.alert('Espera a que la página importada termine de cargarse para mover un ejercicio.')
            } else {
              try {
                const cut = cutExercise(p.background, source, source.naturalWidth, source.naturalHeight, rect)
                const graph = { id: crypto.randomUUID(), src: cut.src, x: rect.x, y: rect.y, width: rect.width, height: rect.height }
                updateSelection(graph.id)
                p.onCommit(gesture.current, [...gesture.currentGraphs, graph], cut.background)
              } catch (reason) {
                window.alert(reason instanceof Error ? reason.message : 'No se pudo recortar el ejercicio.')
              }
            }
          } else if (!rect) updateSelection(null)
        }
      }
      else if (gesture.mode === 'select' && (gesture.current !== gesture.original || gesture.currentGraphs !== gesture.originalGraphs)) propsRef.current.onCommit(gesture.current, gesture.currentGraphs)
    }
    schedule()
  }

  return <canvas ref={canvasRef} className={`board-canvas cursor-${props.tool}`} aria-label="Pizarra para escribir y dibujar" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={(event) => finish(event, false)} onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)} />
}))
