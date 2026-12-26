import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, TouchEvent } from 'react'
import {
  ArrowLeft, AudioLines, ChevronRight, CirclePlus, CloudRain, Download, ExternalLink,
  FolderOpen, Heart, House, Leaf, Library, Moon, MoreHorizontal, Music2,
  Pause, Play, Repeat, Search, Shuffle, SkipBack, SkipForward, Sun, Trash2, X, Zap,
} from 'lucide-react'
import './App.css'
import {
  readStoredTracks, saveStoredTrack, deleteStoredTrack, saveDuration,
  readLocalFile, fileId, supportedFile,
} from './musicStorage'
import type { StoredTrack } from './musicStorage'
import { readOnlineFavorites, writeOnlineFavorites } from './onlineSearch'
import { useCatalogSearch } from './useCatalogSearch'
import type { OnlineSource, OnlineTrack } from './onlineSearch'

type Mood = 'all' | 'calm' | 'energy' | 'sad' | 'love' | 'focus' | 'sleep'
type Track = {
  id: string; title: string; artist: string; album: string;
  source: string; mood: Mood; color: string; duration: number; url?: string
  artwork?: string; stored?: boolean; size?: number; fileName?: string
}
type Screen = 0 | 1 | 2
type Collection = 'favorites' | 'albums' | 'files'

const demo: Track[] = [
  { id:'d1', title:'Soft Morning', artist:'North Window', album:'Morning sketches', source:'Jamendo', mood:'calm', color:'#b5c6b1', duration:222 },
  { id:'d2', title:'City in Motion', artist:'Paper Streets', album:'City lights', source:'Audius', mood:'energy', color:'#d8b68f', duration:195 },
  { id:'d3', title:'Blue Hour', artist:'Still Water', album:'Blue hour', source:'SoundCloud', mood:'sad', color:'#a4b6c7', duration:254 },
  { id:'d4', title:'Sunday Letters', artist:'June & Co.', album:'Morning sketches', source:'Jamendo', mood:'love', color:'#d8b5aa', duration:201 },
  { id:'d5', title:'Quiet Pages', artist:'North Window', album:'Quiet room', source:'Audius', mood:'focus', color:'#aeb7a5', duration:283 },
  { id:'d6', title:'Night Bloom', artist:'Still Water', album:'Night bloom', source:'SoundCloud', mood:'sleep', color:'#b4bacc', duration:245 },
  { id:'d7', title:'Open Roads', artist:'Paper Streets', album:'City lights', source:'Jamendo', mood:'energy', color:'#cbbfa4', duration:218 },
  { id:'d8', title:'Warm Light', artist:'June & Co.', album:'Morning sketches', source:'Audius', mood:'calm', color:'#d5c7ac', duration:186 },
]
const moods = [
  { id:'all', label:'Все', Icon:Music2 },
  { id:'calm', label:'Спокойно', Icon:Leaf },
  { id:'energy', label:'Энергия', Icon:Zap },
  { id:'sad', label:'Грусть', Icon:CloudRain },
  { id:'love', label:'Романтика', Icon:Heart },
  { id:'focus', label:'Фокус', Icon:Sun },
  { id:'sleep', label:'Сон', Icon:Moon },
] as const

const clock = (s: number) => {
  const n = Number.isFinite(s) ? Math.max(0, Math.floor(s)) : 0
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('zifa.v1.favorites') || '[]')
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}
function Cover({ track, large = false }: { track: Track; large?: boolean }) {
  return <div className={'cover' + (large ? ' cover-large' : '')}
    style={{ '--cover-color': track.color } as CSSProperties} aria-hidden="true">
    <span className="cover-disc"><Music2 size={large ? 40 : 19} strokeWidth={1.4}/></span>
    {track.artwork && <img key={track.artwork} className="cover-image" src={track.artwork} alt="" onError={e => { e.currentTarget.hidden = true }} />}
  </div>
}

function localTrack(record: StoredTrack, stored: boolean, urls: string[]): Track {
  const url = URL.createObjectURL(record.audio)
  const artwork = record.artwork ? URL.createObjectURL(record.artwork) : undefined
  urls.push(url)
  if (artwork) urls.push(artwork)
  return {
    id: record.id, title: record.title, artist: record.artist, album: record.album,
    source: 'Мои файлы', mood: 'all', color: record.color, duration: record.duration,
    url, artwork, stored, size: record.size, fileName: record.fileName,
  }
}

function App() {
  const [screen, setScreen] = useState<Screen>(0)
  const [tracks, setTracks] = useState<Track[]>(demo)
  const [current, setCurrent] = useState<Track>(demo[0])
  const [mood, setMood] = useState<Mood>('all')
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [source, setSource] = useState('Все')
  const [audiusRetry, retryAudius] = useState(0)
  const [appleRetry, retryApple] = useState(0)
  const [onlineFavorites, setOnlineFavorites] = useState<OnlineTrack[]>(readOnlineFavorites)
  const [favorites, setFavorites] = useState<string[]>(readFavorites)
  const [collection, setCollection] = useState<Collection>('favorites')
  const [album, setAlbum] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [length, setLength] = useState(current.duration)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [menu, setMenu] = useState<Track | null>(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [importStatus, setImportStatus] = useState('')
  const importLock = useRef(false)
  const activeTrackId = useRef(demo[0].id)
  const audio = useRef<HTMLAudioElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const urls = useRef<string[]>([])
  const noticeTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    try { localStorage.setItem('zifa.v1.favorites', JSON.stringify(favorites)) } catch { /* private mode */ }
  }, [favorites])
  // Restore local audio files from IndexedDB without autoplay.
  useEffect(() => {
    let cancelled = false
    const player = audio.current
    const objectUrls = urls.current
    void readStoredTracks().then(records => {
      if (cancelled) return
      const restored = records.map(record => localTrack(record, true, objectUrls))
      setTracks([...restored, ...demo])
      if (restored.length) {
        let last = ''
        try { last = localStorage.getItem('zifa.v1.lastTrack') || '' } catch { /* private mode */ }
        const next = restored.find(t => t.id === last) ?? restored[0]
        activeTrackId.current = next.id
        setCurrent(next); setLength(next.duration); setElapsed(0)
        if (player && next.url) player.src = next.url
      }
    }).catch(() => {
      if (!cancelled) setNotice('Локальная медиатека недоступна. Проверь настройки хранилища браузера.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
      player?.pause()
      objectUrls.forEach(url => URL.revokeObjectURL(url))
      objectUrls.length = 0
      window.clearTimeout(noticeTimer.current)
    }
  }, [])

  const searchTerm = query.trim()
  const showLocal = source === 'Все' || source === 'Мои файлы'
  const showAudius = source === 'Все' || source === 'Audius'
  const showApple = source === 'Все' || source === 'Apple Music'
  const audius = useCatalogSearch('Audius', searchTerm, screen === 0 && showAudius, audiusRetry)
  const apple = useCatalogSearch('Apple Music', searchTerm, screen === 0 && showApple, appleRetry)

  const toast = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500)
  }
  const navigate = (next: Screen) => {
    setScreen(next); setExpanded(false); setMenu(null)
  }
  const like = (track: Track) => {
    setFavorites(previous => previous.includes(track.id)
      ? previous.filter(id => id !== track.id) : [...previous, track.id])
  }

  const saveOnline = (track: OnlineTrack) => {
    const exists = onlineFavorites.some(t => t.id === track.id)
    const next = exists ? onlineFavorites.filter(t => t.id !== track.id) : [track, ...onlineFavorites]
    try {
      writeOnlineFavorites(next)
      setOnlineFavorites(next)
      toast(exists ? 'Удалено из избранного.' : 'Добавлено в избранное. Для прослушивания нужен интернет.')
    } catch {
      toast('Не удалось сохранить ссылку. Проверь доступ к хранилищу браузера.')
    }
  }

  const select = (track: Track, autoplay = true) => {
    const player = audio.current
    activeTrackId.current = track.id
    setCurrent(track); setElapsed(0); setLength(track.duration); setPlaying(false)
    if (track.stored) {
      try { localStorage.setItem('zifa.v1.lastTrack', track.id) } catch { /* private mode */ }
    }
    if (!player) return
    player.pause()
    if (!track.url) {
      player.removeAttribute('src'); player.load()
      if (autoplay) toast('Демо-трек без аудио. Добавь собственный файл для прослушивания.')
      return
    }
    player.src = track.url
    if (autoplay) void player.play().catch(() => toast('Не удалось воспроизвести файл. Проверь его формат.'))
  }
  const playPause = () => {
    const player = audio.current
    if (!current.url || !player) { toast('Добавь свой MP3 или FLAC, чтобы включить музыку.'); return }
    if (!player.paused) player.pause()
    else void player.play().catch(() => toast('Воспроизведение недоступно.'))
  }
  const queue = current.url ? tracks.filter(t => t.url) : tracks.filter(t => !t.url)
  const step = (direction: number) => {
    if (!queue.length) return
    const index = queue.findIndex(t => t.id === current.id)
    const candidates = queue.filter(t => t.id !== current.id)
    if (shuffle && candidates.length) {
      select(candidates[Math.floor(Math.random() * candidates.length)])
    } else {
      select(queue[(index + direction + queue.length) % queue.length])
    }
  }
  const seek = (seconds: number) => {
    if (!current.url || !audio.current || !Number.isFinite(audio.current.duration)) return
    audio.current.currentTime = seconds
    setElapsed(seconds)
  }
  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(supportedFile)
    event.target.value = ''
    if (importLock.current || loading) return
    const known = new Set(tracks.map(t => t.id))
    const pending = files.filter(file => {
      const id = fileId(file)
      if (known.has(id)) return false
      known.add(id)
      return true
    })
    if (!pending.length) { toast('Новых поддерживаемых файлов нет.'); return }
    importLock.current = true
    setImporting(true)
    const added: Track[] = []
    let unsaved = 0
    try {
      for (const [index, file] of pending.entries()) {
        setImportStatus(`Добавление музыки: ${index + 1} из ${pending.length}`)
        const record = await readLocalFile(file, ['#c2cbb8','#d7c0a5','#b8c5cc'][index % 3])
        let stored = true
        try { await saveStoredTrack(record) } catch { stored = false; unsaved++ }
        added.push(localTrack(record, stored, urls.current))
      }
      setTracks(prev => [...added, ...prev])
      setMood('all'); setQuery(''); setExpanded(false); setScreen(0)
      // A file import is asynchronous. Select without starting sound; clicking a track starts playback.
      if (activeTrackId.current.startsWith('d')) select(added[0], false)
      toast(unsaved
        ? `Добавлено: ${added.length}. Не сохранено в памяти: ${unsaved}. Эти файлы доступны только до перезагрузки.`
        : `Добавлено и сохранено на устройстве: ${added.length}.`)
    } catch {
      if (added.length) setTracks(prev => [...added, ...prev])
      toast('Не удалось обработать часть файлов. Попробуй добавить их по одному.')
    } finally {
      setImporting(false); setImportStatus(''); importLock.current = false
    }
  }

  const removeLocalTrack = async (track: Track) => {
    if (!track.url || !window.confirm(`Удалить «${track.title}» из ZIFA MUSIC? Исходный файл на устройстве останется.`)) return
    try {
      if (track.stored) await deleteStoredTrack(track.id)
      if (activeTrackId.current === track.id) select(tracks.find(t => t.id !== track.id && t.url) ?? demo[0], false)
      setTracks(prev => prev.filter(t => t.id !== track.id))
      setFavorites(prev => prev.filter(id => id !== track.id))
      for (const url of [track.url, track.artwork]) {
        if (url) { URL.revokeObjectURL(url); const i = urls.current.indexOf(url); if (i >= 0) urls.current.splice(i, 1) }
      }
      setMenu(null); toast('Трек удалён из медиатеки.')
    } catch { toast('Не удалось удалить файл. Попробуй ещё раз.') }
  }
  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('input, button, .mood-rail')) { start.current = null; return }
    start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }
  }
  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    if (!start.current || expanded || menu) return
    const dx = event.changedTouches[0].clientX - start.current.x
    const dy = event.changedTouches[0].clientY - start.current.y
    start.current = null
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      navigate(Math.max(0, Math.min(2, screen + (dx < 0 ? 1 : -1))) as Screen)
    }
  }

  const text = searchTerm.toLocaleLowerCase()
  const matched = tracks.filter(t => t.url && (!text || [t.title,t.artist,t.album,t.source]
    .join(' ').toLocaleLowerCase().includes(text)))
  const hasRealTracks = tracks.some(t => t.url) || onlineFavorites.length > 0
  const visible = tracks.filter(t => (hasRealTracks ? !!t.url : true) && (mood === 'all' || t.mood === mood))
  const albums = [...new Set(tracks.map(t => t.album))]
  const libraryTracks = collection === 'favorites' ? tracks.filter(t => favorites.includes(t.id))
    : collection === 'files' ? tracks.filter(t => t.url)
    : tracks.filter(t => t.album === album)

  const row = (track: Track) => <div key={track.id} className={'track-row' + (track.id === current.id ? ' current' : '')}>
    <button className="track-main" onClick={() => select(track)} aria-label={'Выбрать ' + track.title}>
      <Cover track={track}/>
      <div className="track-info"><strong>{track.title}</strong><small>{track.artist}</small>
        <span className="source-line"><i className={'source-dot ' + (track.url ? 'local' : track.source.toLowerCase())}/>
          {track.url ? (track.stored ? 'На устройстве' : 'Только в этой сессии') : track.source + ' · демо'}</span>
      </div>
      {track.id === current.id && playing && <AudioLines size={17} className="accent"/>}
      <span className="track-time">{track.duration ? clock(track.duration) : '—'}</span>
    </button>
    <button className={'icon-button tiny ' + (favorites.includes(track.id) ? 'liked' : '')}
      onClick={() => like(track)} aria-label="Избранное"><Heart size={18} fill={favorites.includes(track.id) ? 'currentColor' : 'none'}/></button>
    <button className="icon-button tiny" onClick={() => setMenu(track)} aria-label="Действия с треком"><MoreHorizontal size={19}/></button>
  </div>

  const onlineRow = (track: OnlineTrack) => {
    const liked = onlineFavorites.some(t => t.id === track.id)
    return <div key={track.id} className="online-row">
      <a className="online-track-link" href={track.href} target="_blank" rel="noopener noreferrer"
        aria-label={`Открыть ${track.title} в ${track.source}`}>
        <div className={'cover online-cover '+(track.source === 'Apple Music'?'apple-cover':'')}>
          <span className="cover-disc"><Music2 size={19} strokeWidth={1.4}/></span>
          {track.artwork && <img key={track.artwork} className="cover-image" src={track.artwork} alt="" loading="lazy"
            onError={e => {e.currentTarget.hidden = true}}/>}
        </div>
        <div className="track-info">
          <strong>{track.title}</strong><small>{track.artist}</small>
          <span className="source-line"><i className={'source-dot '+(track.source === 'Audius'?'audius':'apple')}/>{track.source} · онлайн</span>
        </div>
        <span className="track-time">{track.duration ? clock(track.duration) : '—'}</span>
        <span className="online-external" title={`Открыть в ${track.source}`}><ExternalLink size={17}/></span>
      </a>
      <button className={'icon-button tiny '+(liked?'liked':'')} onClick={()=>saveOnline(track)}
        aria-label={`${liked?'Удалить из избранного':'Добавить в избранное'}: ${track.title}`} aria-pressed={liked}>
        <Heart size={19} fill={liked?'currentColor':'none'}/>
      </button>
    </div>
  }

  const catalogGroup = (name: OnlineSource, state: ReturnType<typeof useCatalogSearch>, retry: () => void) =>
    <div className="search-group">
      <div className="search-group-title">
        <span className="online-source"><i className={'source-dot '+(name==='Audius'?'audius':'apple')}/>{name}</span>
        {state.status==='ready' && <span>{state.tracks.length}</span>}
      </div>
      {searchTerm.length < 2 ? <p className="search-empty">Введи минимум два символа.</p> :
        state.status==='error' ? <div className="search-status"><p>{state.error}</p><button className="text-button" onClick={retry}>Повторить</button></div> :
        state.status!=='ready' ? <div className="search-status" role="status"><span className="search-spinner"/>Ищем в {name}…</div> :
        state.tracks.length ? <>
          {(expanded ? state.tracks : state.tracks.slice(0,5)).map(onlineRow)}
          {!expanded && state.tracks.length>5 && <button className="import-button" onClick={()=>setExpanded(true)}>Все результаты {name} <ChevronRight size={16}/></button>}
        </> : <p className="search-empty">Ничего не найдено в {name}.</p>}
    </div>

  return <div className="app-shell">
    <input ref={input} type="file" accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.opus" multiple hidden disabled={loading || importing} onChange={event => { void importFiles(event) }}/>
    <audio ref={audio} loop={repeat} preload="metadata"
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={() => setElapsed(audio.current?.currentTime ?? 0)}
      onLoadedMetadata={() => {
        const duration = audio.current?.duration ?? 0
        if (Number.isFinite(duration)) {
          setLength(duration)
          const id = activeTrackId.current
          setTracks(prev => prev.map(t => t.id === id ? {...t,duration} : t))
          setCurrent(prev => prev.id === id ? {...prev,duration} : prev)
          if (id.startsWith('local:')) void saveDuration(id, duration).catch(() => { /* optional cache */ })
        }
      }}
      onEnded={() => { setPlaying(false); if (!repeat) step(1) }}
      onError={() => setPlaying(false)}/>

    <main className={'screen screen-' + screen} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={() => { start.current = null }}>
      {screen === 0 && <>
        <header className="topbar">
          <div className="wordmark"><span className="brand-mark"><AudioLines size={21}/></span>ZIFA <span>MUSIC</span></div>
          <button className="icon-button" title="Добавить музыку" disabled={loading || importing} onClick={() => input.current?.click()}><CirclePlus size={24}/></button>
        </header>
        <form className="search" onSubmit={event => { event.preventDefault(); setExpanded(true) }}>
          {expanded && <button type="button" className="icon-button" onClick={() => setExpanded(false)} aria-label="Назад"><ArrowLeft size={19}/></button>}
          <Search size={20}/>
          <input aria-label="Поиск музыки" placeholder="Найти музыку" value={query} onChange={event => { setQuery(event.target.value); setSource('Все') }}/>
          {query && <button type="button" className="icon-button tiny" onClick={() => {setQuery('');setSource('Все')}} aria-label="Очистить"><X size={17}/></button>}
        </form>
        {expanded || text ? <section className="search-results">
          <div className="section-heading"><h1>{expanded ? 'Результаты поиска' : 'Быстрый поиск'}</h1>
            {!expanded && <button className="text-button" onClick={() => setExpanded(true)}>Все <ChevronRight size={16}/></button>}</div>
          <div className="chips search-chips">{['Все','Мои файлы','Audius','Apple Music'].map(s =>
            <button key={s} className={s===source?'active':''} onClick={() => setSource(s)}>{s}</button>)}</div>
          {showLocal && <div className="search-group">
            <div className="search-group-title">На устройстве <span>{matched.length}</span></div>
            {(expanded ? matched : matched.slice(0,3)).map(row)}
            {!matched.length && <p className="search-empty">Нет совпадений в личных файлах.</p>}
          </div>}
          {(showAudius || showApple) && searchTerm.length>=2 && <p className="hint online-hint">Сердечко — сохранить. Нажатие на трек — открыть в музыкальном сервисе.</p>}
          {showAudius && catalogGroup('Audius',audius,()=>retryAudius(n=>n+1))}
          {showApple && catalogGroup('Apple Music',apple,()=>retryApple(n=>n+1))}
          {source==='Все' && searchTerm.length>=2 && <div className="search-group external-search">
            <div className="search-group-title">Искать также на сайтах</div>
            {[
              ['YouTube Music','https://music.youtube.com/search?q='],
              ['Spotify','https://open.spotify.com/search/'],
              ['SoundCloud','https://soundcloud.com/search/sounds?q='],
            ].map(([name,url])=><a key={name} href={url+encodeURIComponent(searchTerm)} target="_blank" rel="noopener noreferrer">{name}<ExternalLink size={15}/></a>)}
          </div>}
        </section> : <div className="home-layout">
          <aside className="mood-rail" aria-label="Настроение">
            {moods.map(({id,label,Icon}) => <button key={id} className={'mood-button '+(mood === id ? 'active' : '')}
              onClick={() => setMood(id)} title={label}><Icon size={22} strokeWidth={1.65}/><span>{label}</span></button>)}
          </aside>
          <section className="track-list">
            <div className="section-heading"><h1>{mood==='all'?'Моя музыка':moods.find(m=>m.id===mood)?.label}</h1><span className="count">{visible.length + (mood==='all'?onlineFavorites.length:0)}</span></div>
            <p className="hint">{loading ? 'Загрузка медиатеки…' : importing ? importStatus : hasRealTracks ? 'Личные файлы и сохранённые треки' : 'Демо-коллекция'}</p>
            {visible.map(row)}
            {mood==='all' && onlineFavorites.length>0 && <div className="saved-online-group">
              <div className="search-group-title">Сохранённые онлайн <span>{onlineFavorites.length}</span></div>
              {onlineFavorites.map(onlineRow)}
            </div>}
            {!visible.length && !(mood==='all' && onlineFavorites.length) && <div className="empty">В этой подборке пока нет музыки.</div>}
            <button className="import-button" disabled={loading || importing} onClick={() => input.current?.click()}><CirclePlus size={19}/> Добавить свои MP3 / FLAC</button>
          </section>
        </div>}
      </>}
      {screen === 1 && <section className="player" style={{ '--player-tint': current.color } as CSSProperties}>
        <header className="topbar"><button className="icon-button" onClick={() => navigate(0)} aria-label="Главная"><ArrowLeft size={22}/></button>
          <span className="player-label">Сейчас играет</span>
          <button className="icon-button" onClick={() => setMenu(current)} aria-label="Настройки трека"><MoreHorizontal size={24}/></button>
        </header>
        <div className="player-content">
          <Cover track={current} large/>
          <div className="song-heading"><div><h1>{current.title}</h1><p>{current.artist}</p></div>
            <button className={'icon-button '+(favorites.includes(current.id)?'liked':'')} onClick={() => like(current)} aria-label="Избранное"><Heart size={26} fill={favorites.includes(current.id)?'currentColor':'none'}/></button></div>
          <div className="track-origin">{current.url ? (current.stored ? 'Личный файл · на устройстве' : 'Личный файл · только в этой сессии') : current.source+' · демонстрационный трек без аудио'}</div>
          <input aria-label="Перемотка" className="seek" type="range" min={0} max={length || 1}
            value={Math.min(elapsed,length || 1)} disabled={!current.url} onChange={event => seek(Number(event.target.value))}/>
          <div className="times"><span>{clock(elapsed)}</span><span>{clock(length)}</span></div>
          <div className="play-controls">
            <button className={'icon-button '+(shuffle?'accent':'')} onClick={() => setShuffle(!shuffle)} aria-label="Случайный порядок" aria-pressed={shuffle}><Shuffle size={22}/></button>
            <button className="icon-button" onClick={() => step(-1)} aria-label="Предыдущий"><SkipBack size={28} fill="currentColor"/></button>
            <button className="play-large" onClick={playPause} aria-label={playing?'Пауза':'Воспроизвести'}>{playing?<Pause size={31} fill="currentColor"/>:<Play size={31} fill="currentColor"/>}</button>
            <button className="icon-button" onClick={() => step(1)} aria-label="Следующий"><SkipForward size={28} fill="currentColor"/></button>
            <button className={'icon-button '+(repeat?'accent':'')} onClick={() => setRepeat(!repeat)} aria-label="Повтор" aria-pressed={repeat}><Repeat size={22}/></button>
          </div>
          {!current.url && <button className="import-button" disabled={loading || importing} onClick={() => input.current?.click()}><CirclePlus size={19}/> Добавить настоящий аудиофайл</button>}
        </div>
      </section>}
      {screen === 2 && <section className="library-screen">
        <header className="topbar"><h1>Моя музыка</h1><button className="icon-button" disabled={loading || importing} onClick={() => input.current?.click()} title="Добавить файлы"><CirclePlus size={24}/></button></header>
        <div className="chips library-chips">
          {([{id:'favorites',label:'Избранное'},{id:'albums',label:'Альбомы'},{id:'files',label:'Мои файлы'}] as const).map(c =>
            <button key={c.id} className={collection===c.id?'active':''} onClick={()=>{setCollection(c.id);setAlbum(null)}}>{c.label}</button>)}
        </div>
        {collection==='files' && <p className="hint">{loading ? 'Загрузка…' : importing ? importStatus : `${tracks.filter(t => t.stored).length} сохранено · ${(tracks.reduce((sum, t) => sum + (t.stored ? t.size ?? 0 : 0), 0) / 1048576).toFixed(1)} МБ`}</p>}
        {collection==='albums' && !album ? <div className="album-grid">
          {albums.map(name => { const group=tracks.filter(t=>t.album===name); return <button key={name} className="album-card" onClick={()=>setAlbum(name)}><Cover track={group[0]} large/><strong>{name}</strong><small>{group.length} треков</small></button> })}
        </div> : <>
          {album && collection==='albums' && <button className="text-button back-link" onClick={()=>setAlbum(null)}><ArrowLeft size={17}/>{album}</button>}
          {libraryTracks.map(row)}
          {collection==='favorites' && onlineFavorites.length>0 && <div className="saved-online-group">
            <div className="search-group-title">Онлайн <span>{onlineFavorites.length}</span></div>
            {onlineFavorites.map(onlineRow)}
          </div>}
          {!libraryTracks.length && !(collection==='favorites' && onlineFavorites.length) && <div className="empty"><Heart size={30} strokeWidth={1.3}/><p>{collection==='favorites'?'Нажми на сердечко рядом с любимым треком.':'Добавь собственные аудиофайлы.'}</p></div>}
        </>}
      </section>}

    </main>
    <div className="bottom">
      {importing && <div className="import-status" role="status">{importStatus}</div>}
      {notice && !importing && <div role="status" className="notice">{notice}<button className="icon-button tiny" onClick={()=>setNotice('')} aria-label="Закрыть"><X size={16}/></button></div>}
      {screen!==1 && <div className="mini-player">
        <div className="mini-progress" style={{width: (length ? Math.min(100,elapsed/length*100) : 0)+'%'}}/>
        <button className="mini-title" onClick={()=>navigate(1)}><Cover track={current}/><span><strong>{current.title}</strong><small>{current.artist}</small></span></button>
        <button className="icon-button" onClick={playPause} aria-label={playing?'Пауза':'Воспроизвести'}>{playing?<Pause size={23} fill="currentColor"/>:<Play size={23} fill="currentColor"/>}</button>
        <button className="icon-button" onClick={()=>step(1)} aria-label="Следующий"><SkipForward size={23} fill="currentColor"/></button>
      </div>}
      <nav className="navigation" aria-label="Основные экраны">
        {([{Icon:House,label:'Главная'},{Icon:AudioLines,label:'Плеер'},{Icon:Library,label:'Моя музыка'}] as const).map(({Icon,label},i) =>
          <button key={label} className={screen===i?'active':''} onClick={()=>navigate(i as Screen)} aria-current={screen===i?'page':undefined}><Icon size={23} strokeWidth={screen===i?2:1.7}/><span>{label}</span></button>)}
      </nav>
    </div>
    {menu && <div className="modal-backdrop" onClick={()=>setMenu(null)}>
      <section className="track-menu" role="dialog" aria-label="Действия с треком" aria-modal="true" onClick={event=>event.stopPropagation()}>
        <div className="menu-heading"><Cover track={menu}/><div><strong>{menu.title}</strong><small>{menu.artist}</small></div><button className="icon-button" onClick={()=>setMenu(null)} aria-label="Закрыть"><X size={21}/></button></div>
        <button onClick={()=>{if (menu.id !== current.id) select(menu);navigate(1)}}><Play size={20}/> Открыть проигрыватель</button>
        <button onClick={()=>{like(menu);setMenu(null)}}><Heart size={20}/>{favorites.includes(menu.id)?'Убрать из избранного':'В избранное'}</button>
        <button onClick={()=>{toast(menu.url?(menu.stored?'Файл сохранён в памяти этого браузера.':'Файл доступен только в этой сессии.'):'Скачивание появится после подключения разрешённых источников.');setMenu(null)}}><Download size={20}/> Автономное прослушивание</button>
        <button onClick={()=>{toast(menu.url ? (menu.fileName || 'Личный файл') : 'Источник: '+menu.source+' (тестовая запись)');setMenu(null)}}><FolderOpen size={20}/> Информация о файле</button>
        {menu.url && <button className="delete-track" onClick={()=>{void removeLocalTrack(menu)}}><Trash2 size={20}/> Удалить из медиатеки</button>}
      </section>
    </div>}
  </div>
}

export default App
