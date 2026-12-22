import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placeBesideStrokes } from '../src/canvas/placement.ts'

const stroke = [{ id: 's', color: '#000', width: 4, points: [{ x: 30, y: 40, pressure: 1 }, { x: 130, y: 70, pressure: 1 }] }]
const viewport = { x: 0, y: 0, width: 400, height: 300 }

test('coloca el resultado a la derecha sin modificar los trazos', () => {
  const result = placeBesideStrokes(stroke, [], viewport, { width: 100, height: 40 })
  assert.deepEqual(result, { x: 152, y: 38, width: 100, height: 40, visible: true })
  assert.equal(stroke[0].points[1].x, 130)
})

test('usa espacio inferior cuando a la derecha no cabe o está ocupado', () => {
  const image = { id: 'i', src: '', x: 150, y: 35, width: 110, height: 50 }
  const result = placeBesideStrokes(stroke, [image], viewport, { width: 100, height: 40 })
  assert.deepEqual(result, { x: 28, y: 92, width: 100, height: 40, visible: true })
})

test('avisa cuando no cabe en la vista y mantiene el resultado fuera de los trazos', () => {
  const result = placeBesideStrokes(stroke, [], { x: 0, y: 0, width: 140, height: 80 }, { width: 200, height: 100 })
  assert.equal(result.visible, false)
  assert.ok(result.x > 130)
})

test('coloca la gráfica debajo del texto si así caben ambos en pantalla', () => {
  const image = { id: 'text', src: '', x: 152, y: 38, width: 155, height: 80 }
  const result = placeBesideStrokes(stroke, [image], { ...viewport, height: 340 }, { width: 300, height: 180 })
  assert.deepEqual(result, { x: 28, y: 138, width: 300, height: 180, visible: true })
})
