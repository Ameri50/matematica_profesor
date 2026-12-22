import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileGraph } from '../src/math/graph.ts'

test('gráfica una parábola y respeta los valores calculados', () => {
  const graph = compileGraph('y=x^2+2x-3')
  assert.equal(graph(-3), 0)
  assert.equal(graph(1), 0)
  assert.equal(graph(0), -3)
})

test('maneja funciones y dominios indefinidos', () => {
  assert.ok(Math.abs(compileGraph('\\sin(x)')(Math.PI / 2) - 1) < 1e-10)
  assert.ok(Number.isNaN(compileGraph('\\frac{1}{x}')(0)))
  assert.ok(Number.isNaN(compileGraph('\\sqrt{x}')(-1)))
})

test('rechaza ecuaciones y comandos que no son funciones de x', () => {
  assert.throws(() => compileGraph('x=2'))
  assert.throws(() => compileGraph('y=z+1'))
  assert.throws(() => compileGraph(''))
})
