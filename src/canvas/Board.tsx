import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { BoardHandle, BoardImage, BoardStyle, Point, Stroke, Tool } from './types'
import { placeBesideStrokes } from './placement'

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
  onCommit: (strokes: Stroke[], graphs: BoardImage[]) => void
  onPointerInfo: (text: string) => void
}

type Gesture = {
  id: number
  mode: Tool
  start: Point
  startOffset: { x: number; y: number }
  stroke?: Stroke
  selectedId?: string
  selectedGraphId?: string
  original: Stroke[]
  current: Stroke[]
  originalGraphs: BoardImage[]
  currentGraphs: BoardImage[]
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

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  const points = stroke.points
  context.strokeStyle = stroke.color
  context.fillStyle = stroke.color
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (points.length === 1) {
    context.beginPath()
    context.arc(points[0].x, points[0].y, stroke.width * points[0].pressure / 2, 0, Math.PI * 2)
    context.fill()
    return
  }
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]
    const b = points[index]
    context.lineWidth = stroke.width * (a.pressure + b.pressure) / 2
    context.beginPath()
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
    context.stroke()
  }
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

export const Board = forwardRef<BoardHandle, Props>(function Board(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const propsRef = useRef(props)
  const gestureRef = useRef<Gesture | null>(null)
  const offsetRef = useRef({ x: 0, y: 0 })
  const frameRef = useRef(0)
  const imagesRef = useRef(new Map<string, HTMLImageElement>())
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
    const pixelWidth = Math.round(width * ratio)
    const pixelHeight = Math.round(height * ratio)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawBackground(ctx, propsRef.current.style, width, height, offsetRef.current, propsRef.current.scale)
    ctx.translate(offsetRef.current.x, offsetRef.current.y)
    ctx.scale(propsRef.current.scale, propsRef.current.scale)
    const gesture = gestureRef.current
    const drawImage = (image: BoardImage) => {
      const source = imagesRef.current.get(image.src)
      if (source?.complete && source.naturalWidth) ctx.drawImage(source, image.x, image.y, image.width, image.height)
    }
    if (propsRef.current.background) drawImage(propsRef.current.background)
    const graphs = gesture ? gesture.currentGraphs : propsRef.current.graphs
    graphs.forEach(drawImage)
    const strokes = gesture ? gesture.current : propsRef.current.strokes
    strokes.forEach((stroke) => drawStroke(ctx, stroke))
    if (gesture?.stroke) drawStroke(ctx, gesture.stroke)
    const selected = graphs.find((graph) => graph.id === selectedGraphRef.current)
    if (selected && propsRef.current.tool === 'select' && !suppressSelectionRef.current) {
      ctx.strokeStyle = '#496ce9'
      ctx.lineWidth = 2 / propsRef.current.scale
      ctx.setLineDash([6 / propsRef.current.scale, 4 / propsRef.current.scale])
      ctx.strokeRect(selected.x, selected.y, selected.width, selected.height)
      ctx.setLineDash([])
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
        image.onload = schedule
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
    insertPositions: (sizes) => {
      const canvas = canvasRef.current
      const scale = propsRef.current.scale
      const viewport = {
        x: -offsetRef.current.x / scale, y: -offsetRef.current.y / scale,
        width: (canvas?.clientWidth ?? 800) / scale, height: (canvas?.clientHeight ?? 600) / scale,
      }
      const images = propsRef.current.graphs.map((image) => ({ ...image }))
      return sizes.map((size) => {
        const position = placeBesideStrokes(propsRef.current.strokes, images, viewport, size)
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

  const pointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (gestureRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return
    const { tool, penOnly, strokes, graphs, color, width, scale, onPointerInfo } = propsRef.current
    const kind = event.pointerType === 'pen' ? 'Lápiz' : event.pointerType === 'touch' ? 'Dedo' : 'Ratón'
    onPointerInfo(`${kind}${event.pointerType === 'pen' && event.pressure > 0 && event.pressure !== 0.5 ? ' · presión detectada' : ''}`)
    if (penOnly && event.pointerType !== 'pen' && tool !== 'pan') return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFor(event)
    const gesture: Gesture = { id: event.pointerId, mode: tool, start: point, startOffset: { ...offsetRef.current }, original: strokes, current: strokes, originalGraphs: graphs, currentGraphs: graphs }
    const graphAtPoint = [...graphs].reverse().find((graph) => point.x >= graph.x && point.x <= graph.x + graph.width && point.y >= graph.y && point.y <= graph.y + graph.height)
    selectedGraphRef.current = null
    if (tool === 'pen') gesture.stroke = { id: crypto.randomUUID(), color, width, points: [point] }
    if (tool === 'eraser') {
      gesture.current = strokes.filter((stroke) => !hit(stroke, point, 12 / scale))
      if (gesture.current.length === strokes.length && graphAtPoint) gesture.currentGraphs = graphs.filter((graph) => graph.id !== graphAtPoint.id)
    }
    if (tool === 'select') {
      gesture.selectedId = [...strokes].reverse().find((stroke) => hit(stroke, point, 12 / scale))?.id
      if (!gesture.selectedId && graphAtPoint) {
        gesture.selectedGraphId = graphAtPoint.id
        selectedGraphRef.current = graphAtPoint.id
      }
    }
    gestureRef.current = gesture
    schedule()
  }

  const pointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.id !== event.pointerId) return
    event.preventDefault()
    const nativeEvents = event.nativeEvent.getCoalescedEvents?.()
    const events = nativeEvents?.length ? nativeEvents : [event.nativeEvent]
    for (const sample of events) {
      const point = pointFor(sample)
      if (gesture.mode === 'pen') gesture.stroke?.points.push(point)
      if (gesture.mode === 'eraser') gesture.current = gesture.current.filter((stroke) => !hit(stroke, point, 12 / propsRef.current.scale))
      if (gesture.mode === 'select' && gesture.selectedId) {
        const dx = point.x - gesture.start.x
        const dy = point.y - gesture.start.y
        gesture.current = gesture.original.map((stroke) => stroke.id !== gesture.selectedId ? stroke : {
          ...stroke, points: stroke.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
        })
      }
      if (gesture.mode === 'select' && gesture.selectedGraphId) {
        const dx = point.x - gesture.start.x
        const dy = point.y - gesture.start.y
        gesture.currentGraphs = gesture.originalGraphs.map((graph) => graph.id !== gesture.selectedGraphId ? graph : { ...graph, x: graph.x + dx, y: graph.y + dy })
      }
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
    const gesture = gestureRef.current
    if (!gesture || gesture.id !== event.pointerId) return
    gestureRef.current = null
    if (cancelled && gesture.mode === 'pan') offsetRef.current = gesture.startOffset
    if (!cancelled) {
      if (gesture.stroke) propsRef.current.onCommit([...gesture.original, gesture.stroke], gesture.currentGraphs)
      else if (gesture.mode === 'eraser' && (gesture.current.length !== gesture.original.length || gesture.currentGraphs.length !== gesture.originalGraphs.length)) propsRef.current.onCommit(gesture.current, gesture.currentGraphs)
      else if (gesture.mode === 'select' && (gesture.current !== gesture.original || gesture.currentGraphs !== gesture.originalGraphs)) propsRef.current.onCommit(gesture.current, gesture.currentGraphs)
    }
    schedule()
  }

  return <canvas ref={canvasRef} className={`board-canvas cursor-${props.tool}`} aria-label="Pizarra para escribir y dibujar" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={(event) => finish(event, false)} onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)} />
})
