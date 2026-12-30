const GEMINI_KEY = 'mathteacher-gemini-key'
const LEGACY_URL_KEY = 'mathteacher-recognition-url'
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash']
const GEMINI_PROMPT = [
  'Analiza la imagen de la pizarra. Puede contener una fórmula matemática escrita a mano o un diagrama o esquema matemático dibujado a mano (ejes coordenados, rectas, curvas, puntos, figuras geométricas), aunque esté mal hecho, incompleto o torcido.',
  'Devuelve únicamente un objeto JSON válido, sin cercas de código ni texto adicional, con una de estas formas:',
  '{"kind":"formula","latex":"..."} si es una fórmula o ecuación aislada.',
  '{"kind":"diagram","title":"...","expressions":["..."],"explanation":"..."} si es un diagrama, gráfica dibujada, esquema o figura.',
  '{"kind":"none"} si no se distingue nada matemático.',
  'Reglas:',
  '- En "latex" y en cada elemento de "expressions" escribe LaTeX estándar en una sola línea, sin delimitadores ni dólares, con letras normales para las variables (x, y; no \\times) y comandos como \\frac, \\sqrt, ^ y _.',
  '- Si es una fórmula aislada, respeta lo escrito tal cual: no resuelvas, no simplifiques y no cambies números ni signos.',
  '- Si es un diagrama, interpreta la intención aunque el dibujo sea imperfecto y corrige lo que esté mal: identifica ejes, rectas, curvas, puntos y etiquetas (por ejemplo L_1, L_2, y_1, x_2). En "expressions" pon hasta 3 ecuaciones o funciones corregidas que representen el diagrama y se puedan graficar (por ejemplo "y = 2x + 1", "x^2 + y^2 = 4"); si es una figura geométrica sin ejes, deja la lista vacía.',
  '- "title": título corto en español. "explanation": explicación breve en español (máximo 700 caracteres), en texto plano sin LaTeX, de qué representa el diagrama, qué se corrigió y la solución o conclusión matemática (intersecciones, pendientes, valores, etc.), con saltos de línea \\n entre ideas.',
  '- En las expresiones usa solo x, y, números, + - * / ^, paréntesis, = y funciones como sin, cos, tan, sqrt, exp o log.',
].join('\n')

export type RecognitionResult =
  | { kind: 'formula'; latex: string }
  | { kind: 'diagram'; title: string; expressions: string[]; explanation: string }

type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
  promptFeedback?: { blockReason?: string }
  error?: { message?: string; status?: string }
}

export function getGeminiKey(): string {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(GEMINI_KEY)?.trim() ?? '' : ''
  } catch {
    return ''
  }
}

export function setGeminiKey(value: string): string {
  const normalized = value.trim()
  try {
    if (typeof window === 'undefined') return normalized
    if (normalized) window.localStorage.setItem(GEMINI_KEY, normalized)
    else window.localStorage.removeItem(GEMINI_KEY)
  } catch {
    // La clave funciona durante la sesión aunque el navegador no permita guardarla.
  }
  return normalized
}

export function forgetLegacyRecognitionUrl(): void {
  try {
    window.localStorage.removeItem(LEGACY_URL_KEY)
  } catch {
    // Sin acceso al almacenamiento no hay nada que limpiar.
  }
}

export function cleanLatex(raw: string): string {
  let text = raw.trim()
  const fence = text.match(/^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/)
  if (fence) text = fence[1].trim()
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length > 1) text = lines[0]
  text = text.replace(/^\s*(?:latex|f[oó]rmula|formula|respuesta|resultado)\s*:\s*/i, '')
  if (/^\\\[[\s\S]*\\\]$/.test(text)) text = text.slice(2, -2)
  else if (/^\\\([\s\S]*\\\)$/.test(text)) text = text.slice(2, -2)
  else if (/^\$\$[\s\S]*\$\$$/.test(text)) text = text.slice(2, -2)
  else if (/^\$[\s\S]*\$$/.test(text)) text = text.slice(1, -1)
  return text.trim()
}

function cleanExpressions(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n|;/) : []
  const expressions: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') continue
    let expression = cleanLatex(item)
    if (/^latex\s*:\s*/i.test(expression)) expression = expression.replace(/^latex\s*:\s*/i, '').trim()
    const colon = expression.indexOf(':')
    if (colon > 0 && colon < 24) expression = expression.slice(colon + 1).trim()
    if (!expression || /^none$/i.test(expression) || expression.length > 200 || expressions.includes(expression)) continue
    expressions.push(expression)
    if (expressions.length >= 3) break
  }
  return expressions
}

function parseGeminiResult(raw: string): RecognitionResult {
  let text = raw.trim()
  const fence = text.match(/^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/)
  if (fence) text = fence[1].trim()
  const jsonMatch = text.startsWith('{') ? [text] : text.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    let data: unknown
    try {
      data = JSON.parse(jsonMatch[0])
    } catch {
      throw new Error('El reconocimiento no devolvió una respuesta válida. Inténtalo de nuevo.')
    }
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>
      const kind = typeof record.kind === 'string' ? record.kind.toLowerCase() : ''
      if (kind === 'none') throw new Error('No se pudo reconocer una fórmula o un diagrama. Prueba con algo más claro.')
      if (kind === 'formula' && typeof record.latex === 'string') {
        const latex = cleanLatex(record.latex)
        if (!latex || /^none$/i.test(latex)) throw new Error('No se pudo reconocer una fórmula. Prueba con una fórmula más clara.')
        if (latex.length > 300) throw new Error('La fórmula reconocida es demasiado larga. Prueba a escribirla en una sola línea.')
        return { kind: 'formula', latex }
      }
      if (kind === 'diagram') {
        const title = typeof record.title === 'string' ? record.title.trim().slice(0, 120) : ''
        const explanation = typeof record.explanation === 'string' ? record.explanation.trim().slice(0, 1000) : ''
        const expressions = cleanExpressions(record.expressions)
        if (!explanation && !expressions.length) throw new Error('No se pudo reconocer el diagrama. Prueba a dibujarlo más grande y claro.')
        return { kind: 'diagram', title, expressions, explanation }
      }
    }
    throw new Error('El reconocimiento no devolvió una respuesta válida. Inténtalo de nuevo.')
  }
  // Compatibilidad: respuesta en texto plano con la fórmula o NONE.
  const latex = cleanLatex(raw)
  if (!latex || /^none$/i.test(latex)) throw new Error('No se pudo reconocer una fórmula o un diagrama. Prueba con algo más claro.')
  if (latex.length > 300) throw new Error('La fórmula reconocida es demasiado larga. Prueba a escribirla en una sola línea.')
  return { kind: 'formula', latex }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

export async function recognizeWithGemini(image: Blob, apiKey: string): Promise<RecognitionResult> {
  const key = apiKey.trim()
  if (!key) throw new Error('Pega tu clave personal de Gemini para reconocer la escritura. Se guarda solo en este dispositivo.')
  const data = await blobToBase64(image)
  let lastStatus = 0
  let lastMessage = ''
  for (const model of GEMINI_MODELS) {
    let response: Response
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{ text: GEMINI_PROMPT }, { inlineData: { mimeType: 'image/png', data } }],
          }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 1200,
            thinkingConfig: { thinkingBudget: 0 },
            responseMimeType: 'application/json',
          },
        }),
      })
    } catch {
      throw new Error('No se pudo conectar con Gemini. Revisa tu conexión a Internet e inténtalo de nuevo.')
    }
    const payload = await response.json().catch(() => null) as GeminiResponse | null
    if (response.ok && payload) {
      const raw = (payload.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('').trim()
      if (!raw) {
        const reason = payload.promptFeedback?.blockReason ?? payload.candidates?.[0]?.finishReason
        throw new Error(reason === 'SAFETY' || reason === 'PROHIBITED_CONTENT' || reason === 'BLOCKLIST'
          ? 'Gemini no aceptó la imagen. Escribe la fórmula más clara y separada e inténtalo de nuevo.'
          : 'El reconocimiento no devolvió una fórmula válida. Vuelve a intentarlo.')
      }
      return parseGeminiResult(raw)
    }
    lastStatus = response.status
    lastMessage = payload?.error?.message ?? ''
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      if (response.status !== 400 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(lastMessage)) {
        throw new Error('Tu clave de Gemini no es válida o no tiene permiso. Revísala en Google AI Studio.')
      }
      throw new Error('La solicitud a Gemini no es válida. Comprueba que la clave sea de Google AI Studio.')
    }
    if (response.status === 429) {
      throw new Error('Se alcanzó el límite de uso de tu clave de Gemini. Espera un momento e inténtalo de nuevo.')
    }
    // 404, 503 o error del servidor: se intenta con el siguiente modelo disponible.
  }
  if (lastStatus >= 500) throw new Error('Gemini está saturado en este momento. Inténtalo de nuevo en unos segundos.')
  if (lastStatus === 404) throw new Error('El modelo de Gemini no está disponible para tu clave. Comprueba tu clave en Google AI Studio.')
  throw new Error('No se pudo reconocer con Gemini. Inténtalo de nuevo.')
}

export async function hasSameOriginRecognition(): Promise<boolean> {
  try {
    const response = await fetch('/api/status', { cache: 'no-store' })
    const data: unknown = await response.json().catch(() => null)
    return response.ok && !!data && typeof data === 'object'
      && 'service' in data && data.service === 'mathteacher-local'
      && 'recognition' in data && data.recognition === 'local'
  } catch {
    return false
  }
}

export async function requireLocalRecognition(): Promise<void> {
  const response = await fetch('/api/status', { cache: 'no-store', mode: 'cors' })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || !data || typeof data !== 'object'
    || !('service' in data) || data.service !== 'mathteacher-local'
    || !('recognition' in data) || data.recognition !== 'local') {
    throw new Error('Esta página no tiene el servidor de reconocimiento local. Abre la aplicación desde tu computadora según el README; no se envió tu escritura.')
  }
}
