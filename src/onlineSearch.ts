/** Public track metadata and official website links. No audio is downloaded. */
export type OnlineSource = 'Audius' | 'Apple Music'
export interface OnlineTrack {
  id: string
  title: string
  artist: string
  duration: number
  artwork?: string
  href: string
  source: OnlineSource
}

function secureImage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : undefined
  } catch { return undefined }
}

function officialLink(value: unknown, source: OnlineSource): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value, source === 'Audius' ? 'https://audius.co' : 'https://music.apple.com')
    const hosts = source === 'Audius' ? ['audius.co', 'www.audius.co'] : ['music.apple.com', 'itunes.apple.com']
    if (url.protocol === 'https:' && hosts.includes(url.hostname) && url.pathname !== '/') return url.href
  } catch { /* skip malformed links */ }
  return undefined
}

const translations: Record<string, string> = {
  'джаз':'jazz','рок':'rock','классика':'classical','электроника':'electronic',
  'эмбиент':'ambient','фортепиано':'piano','пианино':'piano','блюз':'blues',
  'рэп':'rap','хип-хоп':'hip hop','инструментальная':'instrumental',
}
const letters: Record<string,string> = {
  'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l',
  'м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch',
  'ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
  'ә':'a','ғ':'g','қ':'q','ң':'ng','ө':'o','ұ':'u','ү':'u','і':'i','һ':'h',
}
function transliterate(value: string): string {
  return [...value.toLocaleLowerCase()].map(c => letters[c] ?? c).join('')
}

async function readResponse(endpoint: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(endpoint, { signal, credentials: 'omit', headers: { Accept: 'application/json' } })
  if (response.status === 429) throw new Error('Слишком много запросов. Попробуй чуть позже.')
  if (!response.ok) throw new Error('Каталог временно недоступен.')
  return response.json()
}

async function audiusQuery(query: string, signal: AbortSignal): Promise<OnlineTrack[]> {
  const endpoint = new URL('https://api.audius.co/v1/tracks/search')
  endpoint.searchParams.set('query', query.trim())
  endpoint.searchParams.set('limit', '25')
  const payload = await readResponse(endpoint, signal)
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new Error('Audius вернул неожиданный ответ.')
  }
  const result: OnlineTrack[] = []
  const seen = new Set<string>()
  for (const raw of payload.data) {
    if (!raw || typeof raw !== 'object' || raw.is_unlisted === true || raw.is_delete === true || raw.is_available === false) continue
    if (typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim() || seen.has(raw.id)) continue
    const href = officialLink(raw.permalink, 'Audius')
    if (!href) continue
    seen.add(raw.id)
    const artist = typeof raw.user?.name === 'string' && raw.user.name.trim() ? raw.user.name : 'Неизвестный исполнитель'
    result.push({
      id: 'audius:' + raw.id, title: raw.title.trim(), artist,
      duration: typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? Math.max(0, raw.duration) : 0,
      artwork: secureImage(raw.artwork?.['150x150'] ?? raw.artwork?.['480x480']),
      href, source: 'Audius',
    })
  }
  return result
}
export async function searchAudius(query: string, signal: AbortSignal): Promise<OnlineTrack[]> {
  const term = translations[query.toLocaleLowerCase()] ?? query
  const results = await audiusQuery(term, signal)
  const latin = transliterate(term)
  if (!results.length && latin !== term.toLocaleLowerCase() && latin.trim()) return audiusQuery(latin, signal)
  return results
}

export async function searchApple(query: string, signal: AbortSignal): Promise<OnlineTrack[]> {
  const endpoint = new URL('https://itunes.apple.com/search')
  endpoint.searchParams.set('term', translations[query.toLocaleLowerCase()] ?? query)
  endpoint.searchParams.set('country', 'KZ')
  endpoint.searchParams.set('media', 'music')
  endpoint.searchParams.set('entity', 'song')
  endpoint.searchParams.set('limit', '25')
  const payload = await readResponse(endpoint, signal)
  if (!payload || typeof payload !== 'object' || !('results' in payload) || !Array.isArray(payload.results)) {
    throw new Error('Apple вернул неожиданный ответ.')
  }
  const result: OnlineTrack[] = []
  const seen = new Set<number>()
  for (const raw of payload.results) {
    if (!raw || typeof raw !== 'object' || raw.kind !== 'song' || typeof raw.trackId !== 'number' ||
      typeof raw.trackName !== 'string' || !raw.trackName.trim() || seen.has(raw.trackId)) continue
    const href = officialLink(raw.trackViewUrl, 'Apple Music')
    if (!href) continue
    seen.add(raw.trackId)
    result.push({
      id: 'apple:' + raw.trackId, title: raw.trackName.trim(),
      artist: typeof raw.artistName === 'string' && raw.artistName.trim() ? raw.artistName : 'Неизвестный исполнитель',
      duration: typeof raw.trackTimeMillis === 'number' && Number.isFinite(raw.trackTimeMillis) ? Math.max(0, raw.trackTimeMillis / 1000) : 0,
      // Apple promotional images and audio previews are not used.
      href, source: 'Apple Music',
    })
  }
  return result
}

const BOOKMARK_KEY = 'zifa.v1.onlineFavorites'
export function readOnlineFavorites(): OnlineTrack[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    const seen = new Set<string>()
    const result: OnlineTrack[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || seen.has(item.id) ||
        typeof item.title !== 'string' || typeof item.artist !== 'string' || typeof item.duration !== 'number' ||
        !Number.isFinite(item.duration) || (item.source !== 'Audius' && item.source !== 'Apple Music')) continue
      const href = officialLink(item.href, item.source)
      if (!href) continue
      seen.add(item.id)
      result.push({ id:item.id, title:item.title, artist:item.artist, duration:Math.max(0,item.duration),
        source:item.source, href, artwork:item.source === 'Audius' ? secureImage(item.artwork) : undefined })
    }
    return result
  } catch { return [] }
}
export function writeOnlineFavorites(items: OnlineTrack[]): void {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(items))
}
