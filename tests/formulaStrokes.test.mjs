import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latestFormulaStrokes } from '../src/canvas/formulaStrokes.ts'

const stroke = (id, points, width = 3) => ({
  id,
  color: '#000',
  width,
  points: points.map(([x, y]) => ({ x, y, pressure: 1 })),
})

const box = (id, x, y, size = 20) => stroke(id, [[x, y], [x + size, y + size]])

test('devuelve solo el grupo de trazos más reciente', () => {
  const oldFormula = [box('a', 0, 0), box('b', 30, 0), box('c', 60, 0)]
  const newFormula = [box('d', 0, 200), box('e', 30, 200), box('f', 60, 200)]
  const strokes = [...oldFormula, ...newFormula]
  assert.deepEqual(latestFormulaStrokes(strokes).map((item) => item.id), ['d', 'e', 'f'])
})

test('une trazos encadenados de la misma fórmula aunque se escribieran en desorden', () => {
  const strokes = [box('x', 100, 0), box('lejos', 0, 400), box('y', 130, 0), box('z', 160, 0)]
  assert.deepEqual(latestFormulaStrokes(strokes).map((item) => item.id), ['x', 'y', 'z'])
})

test('escala el margen con el tamaño de la escritura', () => {
  const big = (id, x) => box(id, x, 0, 200)
  const strokes = [box('viejo', 0, 700), big('a', 0), big('b', 220)]
  assert.deepEqual(latestFormulaStrokes(strokes).map((item) => item.id), ['a', 'b'])
})

test('sin trazos devuelve una lista vacía', () => {
  assert.deepEqual(latestFormulaStrokes([]), [])
})
