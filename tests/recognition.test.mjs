import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanLatex, recognizeWithGemini, requireLocalRecognition } from '../src/services/recognition.ts'

test('comprueba que el servicio de reconocimiento local está disponible', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ service: 'mathteacher-local', recognition: 'local' })))
  await requireLocalRecognition()
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/status')
})

test('rechaza una página sin servicio local antes de enviar escritura', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response('<html></html>', { status: 404 }))
  await assert.rejects(requireLocalRecognition(), /no se envió tu escritura/)
})

test('limpia el LaTeX devuelto por Gemini', () => {
  assert.equal(cleanLatex('```latex\n\\frac{1}{2}\n```'), '\\frac{1}{2}')
  assert.equal(cleanLatex('LaTeX: \\(x^2 + 1\\)'), 'x^2 + 1')
  assert.equal(cleanLatex('$$y = 2x$$'), 'y = 2x')
  assert.equal(cleanLatex('x^2\nsegunda línea'), 'x^2')
})

test('pide la clave personal de Gemini si falta', async () => {
  await assert.rejects(recognizeWithGemini(new Blob(['x']), '  '), /clave personal de Gemini/)
})

test('envía la imagen a Gemini con la clave del usuario y limpia la respuesta', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '```latex\nx^2 + 1\n```' }] } }],
  })))
  assert.deepEqual(await recognizeWithGemini(new Blob(['png']), 'clave-prueba'), { kind: 'formula', latex: 'x^2 + 1' })
  const [url, init] = fetch.mock.calls[0].arguments
  assert.match(url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.8-flash:generateContent$/)
  assert.equal(init.headers['x-goog-api-key'], 'clave-prueba')
  const body = JSON.parse(init.body)
  assert.match(body.contents[0].parts[0].text, /diagram/i)
  assert.equal(body.generationConfig.responseMimeType, 'application/json')
  assert.equal(body.contents[0].parts[1].inlineData.mimeType, 'image/png')
  assert.equal(body.contents[0].parts[1].inlineData.data, Buffer.from('png').toString('base64'))
})

test('interpreta la respuesta JSON de fórmula y de diagrama', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '{"kind":"formula","latex":"\\\\frac{1}{2}"}' }] } }],
  })))
  assert.deepEqual(await recognizeWithGemini(new Blob(['png']), 'clave-prueba'), { kind: 'formula', latex: '\\frac{1}{2}' })

  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '```json\n{"kind":"diagram","title":"Rectas L1 y L2","expressions":["$y = 2x$","y = -x + 3","y = 2x","z = q"],"explanation":"Dos rectas que se cortan en (1, 2).\\nL1 tiene pendiente 2."}\n```' }] } }],
  })))
  assert.deepEqual(await recognizeWithGemini(new Blob(['png']), 'clave-prueba'), {
    kind: 'diagram',
    title: 'Rectas L1 y L2',
    expressions: ['y = 2x', 'y = -x + 3', 'z = q'],
    explanation: 'Dos rectas que se cortan en (1, 2).\nL1 tiene pendiente 2.',
  })
})

test('rechaza respuestas JSON incompletas o sin contenido matemático', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '{"kind":"none"}' }] } }],
  })))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'clave-prueba'), /No se pudo reconocer una fórmula o un diagrama/)
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '{"kind":"diagram","title":"Vacío","expressions":[],"explanation":""}' }] } }],
  })))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'clave-prueba'), /No se pudo reconocer el diagrama/)
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: '{"kind":"formula", roto' }] } }],
  })))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'clave-prueba'), /respuesta válida/)
})

test('prueba el siguiente modelo de Gemini si el primero no está disponible', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('gemini-3.8-flash')) return new Response(JSON.stringify({ error: { message: 'unavailable' } }), { status: 503 })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'y = x' }] } }] }))
  })
  assert.deepEqual(await recognizeWithGemini(new Blob(['png']), 'clave-prueba'), { kind: 'formula', latex: 'y = x' })
  assert.equal(fetch.mock.calls.length, 2)
  assert.match(fetch.mock.calls[1].arguments[0], /gemini-3\.7-flash:generateContent$/)
})

test('avisa si la clave de Gemini no es válida o se agotó la cuota', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' },
  }), { status: 400 }))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'mala'), /clave de Gemini no es válida/)
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 429 }))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'clave-prueba'), /límite de uso/)
})

test('rechaza una respuesta sin fórmula', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: 'NONE' }] } }],
  })))
  await assert.rejects(recognizeWithGemini(new Blob(['png']), 'clave-prueba'), /No se pudo reconocer una fórmula/)
})
