import { parseBlob } from 'music-metadata'

/** Data stored only on this device, in the current browser's IndexedDB. */
export interface StoredTrack {
  id: string
  title: string
  artist: string
  album: string
  duration: number
  color: string
  audio: Blob
  artwork?: Blob
  fileName: string
  size: number
  addedAt: number
  origin?: { id:string;source:string;href:string;license?:string }
}

const DB_NAME = 'zifa-music-library'
const STORE = 'tracks'

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть медиатеку'))
    request.onblocked = () => reject(new Error('Закрой другие вкладки ZIFA MUSIC'))
  })
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openLibrary()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = action(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Ошибка медиатеки'))
      tx.onabort = () => reject(tx.error ?? new Error('Операция с медиатекой отменена'))
    })
  } finally {
    db.close()
  }
}

export async function readStoredTracks(): Promise<StoredTrack[]> {
  const records = await transaction<StoredTrack[]>('readonly', store => store.getAll())
  return records.sort((a, b) => b.addedAt - a.addedAt)
}
export async function saveStoredTrack(track: StoredTrack): Promise<void> {
  await transaction('readwrite', store => store.put(track))
}
export async function deleteStoredTrack(id: string): Promise<void> {
  await transaction('readwrite', store => store.delete(id))
}

export async function saveDuration(id: string, duration: number): Promise<void> {
  const db = await openLibrary()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const req = store.get(id)
      req.onsuccess = () => {
        const track: StoredTrack | undefined = req.result
        if (track) store.put({ ...track, duration })
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Ошибка сохранения длительности'))
      tx.onabort = () => reject(tx.error ?? new Error('Операция отменена'))
    })
  } finally { db.close() }
}

export const fileId = (file: File) => 'local:' + file.name + ':' + file.size + ':' + file.lastModified
export const supportedFile = (file: File) =>
  file.type.startsWith('audio/') || /\.(mp3|flac|m4a|aac|wav|ogg|opus|aiff)$/i.test(file.name)

async function artworkColor(blob: Blob): Promise<string | undefined> {
  if (typeof createImageBitmap === 'undefined') return undefined
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 16
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined
    ctx.drawImage(bitmap, 0, 0, 16, 16)
    const { data } = ctx.getImageData(0, 0, 16, 16)
    let r = 0, g = 0, b = 0, count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 180) continue
      r += data[i]; g += data[i + 1]; b += data[i + 2]; count++
    }
    if (!count) return undefined
    return '#' + [r, g, b].map(v => Math.round(v / count).toString(16).padStart(2, '0')).join('')
  } finally { bitmap.close() }
}

export async function readLocalFile(file: File, fallbackColor: string): Promise<StoredTrack> {
  const name = file.name.replace(/\.[^.]+$/, '')
  const parts = name.split(' - ')
  const track: StoredTrack = {
    id: fileId(file),
    title: parts.length > 1 ? parts.slice(1).join(' - ') : name,
    artist: parts.length > 1 ? parts[0] : 'Неизвестный исполнитель',
    album: 'Без альбома',
    duration: 0,
    color: fallbackColor,
    audio: file,
    fileName: file.name,
    size: file.size,
    addedAt: Date.now(),
  }
  try {
    const { common, format } = await parseBlob(file, { duration: true })
    track.title = common.title?.trim() || track.title
    track.artist = common.artist?.trim() || common.artists?.join(', ') || track.artist
    track.album = common.album?.trim() || track.album
    if (typeof format.duration === 'number' && Number.isFinite(format.duration)) {
      track.duration = Math.max(0, format.duration)
    }
    // Only use embedded raster images; no external lookup or upload.
    const raster = (common.picture ?? []).filter(pic =>
      /^image\/(jpeg|jpg|png|webp|gif|bmp)$/i.test(pic.format) && pic.data.byteLength > 0,
    )
    const picture = raster.find(pic => pic.type?.toLowerCase().includes('front')) ?? raster[0]
    if (picture) {
      const bytes = new Uint8Array(picture.data)
      track.artwork = new Blob([bytes.buffer], { type: picture.format })
      try { track.color = await artworkColor(track.artwork) || track.color } catch { /* neutral fallback */ }
    }
  } catch {
    // A damaged or untagged file is still importable; playback is tested by the browser.
  }
  return track
}
