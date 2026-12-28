import { useEffect, useState } from 'react'
import { searchApple, searchAudius, searchJamendo, searchYouTube, searchOpenverse } from './onlineSearch'
import type { SearchSource, OnlineTrack } from './onlineSearch'

type SearchState = { query: string; status: 'idle' | 'loading' | 'ready' | 'error'; tracks: OnlineTrack[]; error?: string }
const cache = new Map<string, { expires: number; tracks: OnlineTrack[] }>()
const CACHE_TTL = 5 * 60 * 1000

export function useCatalogSearch(source: SearchSource, query: string, enabled: boolean, retry: number, clientId = ''): SearchState {
  const [state, setState] = useState<SearchState>({ query: '', status: 'idle', tracks: [] })
  useEffect(() => {
    if (!enabled || query.length < 2) {
      setState({ query, status: 'idle', tracks: [] })
      return
    }
    const key = source + ':' + clientId + ':' + query.toLocaleLowerCase()
    const cached = cache.get(key)
    if (cached && cached.expires > Date.now()) {
      setState({ query, status:'ready', tracks:cached.tracks })
      return
    }
    let cancelled = false
    const controller = new AbortController()
    let timeout: number | undefined
    setState({ query, status: 'loading', tracks: [] })
    const fn = source === 'Audius' ? searchAudius : source === 'Jamendo' ? (q:string,signal:AbortSignal)=>searchJamendo(q,signal,clientId) : source==='YouTube' ? (q:string,signal:AbortSignal)=>searchYouTube(q,signal,clientId) : source==='Openverse' ? searchOpenverse : searchApple
    const timer = window.setTimeout(() => {
      timeout = window.setTimeout(() => controller.abort(), 15000)
      void fn(query, controller.signal).then(tracks => {
        if (cancelled) return
        if (cache.size > 100) cache.clear()
        cache.set(key,{expires:Date.now()+CACHE_TTL,tracks})
        setState({ query, status:'ready', tracks })
      }).catch(error => {
        if (!cancelled) setState({ query, status:'error', tracks:[],
          error:controller.signal.aborted ? 'Каталог не ответил вовремя.' :
            error instanceof Error && ['Слишком много запросов. Попробуй чуть позже.','Проверь Client ID Jamendo.','YouTube: проверь API key или лимит запросов.'].includes(error.message) ? error.message :
            'Нет связи с каталогом. Попробуй ещё раз.' })
      }).finally(()=>window.clearTimeout(timeout))
    }, source === 'Audius' ? 450 : 950)
    return () => { cancelled = true; window.clearTimeout(timer); window.clearTimeout(timeout); controller.abort() }
  }, [source, query, enabled, retry, clientId])
  if(!enabled||query.length<2)return {query,status:'idle',tracks:[]}
  return state.query === query ? state : { query, status:enabled?'loading':'idle', tracks:[] }
}
