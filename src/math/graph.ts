import { isConstantNode, isFunctionNode, isOperatorNode, isParenthesisNode, isSymbolNode, parse } from 'mathjs'
import { convertLatexToAsciiMath } from 'mathlive'

const functions = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'exp', 'log', 'log10'])
const symbols = new Set(['x', 'pi', 'e'])
const operators = new Set(['+', '-', '*', '/', '^'])

export function compileGraph(latex: string): (x: number) => number {
  const ascii = convertLatexToAsciiMath(latex).trim()
  if (!ascii || ascii.length > 300) throw new Error('Introduce una función de hasta 300 caracteres.')
  const parts = ascii.split('=')
  let expression = ascii
  if (parts.length === 2) {
    if (!/^(y|f\s*\(\s*x\s*\))$/i.test(parts[0].trim())) {
      throw new Error('Para graficar, usa y = f(x) o escribe solo la expresión en x.')
    }
    expression = parts[1]
  } else if (parts.length > 2) {
    throw new Error('Introduce una sola función, por ejemplo y = x² + 2x - 3.')
  }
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
