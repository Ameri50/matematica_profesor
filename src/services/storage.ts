import type { Page } from '../canvas/types'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('mathteacher-ai', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('boards')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('La base de datos está bloqueada por otra pestaña.'))
  })
}

export async function loadPages(): Promise<Page[]> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('boards', 'readonly')
      const request = tx.objectStore('boards').get('pages')
      request.onsuccess = () => resolve(request.result ?? [])
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function savePages(pages: Page[]): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('boards', 'readwrite')
      tx.objectStore('boards').put(pages, 'pages')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
