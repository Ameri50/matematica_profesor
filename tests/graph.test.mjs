import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileGraph, compileGraphModel, findIntersections } from '../src/math/graph.ts'

test('gráfica una parábola y respeta los valores calculados', () => {
  const [graph] = compileGraph('y=x^2+2x-3')
  assert.equal(graph(-3), 0)
  assert.equal(graph(1), 0)
  assert.equal(graph(0), -3)
})

test('acepta f(x) y expresiones sin igualdad', () => {
  const [fromFunction] = compileGraph('f(x)=2x+1')
  assert.equal(fromFunction(2), 5)
  const [expression] = compileGraph('\\frac{1}{x}')
  assert.ok(Number.isNaN(expression(0)))
  assert.equal(expression(2), 0.5)
})

test('maneja funciones y dominios indefinidos', () => {
  const [sin] = compileGraph('\\sin(x)')
  assert.ok(Math.abs(sin(Math.PI / 2) - 1) < 1e-10)
  const [sqrt] = compileGraph('\\sqrt{x}')
  assert.ok(Number.isNaN(sqrt(-1)))
})

test('grafica ambos lados de una ecuación con x', () => {
  const curves = compileGraph('2x+1=0')
  assert.equal(curves.length, 2)
  assert.equal(curves[0](2), 5)
  assert.equal(curves[1](2), 0)
  const [left, right] = compileGraph('x=2')
  assert.equal(left(5), 5)
  assert.equal(right(5), 2)
})

test('encuentra las soluciones de una ecuación como intersecciones', () => {
  const [linearLeft, linearRight] = compileGraph('2x+1=0')
  const linear = findIntersections(linearLeft, linearRight)
  assert.equal(linear.length, 1)
  assert.ok(Math.abs(linear[0] + 0.5) < 1e-6)
  const [quadraticLeft, quadraticRight] = compileGraph('x^2=4')
  const quadratic = findIntersections(quadraticLeft, quadraticRight).sort((a, b) => a - b)
  assert.equal(quadratic.length, 2)
  assert.ok(Math.abs(quadratic[0] + 2) < 1e-4)
  assert.ok(Math.abs(quadratic[1] - 2) < 1e-4)
})

test('grafica ecuaciones con y como curvas implícitas', () => {
  const line = compileGraphModel('x+y=0')
  assert.equal(line.curves.length, 0)
  assert.equal(line.implicit.length, 1)
  assert.ok(Math.abs(line.implicit[0](1, -1)) < 1e-12)
  assert.ok(Math.abs(line.implicit[0](1, 2) - 3) < 1e-12)
  const circle = compileGraphModel('x^2+y^2=4')
  assert.equal(circle.implicit.length, 1)
  assert.ok(Math.abs(circle.implicit[0](2, 0)) < 1e-12)
  assert.ok(Math.abs(circle.implicit[0](0, 3) - 5) < 1e-12)
  assert.throws(() => compileGraphModel('x+y=a'))
})

test('rechaza símbolos, comandos y ecuaciones no admitidas', () => {
  assert.throws(() => compileGraph('y=z+1'))
  assert.throws(() => compileGraph('a+b=c+d'))
  assert.throws(() => compileGraph('y=x=1'))
  assert.throws(() => compileGraph(''))
  assert.throws(() => compileGraphModel('x=y=1'))
  assert.throws(() => compileGraphModel('y=x+y'))
})
