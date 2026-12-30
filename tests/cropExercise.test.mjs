import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampCrop, sourceRect } from '../src/canvas/cropExercise.ts'
import { resizeFromCorner, scaleGraphAroundCenter } from '../src/canvas/graphTransform.ts'

const background = { x: 0, y: 0, width: 1600, height: 1000 }

test('recorta la zona seleccionada dentro de la página', () => {
  const rect = clampCrop({ x: 100, y: 120 }, { x: 500, y: 360 }, background)
  assert.deepEqual(rect, { x: 100, y: 120, width: 400, height: 240 })
})

test('limita la selección a los bordes de la página', () => {
  const rect = clampCrop({ x: -50, y: 900 }, { x: 300, y: 1300 }, background)
  assert.deepEqual(rect, { x: 0, y: 900, width: 300, height: 100 })
})

test('ignora selecciones fuera de la página o demasiado pequeñas', () => {
  assert.equal(clampCrop({ x: 1700, y: 0 }, { x: 1900, y: 100 }, background), null)
  assert.equal(clampCrop({ x: 10, y: 10 }, { x: 14, y: 40 }, background, 12), null)
})

test('convierte la zona a píxeles de la imagen original', () => {
  const rect = { x: 800, y: 500, width: 400, height: 250 }
  assert.deepEqual(sourceRect(rect, background, 1600, 1000), { sx: 800, sy: 500, sw: 400, sh: 250 })
  const placed = { x: 100, y: 50, width: 800, height: 1000 }
  assert.deepEqual(sourceRect({ x: 300, y: 250, width: 400, height: 500 }, placed, 1600, 2000), { sx: 400, sy: 400, sw: 800, sh: 1000 })
})

test('redimensiona desde la esquina manteniendo la proporción', () => {
  assert.deepEqual(resizeFromCorner(400, 200, 100, 0), { width: 500, height: 250 })
  assert.deepEqual(resizeFromCorner(400, 200, 0, -100), { width: 200, height: 100 })
})

test('limita el tamaño mínimo y máximo al redimensionar', () => {
  const tiny = resizeFromCorner(400, 200, -1000, 0)
  assert.equal(tiny.width, 48)
  assert.equal(tiny.height, 24)
  const huge = resizeFromCorner(400, 200, 100000, 0)
  assert.equal(huge.width, 4800)
  assert.equal(huge.height, 2400)
})

test('escala alrededor del centro con los botones', () => {
  const graph = { id: 'g', src: '', x: 100, y: 50, width: 200, height: 100 }
  const bigger = scaleGraphAroundCenter(graph, 1.2)
  assert.deepEqual(bigger, { ...graph, x: 80, y: 40, width: 240, height: 120 })
  assert.equal(bigger.x + bigger.width / 2, graph.x + graph.width / 2)
  assert.equal(bigger.y + bigger.height / 2, graph.y + graph.height / 2)
})
