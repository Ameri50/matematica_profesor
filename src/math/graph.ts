import { isConstantNode, isFunctionNode, isOperatorNode, isParenthesisNode, isSymbolNode, parse, type MathNode } from 'mathjs'
import { convertLatexToAsciiMath } from 'mathlive'

const functions = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'exp', 'log', 'log10'])
const symbols = new Set(['x', 'pi', 'e'])
const operators = new Set(['+', '-', '*', '/', '^'])
const visibleHalfWidth = 8

export type GraphFunction = (x: number) => number
export type ImplicitFunction = (x: number, y: number) => number
export type GraphModel = { curves: GraphFunction[]; implicit: ImplicitFunction[] }

function compileExpression(expression: string, allowY = false): { fn: (x: number, y?: number) => number; usesY: boolean } {
  if (!expression) throw new Error('Falta una parte de la expresión.')
  const node = parse(expression) as MathNode
  let count = 0
  let usesY = false
  node.traverse((child) => {
    if (++count > 120) throw new Error('La función es demasiado compleja.')
    if (isConstantNode(child)) {
      if (typeof child.value !== 'number' || !Number.isFinite(child.value)) throw new Error('Constante no admitida.')
    } else if (isOperatorNode(child)) {
      if (!operators.has(child.op)) throw new Error('Operador no admitido.')
    } else if (isSymbolNode(child)) {
      if (allowY && child.name === 'y') usesY = true
      else if (!symbols.has(child.name) && !functions.has(child.name)) {
        throw new Error(`Símbolo no admitido: ${child.name}. Usa x, y (en ecuaciones) o números.`)
      }
    } else if (isFunctionNode(child)) {
      if (!isSymbolNode(child.fn) || !functions.has(child.fn.name) || child.args.length !== 1) {
        throw new Error('Función no admitida. Prueba sin, cos, tan, sqrt, exp o log.')
      }
    } else if (!isParenthesisNode(child)) {
      throw new Error('La expresión contiene elementos que no se pueden graficar.')
    }
  })
  const compiled = node.compile()
  const fn = (x: number, y?: number) => {
    try {
      const value: unknown = compiled.evaluate(usesY ? { x, y } : { x })
      return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN
    } catch {
      return Number.NaN
    }
  }
  return { fn, usesY }
}

function parseGraph(latex: string): GraphModel {
  const ascii = convertLatexToAsciiMath(latex).trim()
  if (!ascii || ascii.length > 300) throw new Error('Introduce una función o ecuación de hasta 300 caracteres.')
  const parts = ascii.split('=')
  if (parts.length === 1) {
    const { fn, usesY } = compileExpression(ascii, true)
    if (usesY) throw new Error('Escribe una ecuación con y, por ejemplo x + y = 0 o y = x² - 1.')
    return { curves: [fn], implicit: [] }
  }
  if (parts.length > 2) throw new Error('Introduce una sola función o ecuación, por ejemplo y = x² + 2x - 3 o 2x + 1 = 0.')
  const left = parts[0].trim()
  const right = parts[1].trim()
  if (/^(y|f\s*\(\s*x\s*\))$/i.test(left)) {
    if (!right) throw new Error('Falta el lado derecho de la función.')
    return { curves: [compileExpression(right).fn], implicit: [] }
  }
  const leftSide = compileExpression(left, true)
  const rightSide = compileExpression(right, true)
  if (leftSide.usesY || rightSide.usesY) {
    const leftFn = leftSide.fn
    const rightFn = rightSide.fn
    return { curves: [], implicit: [(x, y) => leftFn(x, y) - rightFn(x, y)] }
  }
  return { curves: [leftSide.fn, rightSide.fn], implicit: [] }
}

export function compileGraph(latex: string): GraphFunction[] {
  const model = parseGraph(latex)
  if (model.implicit.length) throw new Error('Esta ecuación tiene y; usa compileGraphModel para graficarla.')
  return model.curves
}

export function compileGraphModel(latex: string): GraphModel {
  return parseGraph(latex)
}

export function findIntersections(f: GraphFunction, g: GraphFunction, maxX = visibleHalfWidth): number[] {
  const roots: number[] = []
  const step = 0.01
  const push = (value: number) => {
    if (!roots.length || Math.abs(roots[roots.length - 1] - value) > 1e-4) roots.push(value)
  }
  let previousX: number | null = null
  let previousDifference = 0
  for (let index = 0; index * step <= maxX * 2 + 1e-9; index++) {
    const x = -maxX + index * step
    const difference = f(x) - g(x)
    if (!Number.isFinite(difference)) {
      previousX = null
      continue
    }
    if (Math.abs(difference) < 1e-9) {
      push(x)
    } else if (previousX !== null && previousDifference !== 0 && Math.sign(previousDifference) !== Math.sign(difference)) {
      let a = previousX
      let b = x
      let differenceAtA = previousDifference
      for (let iteration = 0; iteration < 60; iteration++) {
        const middle = (a + b) / 2
        const differenceAtMiddle = f(middle) - g(middle)
        if (!Number.isFinite(differenceAtMiddle)) break
        if (Math.sign(differenceAtA) !== Math.sign(differenceAtMiddle)) b = middle
        else { a = middle; differenceAtA = differenceAtMiddle }
      }
      const root = (a + b) / 2
      if (Math.abs(f(root) - g(root)) < 1e-4) push(root)
    }
    previousX = x
    previousDifference = difference
  }
  return roots
}
