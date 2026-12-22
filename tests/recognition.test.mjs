import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requireLocalRecognition } from '../src/services/recognition.ts'

test('comprueba que el servicio de reconocimiento local está disponible', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ service: 'mathteacher-local', recognition: 'local' })))
  await requireLocalRecognition()
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/status')
})

test('rechaza una página sin servicio local antes de enviar escritura', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response('<html></html>', { status: 404 }))
  await assert.rejects(requireLocalRecognition(), /no se envió tu escritura/)
})
