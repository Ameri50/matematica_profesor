const GEMINI_KEY = 'mathteacher-gemini-key'
const LEGACY_URL_KEY = 'mathteacher-recognition-url'
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash']
const GEMINI_PROMPT = [
  'Transcribe a LaTeX la fórmula matemática escrita a mano que aparece en la imagen.',
  'Devuelve únicamente la expresión LaTeX en una sola línea, sin explicaciones, sin texto adicional, sin delimitadores, sin dólares y sin cercas de código.',
  'Respeta lo escrito tal cual: no resuelvas, no simplifiques y no cambies números ni signos. Usa letras normales para las variables (x, no \\times) y comandos LaTeX estándar como \\frac, \\sqrt, ^ y _.',
  'Si no se distingue ninguna fórmula, responde exactamente: NONE',
].join(' ')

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

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

export async function recognizeWithGemini(image: Blob, apiKey: string): Promise<string> {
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
          generationConfig: { temperature: 0, maxOutputTokens: 300, thinkingConfig: { thinkingBudget: 0 } },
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
      const latex = cleanLatex(raw)
      if (!latex || /^none$/i.test(latex)) throw new Error('No se pudo reconocer una fórmula. Prueba con una fórmula más clara.')
      if (latex.length > 300) throw new Error('La fórmula reconocida es demasiado larga. Prueba a escribirla en una sola línea.')
      return latex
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
