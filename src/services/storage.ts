import type { BoardImage, Page } from '../canvas/types'

type StoredPage = Omit<Page, 'background'>
type StoredBackground = { pageId: string; background: BoardImage }
type SavedEntry = { ref: Page; record: StoredPage; background?: BoardImage }

const DB_NAME = 'mathteacher-ai'
const DB_VERSION = 2
const PAGES = 'pages'
const BACKGROUNDS = 'backgrounds'
const META = 'meta'
const ORDER_KEY = 'page-order'

let saved = new Map<string, SavedEntry>()
let savedOrder: string[] = []

function recordOf(page: Page): StoredPage {
  const record: StoredPage = { id: page.id, strokes: page.strokes }
  if (page.graphs) record.graphs = page.graphs
  if (page.style) record.style = page.style
  if (page.title !== undefined) record.title = page.title
  return record
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      const tx = request.transaction
      if (!tx) return
      if (!db.objectStoreNames.contains(PAGES)) db.createObjectStore(PAGES, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(BACKGROUNDS)) db.createObjectStore(BACKGROUNDS, { keyPath: 'pageId' })
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
      if (db.objectStoreNames.contains('boards')) {
        const get = tx.objectStore('boards').get('pages')
        get.onsuccess = () => {
          const legacy = get.result as Page[] | undefined
          if (!Array.isArray(legacy)) return
          const ids: string[] = []
          for (const page of legacy) {
            ids.push(page.id)
            tx.objectStore(PAGES).put(recordOf(page))
            if (page.background) tx.objectStore(BACKGROUNDS).put({ pageId: page.id, background: page.background } satisfies StoredBackground)
          }
          tx.objectStore(META).put(ids, ORDER_KEY)
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('La base de datos está bloqueada por otra pestaña.'))
  })
}

export async function loadPages(): Promise<Page[]> {
  const db = await openDatabase()
  try {
    const data = await new Promise<{ order: string[]; records: StoredPage[]; backgrounds: StoredBackground[] }>((resolve, reject) => {
      const tx = db.transaction([PAGES, BACKGROUNDS, META], 'readonly')
      const orderRequest = tx.objectStore(META).get(ORDER_KEY)
      const pagesRequest = tx.objectStore(PAGES).getAll()
      const backgroundsRequest = tx.objectStore(BACKGROUNDS).getAll()
      tx.oncomplete = () => resolve({
        order: Array.isArray(orderRequest.result) ? orderRequest.result as string[] : [],
        records: (pagesRequest.result ?? []) as StoredPage[],
        backgrounds: (backgroundsRequest.result ?? []) as StoredBackground[],
      })
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
    const backgroundById = new Map(data.backgrounds.map((item) => [item.pageId, item.background]))
    const recordById = new Map(data.records.map((record) => [record.id, record]))
    const orderedIds = [...data.order, ...data.records.map((record) => record.id).filter((id) => !data.order.includes(id))]
    const pages: Page[] = []
    const seen = new Set<string>()
    for (const id of orderedIds) {
      if (seen.has(id)) continue
      const record = recordById.get(id)
      if (!record) continue
      seen.add(id)
      const background = backgroundById.get(id)
      pages.push(background ? { ...record, background } : { ...record })
    }
    saved = new Map(pages.map((page) => [page.id, { ref: page, record: recordOf(page), background: page.background }]))
    savedOrder = pages.map((page) => page.id)
    return pages
  } finally { db.close() }
}

export async function savePages(pages: Page[]): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([PAGES, BACKGROUNDS, META], 'readwrite')
      const pageStore = tx.objectStore(PAGES)
      const backgroundStore = tx.objectStore(BACKGROUNDS)
      const ids = pages.map((page) => page.id)
      const present = new Set(ids)
      for (const page of pages) {
        const previous = saved.get(page.id)
        // Las páginas y fondos que no cambiaron se conservan tal cual: solo se escribe lo editado.
        if (previous && previous.ref === page) continue
        pageStore.put(recordOf(page))
        if (!previous || previous.background !== page.background) {
          if (page.background) {
            const stored: StoredBackground = { pageId: page.id, background: page.background }
            backgroundStore.put(stored)
          } else if (previous?.background) {
            backgroundStore.delete(page.id)
          }
        }
      }
      for (const id of savedOrder) {
        if (!present.has(id)) {
          pageStore.delete(id)
          backgroundStore.delete(id)
        }
      }
      const orderChanged = ids.length !== savedOrder.length || ids.some((id, index) => id !== savedOrder[index])
      if (orderChanged) tx.objectStore(META).put(ids, ORDER_KEY)
      tx.oncomplete = () => {
        saved = new Map(pages.map((page) => [page.id, { ref: page, record: recordOf(page), background: page.background }]))
        savedOrder = ids
        resolve()
      }
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
