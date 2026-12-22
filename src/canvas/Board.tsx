import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { BoardHandle, Point, Stroke, Tool } from './types'

type Props = {
  strokes: Stroke[]
  tool: Tool
  color: string
  width: number
  scale: number
  grid: boolean
  penOnly: boolean
  onCommit: (strokes: Stroke[]) => void
  onPointerInfo: (text: string) => void
}

type Gesture = {
  id: number
  mode: Tool
  start: Point
  startOffset: { x: number; y: number }
  stroke?: Stroke
  selectedId?: string
  original: Stroke[]
  current: Stroke[]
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

export const Board = forwardRef<BoardHandle, Props>(function Board(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const propsRef = useRef(props)
  const gestureRef = useRef<Gesture | null>(null)
  const offsetRef = useRef({ x: 0, y: 0 })
  const frameRef = useRef(0)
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
    ctx.clearRect(0, 0, width, height)
    ctx.translate(offsetRef.current.x, offsetRef.current.y)
    ctx.scale(propsRef.current.scale, propsRef.current.scale)
    const gesture = gestureRef.current
    const strokes = gesture ? gesture.current : propsRef.current.strokes
    strokes.forEach((stroke) => drawStroke(ctx, stroke))
    if (gesture?.stroke) drawStroke(ctx, gesture.stroke)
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

  useEffect(() => { schedule() }, [props.strokes, props.scale, schedule])

  useImperativeHandle(ref, () => ({
    resetView: () => { offsetRef.current = { x: 0, y: 0 }; schedule() },
    exportPng: () => {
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
  }), [schedule])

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
    const { tool, penOnly, strokes, color, width, scale, onPointerInfo } = propsRef.current
    const kind = event.pointerType === 'pen' ? 'Lápiz' : event.pointerType === 'touch' ? 'Dedo' : 'Ratón'
    onPointerInfo(`${kind}${event.pointerType === 'pen' && event.pressure > 0 && event.pressure !== 0.5 ? ' · presión detectada' : ''}`)
    if (penOnly && event.pointerType !== 'pen' && tool !== 'pan') return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFor(event)
    const gesture: Gesture = { id: event.pointerId, mode: tool, start: point, startOffset: { ...offsetRef.current }, original: strokes, current: strokes }
    if (tool === 'pen') gesture.stroke = { id: crypto.randomUUID(), color, width, points: [point] }
    if (tool === 'eraser') gesture.current = strokes.filter((stroke) => !hit(stroke, point, 12 / scale))
    if (tool === 'select') gesture.selectedId = [...strokes].reverse().find((stroke) => hit(stroke, point, 12 / scale))?.id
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
      if (gesture.stroke) propsRef.current.onCommit([...gesture.original, gesture.stroke])
      else if (gesture.mode === 'eraser' && gesture.current.length !== gesture.original.length) propsRef.current.onCommit(gesture.current)
      else if (gesture.mode === 'select' && gesture.selectedId && gesture.current !== gesture.original) propsRef.current.onCommit(gesture.current)
    }
    schedule()
  }

  return <canvas ref={canvasRef} className={`board-canvas ${props.grid ? 'with-grid' : ''} cursor-${props.tool}`} aria-label="Pizarra para escribir y dibujar" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={(event) => finish(event, false)} onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)} />
})
