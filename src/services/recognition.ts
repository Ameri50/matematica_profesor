const URL_KEY = 'mathteacher-recognition-url'

export function getRecognitionUrl(): string {
  const saved = typeof window !== 'undefined' ? window.localStorage.getItem(URL_KEY)?.trim() : ''
  if (saved) return normalizeRecognitionUrl(saved)
  const configured = import.meta.env?.VITE_RECOGNITION_URL?.trim()
  if (configured) return normalizeRecognitionUrl(configured)
  return ''
}

export function setRecognitionUrl(value: string): void {
  const normalized = normalizeRecognitionUrl(value)
  if (typeof window === 'undefined') return
  if (normalized) window.localStorage.setItem(URL_KEY, normalized)
  else window.localStorage.removeItem(URL_KEY)
}

export function normalizeRecognitionUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function recognitionStatusUrl(): string {
  const configured = getRecognitionUrl()
  return configured ? `${configured}/api/status` : '/api/status'
}

export function recognitionRequestUrl(): string {
  const configured = getRecognitionUrl()
  return configured ? `${configured}/api/recognize` : '/api/recognize'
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
  const response = await fetch(recognitionStatusUrl(), { cache: 'no-store', mode: 'cors' })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || !data || typeof data !== 'object'
    || !('service' in data) || data.service !== 'mathteacher-local'
    || !('recognition' in data) || data.recognition !== 'local') {
    throw new Error('Esta página no tiene el servidor de reconocimiento local. Abre la aplicación desde tu computadora según el README; no se envió tu escritura.')
  }
}
