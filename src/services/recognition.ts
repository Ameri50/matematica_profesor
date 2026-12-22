export async function requireLocalRecognition(): Promise<void> {
  const response = await fetch('/api/status', { cache: 'no-store' })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || !data || typeof data !== 'object'
    || !('service' in data) || data.service !== 'mathteacher-local'
    || !('recognition' in data) || data.recognition !== 'local') {
    throw new Error('Esta página no tiene el servidor de reconocimiento local. Abre la aplicación desde tu computadora según el README; no se envió tu escritura.')
  }
}
