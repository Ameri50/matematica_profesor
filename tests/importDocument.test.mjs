import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importDocument } from '../src/services/importDocument.ts'

test('rechaza documentos vacíos o demasiado grandes antes de procesarlos', async () => {
  await assert.rejects(importDocument({ name: 'ejercicio.pdf', size: 0 }), /vacío/)
  await assert.rejects(importDocument({ name: 'ejercicio.pdf', size: 15 * 1024 * 1024 + 1 }), /15 MB/)
})

test('rechaza formatos distintos de PDF y DOCX', async () => {
  await assert.rejects(importDocument({ name: 'ejercicio.doc', size: 100 }), /PDF o Word .docx/)
})
