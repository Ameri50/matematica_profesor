import { isConstantNode, isFunctionNode, isOperatorNode, isParenthesisNode, isSymbolNode, parse } from 'mathjs'
import { convertLatexToAsciiMath } from 'mathlive'

const functions = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'exp', 'log', 'log10'])
const symbols = new Set(['x', 'pi', 'e'])
const operators = new Set(['+', '-', '*', '/', '^'])
const visibleHalfWidth = 8

export type GraphFunction = (x: number) => number

function compileExpression(expression: string): GraphFunction {
  if (!expression) throw new Error('Falta una parte de la expresión.')
  const node = parse(expression)
  let count = 0
  node.traverse((child) => {
    if (++count > 120) throw new Error('La función es demasiado compleja.')
    if (isConstantNode(child)) {
      if (typeof child.value !== 'number' || !Number.isFinite(child.value)) throw new Error('Constante no admitida.')
    } else if (isOperatorNode(child)) {
      if (!operators.has(child.op)) throw new Error('Operador no admitido.')
    } else if (isSymbolNode(child)) {
      if (!symbols.has(child.name) && !functions.has(child.name)) throw new Error(`Símbolo no admitido: ${child.name}. Usa x como variable.`)
    } else if (isFunctionNode(child)) {
      if (!isSymbolNode(child.fn) || !functions.has(child.fn.name) || child.args.length !== 1) {
        throw new Error('Función no admitida. Prueba sin, cos, tan, sqrt, exp o log.')
      }
    } else if (!isParenthesisNode(child)) {
      throw new Error('La expresión contiene elementos que no se pueden graficar.')
    }
  })
  const compiled = node.compile()
  return (x) => {
    try {
      const value: unknown = compiled.evaluate({ x })
      return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN
    } catch {
      return Number.NaN
    }
  }
}

export function compileGraph(latex: string): GraphFunction[] {
  const ascii = convertLatexToAsciiMath(latex).trim()
  if (!ascii || ascii.length > 300) throw new Error('Introduce una función o ecuación de hasta 300 caracteres.')
  const parts = ascii.split('=')
  if (parts.length === 1) return [compileExpression(ascii)]
  if (parts.length > 2) throw new Error('Introduce una sola función o ecuación, por ejemplo y = x² + 2x - 3 o 2x + 1 = 0.')
  const left = parts[0].trim()
  const right = parts[1].trim()
  if (/^(y|f\s*\(\s*x\s*\))$/i.test(left)) {
    if (!right) throw new Error('Falta el lado derecho de la función.')
    return [compileExpression(right)]
  }
  return [compileExpression(left), compileExpression(right)]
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
