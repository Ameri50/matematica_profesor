import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampCrop, sourceRect } from '../src/canvas/cropExercise.ts'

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
