import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties } from 'react'
import {
  ArrowLeft, AudioLines, Check, ChevronRight, CirclePlus, CloudRain, Download, ExternalLink, KeyRound, Settings,
  FolderOpen, Heart, History, Leaf, Moon, MoreHorizontal, Music2, Headphones, Guitar, Mic, Piano,
  Pause, Play, Repeat, Repeat1, ListMusic, ListPlus, ChevronUp, ChevronDown, Pencil, RefreshCw, Search, Shuffle, SkipBack, SkipForward, Sun, Trash2, X, Zap,
} from 'lucide-react'
import './App.css'
import {OrnamentLoader} from './OrnamentLoader'
import {ShanyrakIcon,IrekIcon,KoshkarIcon} from './ZifaIcons'
import {
  readStoredTracks, saveStoredTrack, deleteStoredTrack, saveDuration,
  readLocalFile, fileId, supportedFile,
} from './musicStorage'
import type { StoredTrack } from './musicStorage'
import { readOnlineFavorites, writeOnlineFavorites, trackFromLink, getEmbed } from './onlineSearch'
import { useCatalogSearch } from './useCatalogSearch'
import type { OnlineSource, OnlineTrack, SearchSource } from './onlineSearch'
import {SEARCH_CATALOGS,catalogCredential,readSearchSources,writeSearchSources,WEB_SEARCH_SITES,readWebSearchSites,writeWebSearchSites,catalogWebsite,webSearchWebsite} from './searchSources'
import type {WebSearchSite} from './searchSources'
import { configureApple, getAppleInstance, onlineBackend, streamEndpoint, resolveStream, validDeveloperToken } from './onlinePlayback'

import {downloadableCandidate, offlineId, saveAllowedAudio} from './allowedDownloads'
import {findDuplicates, sameRecording} from './trackMatches'
import {registerOfflineApp} from './offlineApp'
import youtubeIcon from './youtube-icon.png'
import {matchesMood,tasteProfile,useRecommendations,discoveryGenres} from './recommendations'
import {DiscoveryShelf,DiscoveryFeed} from './DiscoveryShelf'
import type {Mood,DiscoveryGenre} from './recommendations'
import {readSearchHistory,saveSearchHistory,clearSearchHistory,matchingSearchHistory,readListeningHistory,recordListen,requestDurableStorage} from './userPreferences'
import type {TasteTrack} from './userPreferences'

import {makeQueue,advanceQueue,cycleRepeat} from './queueEngine'
import type {RepeatMode,QueueState} from './queueEngine'
import {readPlaylists,savePlaylists,makePlaylist,entryFor} from './playlists'
import type {Playlist,PlaylistEntry} from './playlists'
import {useMediaSession} from './mediaSession'
import {tryKindMessage,kindMessageExamples,claimNewYear,playKindSound} from './easterEggs'
import {Marquee,useEdgeBounce} from './MobileUX'
import {readPlayerMemory,savePlayerMemory} from './playerMemory'
import type {SessionItem} from './playerMemory'

const APP_VERSION='1.0.6'

type Track = {
  id: string; title: string; artist: string; album: string;
  source: string; mood: Mood; color: string; duration: number; url?: string
  artwork?: string; online?: OnlineTrack; addedAt?:number; stored?: boolean; size?: number; fileName?: string; origin?: StoredTrack['origin']
}
type Screen = 0 | 1 | 2
type Collection = 'favorites' | 'files' | 'playlists'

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
  return <div className={'cover' + (large ? ' cover-large' : '') + (track.online?.source==='YouTube'?' youtube-thumbnail':'')}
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
    source: record.origin?.source || 'Мои файлы', origin:record.origin, mood: 'all', color: record.color, duration: record.duration,
    url, artwork, stored, addedAt:record.addedAt, size: record.size, fileName: record.fileName,
  }
}

function asTrack(track: OnlineTrack):Track {
  return { id:track.id,title:track.title,artist:track.artist,album:'Онлайн',source:track.source,mood:'all',color:'#b5c6b1',
    duration:track.duration,artwork:track.artwork,addedAt:track.savedAt,online:track }
}
function App() {
  const [screen, setScreen] = useState<Screen>(0)
  const [tracks, setTracks] = useState<Track[]>(demo)
  const [current, setCurrent] = useState<Track>(demo[0])
  const [mood, setMood] = useState<Mood>('all')
  const [genre,setGenre]=useState<DiscoveryGenre|null>(null)
  const [personalOpen,setPersonalOpen]=useState(false)
  const detailKey=personalOpen?'personal':genre||(mood!=='all'?mood:null)
  const detailLabel=personalOpen?'Для тебя':genre?discoveryGenres.find(g=>g.id===genre)?.label:moods.find(m=>m.id===mood)?.label
  const genreIcons={jazz:Music2,pop:Headphones,rock:Guitar,hiphop:Mic,electronic:AudioLines,classical:Piano}
  const openDiscovery=(nextMood:Mood='all',nextGenre:DiscoveryGenre|null=null,personal=false)=>{
    setMood(nextMood);setGenre(nextGenre);setPersonalOpen(personal);if(!personal)setRecommendRefresh(0);setSearchFocused(false)
  }
  const [query, setQuery] = useState('')
  const [searchHistory,setSearchHistory]=useState(readSearchHistory)
  const searchHistoryRef=useRef(searchHistory)
  const commitSearchHistory=useCallback((term:string)=>{
    if(term.trim().length<2)return
    const next=saveSearchHistory(term,searchHistoryRef.current)
    searchHistoryRef.current=next;setSearchHistory(next)
  },[])
  const eraseSearchHistory=()=>{clearSearchHistory();searchHistoryRef.current=[];setSearchHistory([])}
  const [searchFocused,setSearchFocused]=useState(false)
  const [historyIndex,setHistoryIndex]=useState(-1)
  const searchBlurTimer=useRef<number|undefined>(undefined)
  const [listeningHistory,setListeningHistory]=useState(readListeningHistory)
  const [recommendRefresh,setRecommendRefresh]=useState(0)
  const [playerReturn,setPlayerReturn]=useState<Screen>(0)
  const moodRef=useRef<Mood>('all')
  moodRef.current=mood
  const [expanded, setExpanded] = useState(false)
  const [source, setSource] = useState('Все')
  const [searchSources,setSearchSources]=useState(readSearchSources)
  const [webSearchSites,setWebSearchSites]=useState(readWebSearchSites)
  const [catalogConfig,setCatalogConfig]=useState<'connections'|'Jamendo'|'YouTube'|'Apple Music'|null>(null)
  const [audiusRetry, retryAudius] = useState(0)
  const [appleRetry, retryApple] = useState(0)
  const [jamendoId, setJamendoId] = useState(()=>{try{return localStorage.getItem('zifa.jamendo.clientId')||''}catch{return ''}})
  const [jamendoDraft, setJamendoDraft] = useState(jamendoId)
  const [jamendoRetry,retryJamendo] = useState(0)
  const [youtubeKey,setYoutubeKey]=useState(()=>{try{return localStorage.getItem('zifa.youtube.apiKey')||''}catch{return ''}})
  const [youtubeDraft,setYoutubeDraft]=useState(youtubeKey)
  const [youtubeQuery,setYoutubeQuery]=useState('')
  const [youtubeRetry,retryYoutube]=useState(0)
  const [openverseRetry,retryOpenverse]=useState(0)
  const [versionsOpen,setVersionsOpen]=useState<string[]>([])
  const [downloading,setDownloading]=useState<string|null>(null)
  const downloadLock=useRef(false)
  const playbackAbort=useRef<AbortController|null>(null)
  const [providerTrack,setProviderTrack]=useState<OnlineTrack|null>(null)
  const [preview,setPreview] = useState(false)
  const [busy,setBusy] = useState(false)
  const [appleToken,setAppleToken] = useState(()=>{try{return localStorage.getItem('zifa.apple.developerToken')||''}catch{return ''}})
  const [appleDraft,setAppleDraft] = useState(appleToken)
  const [appleConnecting,setAppleConnecting] = useState(false)
  const lastMain=useRef<Track>(demo[0])
  const active=useRef<Track>(demo[0])
  const previewRef=useRef(false)
  const generation=useRef(0)
  const appleChain=useRef<Promise<void>>(Promise.resolve())
  const applePrepared=useRef<string|null>(null)
  const [adding,setAdding] = useState(false)
  const [link,setLink] = useState('')
  const [linkTitle,setLinkTitle] = useState('')
  const [linkArtist,setLinkArtist] = useState('')
  const [linkError,setLinkError] = useState('')
  const [onlineFavorites, setOnlineFavorites] = useState<OnlineTrack[]>(readOnlineFavorites)
  const [favorites, setFavorites] = useState<string[]>(readFavorites)
  const [collection, setCollection] = useState<Collection>('favorites')
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [length, setLength] = useState(current.duration)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('off')
  const queueRef=useRef<QueueState<Track>|null>(null)
  const [playlists,setPlaylists]=useState(readPlaylists)
  const [playlistId,setPlaylistId]=useState<string|null>(null)
  const [playlistDialog,setPlaylistDialog]=useState<{kind:'create'|'rename'|'add';id?:string;track?:Track}|null>(null)
  const [playlistDraft,setPlaylistDraft]=useState('')
  const [easterMessage,setEasterMessage]=useState('')
  const [devEasterMessage,setDevEasterMessage]=useState('')
  const easterTimer=useRef<number|undefined>(undefined)
  const [streamStatus,setStreamStatus]=useState('')
  const recovery=useRef({wanted:false,attempts:0,timer:undefined as number|undefined,resume:0})
  const retryRef=useRef<(delay?:number)=>void>(()=>{})
  const [menu, setMenu] = useState<Track | null>(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [importStatus, setImportStatus] = useState('')
  const importLock = useRef(false)
  const activeTrackId = useRef(demo[0].id)
  const audio = useRef<HTMLAudioElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const surface=useRef<HTMLElement>(null)
  useEdgeBounce(surface)
  const positionRef=useRef(0),pendingStart=useRef(false),lastMemoryWrite=useRef(0)
  const persistPlayback=()=>{if(!active.current.id.startsWith('d'))savePlayerMemory(active.current,positionRef.current,queueRef.current?.order||[])}
  const [showLaunch,setShowLaunch]=useState(true)
  const [newYear,setNewYear]=useState(false)
  const previewNewYear=import.meta.env.DEV&&new URLSearchParams(location.search).get('preview-newyear')==='1'
  useEffect(()=>{const timer=window.setTimeout(()=>setShowLaunch(false),matchMedia('(prefers-reduced-motion: reduce)').matches?200:2250);return()=>window.clearTimeout(timer)},[])
  useEffect(()=>{
    if(showLaunch)return
    const check=()=>{if(!document.hidden&&claimNewYear())setNewYear(true)}
    if(previewNewYear){setNewYear(true);return}
    check();const timer=window.setInterval(check,15000)
    document.addEventListener('visibilitychange',check);window.addEventListener('pageshow',check)
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check)}
  },[showLaunch,previewNewYear])
  const [undoNotices,setUndoNotices]=useState<{id:number;message:string}[]>([])
  const undoCounter=useRef(0)
  const undoTasks=useRef(new Map<number,{timer:number;undo:()=>void}>())
  const offerUndo=(message:string,undo:()=>void,commit:()=>void=()=>{})=>{
    const id=++undoCounter.current
    const timer=window.setTimeout(()=>{undoTasks.current.delete(id);setUndoNotices(prev=>prev.filter(n=>n.id!==id));commit()},6000)
    undoTasks.current.set(id,{timer,undo})
    setUndoNotices(prev=>[...prev,{id,message}])
  }
  const cancelUndo=(id:number)=>{const task=undoTasks.current.get(id);if(!task)return;window.clearTimeout(task.timer);undoTasks.current.delete(id);setUndoNotices(prev=>prev.filter(n=>n.id!==id));task.undo()}
  useEffect(()=>{
    const save=()=>{if(document.hidden&&audio.current&&!recovery.current.wanted&&!audio.current.paused)audio.current.pause();persistPlayback()}
    document.addEventListener('visibilitychange',save);window.addEventListener('pagehide',save);window.addEventListener('pageshow',save)
    return()=>{document.removeEventListener('visibilitychange',save);window.removeEventListener('pagehide',save);window.removeEventListener('pageshow',save)}
  },[])
  const urls = useRef<string[]>([])
  const noticeTimer = useRef<number | undefined>(undefined)

  // Local Vite preview only; never touches the real kind-message state or counter.
  useEffect(()=>{
    if(!import.meta.env.DEV || new URLSearchParams(window.location.search).get('preview-easter')!=='1')return
    const messages=kindMessageExamples()
    let index=0
    let timer:number|undefined
    const show=()=>{
      if(index>=messages.length){setDevEasterMessage('');return}
      setDevEasterMessage(messages[index++])
      timer=window.setTimeout(()=>{
        setDevEasterMessage('')
        timer=window.setTimeout(show,450)
      },3200)
    }
    timer=window.setTimeout(show,700)
    return()=>window.clearTimeout(timer)
  },[])
  const visibleEasterMessage=(import.meta.env.DEV?devEasterMessage:'')||easterMessage

  useEffect(()=>{registerOfflineApp()
    const request=()=>{window.removeEventListener('pointerdown',request);window.removeEventListener('keydown',request);void requestDurableStorage()}
    window.addEventListener('pointerdown',request,{once:true})
    window.addEventListener('keydown',request,{once:true})
    return()=>{window.removeEventListener('pointerdown',request);window.removeEventListener('keydown',request)}
  },[])
  // Count only sustained actual playback in the native audio or authorized MusicKit backend.
  // Embedded players have no reliable playback telemetry and are not counted as listens.
  useEffect(()=>{
    let previousGeneration=-1,previousTime=0,seconds=0,recorded=false
    const timer=window.setInterval(()=>{
      const t=active.current,kit=getAppleInstance()
      const usingKit=t.online?.source==='Apple Music'&&applePrepared.current===t.id&&!!kit
      const player=audio.current
      const time=usingKit?kit!.currentPlaybackTime:player?.currentTime||0
      const moving=usingKit?!!kit!.isPlaying:!!player&&!player.paused&&!!player.getAttribute('src')
      if(previousGeneration!==generation.current){previousGeneration=generation.current;previousTime=time;seconds=0;recorded=false;return}
      const delta=time-previousTime;previousTime=time
      if(moving&&delta>0&&delta<3)seconds+=delta
      if(!recorded&&seconds>=8&&(t.url||t.online)&&!t.id.startsWith('youtube:')){
        recorded=true
        const info:TasteTrack={id:t.id,title:t.title,artist:t.artist,genre:t.online?.genre,moodTag:t.online?.moodTag,tags:t.online?.tags}
        setListeningHistory(recordListen(info,moodRef.current))
      }
    },1000)
    return()=>window.clearInterval(timer)
  },[])
  useEffect(() => {
    try { localStorage.setItem('zifa.v1.favorites', JSON.stringify(favorites)) } catch { /* private mode */ }
  }, [favorites])
  // Restore local audio files from IndexedDB without autoplay.
  useEffect(() => {
    let cancelled = false
    const player = audio.current
    const objectUrls = urls.current
    const initialGeneration=generation.current
    void readStoredTracks().then(records => {
      if (cancelled) return
      const restored = records.map(record => localTrack(record, true, objectUrls))
      setTracks([...restored, ...demo])
      const saved=readOnlineFavorites().map(asTrack)
      if (generation.current===initialGeneration) {
        let last = ''
        try { last = localStorage.getItem('zifa.v1.lastTrack') || '' } catch { /* private mode */ }
        const memory=readPlayerMemory()
        const resolve=(item?:SessionItem):Track|undefined=>item?(restored.find(t=>t.id===item.id)||saved.find(t=>t.id===item.id)||(item.online?asTrack(item.online):undefined)):undefined
        const next = resolve(memory?.track) ?? restored.find(t => t.id === last) ?? saved.find(t=>t.id===last) ?? restored[0] ?? saved[0]
        if(!next)return
        const pos=memory?.track.id===next.id?memory.position:0
        positionRef.current=pos;recovery.current.resume=pos
        const remembered=(memory?.queue||[]).map(resolve).filter((t):t is Track=>!!t)
        if(remembered.length)queueRef.current=makeQueue(remembered,next,false)
        activeTrackId.current = next.id
        active.current=next;lastMain.current=next
        setCurrent(next); setLength(next.duration); setElapsed(pos)
        if (player && next.url) {player.preload='metadata';player.src = next.url}
      }
    }).catch(() => {
      if (!cancelled) setNotice('Локальная медиатека недоступна. Проверь настройки хранилища браузера.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
      player?.pause()
      generation.current++
      void Promise.resolve(getAppleInstance()?.stop()).catch(()=>{})
      objectUrls.forEach(url => URL.revokeObjectURL(url))
      objectUrls.length = 0
      window.clearTimeout(noticeTimer.current);window.clearTimeout(easterTimer.current);window.clearTimeout(recovery.current.timer)
    }
  }, [])

  const searchTerm = query.trim()
  const historySuggestions=searchFocused?matchingSearchHistory(searchHistory,searchTerm):[]
  useEffect(()=>{
    if(searchFocused&&historyIndex>=0)document.getElementById('history-option-'+historyIndex)?.scrollIntoView({block:'nearest'})
  },[historyIndex,searchFocused])

  const activeCatalogs=SEARCH_CATALOGS.filter(s=>searchSources.includes(s)&&catalogCredential(s,jamendoId,youtubeKey))
  const visibleCatalog=(s:SearchSource)=>activeCatalogs.includes(s)&&(source==='Все'||source===s)
  const showLocal = source === 'Все' || source === 'Мои файлы'
  const showAudius=visibleCatalog('Audius')
  const showApple=visibleCatalog('Apple Music')
  const showJamendo=visibleCatalog('Jamendo')
  const showYouTube=visibleCatalog('YouTube')
  const showOpenverse=visibleCatalog('Openverse')
  const youtube=useCatalogSearch('YouTube',youtubeQuery,screen===0&&showYouTube&&!!youtubeKey&&youtubeQuery===searchTerm,youtubeRetry,youtubeKey)
  const openverse=useCatalogSearch('Openverse',searchTerm,screen===0&&showOpenverse,openverseRetry)
  const jamendo = useCatalogSearch('Jamendo',searchTerm,screen===0 && showJamendo && !!jamendoId,jamendoRetry,jamendoId)
  const audius = useCatalogSearch('Audius', searchTerm, screen === 0 && showAudius, audiusRetry)
  const apple = useCatalogSearch('Apple Music', searchTerm, screen === 0 && showApple, appleRetry)

  const personalFavorites:TasteTrack[]=[...onlineFavorites.filter(t=>!['YouTube','Openverse'].includes(t.source)),...tracks.filter(t=>t.url&&favorites.includes(t.id))]
  const taste=tasteProfile(listeningHistory,personalFavorites)
  const excludedRecommendations=[...onlineFavorites.map(t=>t.id),...tracks.flatMap(t=>t.origin?[t.origin.id]:[])]
  const recSources=activeCatalogs.some(name=>['Audius','Jamendo','Apple Music'].includes(name))
  const recommendations=useRecommendations('all',screen===0&&!searchTerm&&!expanded&&!detailKey&&recSources,taste.artists,taste.genres,jamendoId,recommendRefresh,excludedRecommendations,activeCatalogs)
  const searchArtist=(artist:string)=>{
    const term=artist.trim()
    if(term.length<2)return
    promotePreview();setProviderTrack(null);openDiscovery();setQuery(term);setSource('Все')
    setVersionsOpen([]);setHistoryIndex(-1);setYoutubeQuery(term);setExpanded(true);commitSearchHistory(term)
  }
  const rememberQuery=()=>{if(screen===0&&searchTerm.length>=2){commitSearchHistory(searchTerm);setSearchFocused(false);setHistoryIndex(-1)}}
  const chooseHistory=(term:string)=>{
    promotePreview();setProviderTrack(null);setQuery(term);setSource('Все');setVersionsOpen([])
    setExpanded(false);setSearchFocused(false);setHistoryIndex(-1);setYoutubeQuery(term);commitSearchHistory(term)
  }
  const resetSearch=(showHistory=false)=>{
    window.clearTimeout(searchBlurTimer.current);setQuery('');setExpanded(false);setSearchFocused(showHistory);setHistoryIndex(-1);setSource('Все');setYoutubeQuery('');setVersionsOpen([])
    setCatalogConfig(null)
  }
  const needsWidget=(t:OnlineTrack)=>onlineBackend(t)==='external'||(onlineBackend(t)==='apple'&&!appleToken)

  const toast = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500)
  }
  const setCatalogEnabled=(name:SearchSource,enabled:boolean)=>{
    const next=SEARCH_CATALOGS.filter(s=>s===name?enabled:searchSources.includes(s))
    setSearchSources(next)
    if(!writeSearchSources(next))toast('Настройка действует только до перезагрузки.')
    setSource('Все');setVersionsOpen([])
    if(name==='YouTube')setYoutubeQuery(enabled?searchTerm:'')
  }
  const toggleWebSite=(name:WebSearchSite)=>{
    const next=webSearchSites.includes(name)?webSearchSites.filter(n=>n!==name):[...webSearchSites,name]
    setWebSearchSites(next)
    if(!writeWebSearchSites(next))toast('Настройка действует только до перезагрузки.')
  }
  const toggleCatalog=(name:SearchSource)=>{
    if(!catalogCredential(name,jamendoId,youtubeKey)){
      if(name==='Jamendo'||name==='YouTube')setCatalogConfig(name)
      return
    }
    setCatalogEnabled(name,!activeCatalogs.includes(name))
  }
  const kindMoment=()=>{
    const message=tryKindMessage()
    if(message){setEasterMessage(message);window.clearTimeout(easterTimer.current);playKindSound();easterTimer.current=window.setTimeout(()=>setEasterMessage(''),7000)}
  }
  const cancelRetry=()=>{window.clearTimeout(recovery.current.timer);recovery.current.timer=undefined}
  const pauseNative=()=>{recovery.current.wanted=false;pendingStart.current=false;generation.current++;playbackAbort.current?.abort();cancelRetry();setStreamStatus('');audio.current?.pause();if(audio.current&&audio.current.readyState>0&&recovery.current.resume===0)positionRef.current=audio.current.currentTime;setPlaying(false);setBusy(false);persistPlayback()}
  const scheduleRetry=(delay=10000)=>{
    const r=recovery.current,player=audio.current,t=active.current
    if(!player||!t.online||onlineBackend(t.online)!=='audio'||!r.wanted||!player.getAttribute('src'))return
    if(r.timer!==undefined)return
    if(!navigator.onLine){setStreamStatus('Нет интернета. Ожидаем подключения…');return}
    if(r.attempts>=2){r.wanted=false;pendingStart.current=false;setBusy(false);setPlaying(false);setStreamStatus('Связь нестабильна. Нажми Play, чтобы повторить.');return}
    const id=generation.current
    r.timer=window.setTimeout(()=>{
      r.timer=undefined
      if(generation.current!==id||!r.wanted)return
      if(!navigator.onLine){setStreamStatus('Нет интернета. Ожидаем подключения…');return}
      if(player.readyState>=3&&!player.paused){setStreamStatus('');return}
      setStreamStatus('Восстанавливаем соединение…')
      r.resume=positionRef.current;r.attempts++;pendingStart.current=true
      player.load()
      void player.play().catch(()=>{if(generation.current===id&&r.wanted)scheduleRetry(3500)})
      scheduleRetry(12000)
    },delay)
  }
  retryRef.current=scheduleRetry
  useEffect(()=>{
    const online=()=>retryRef.current(1000)
    const offline=()=>{const t=active.current;if(t.online&&onlineBackend(t.online)==='audio'&&recovery.current.wanted){window.clearTimeout(recovery.current.timer);recovery.current.timer=undefined;setStreamStatus('Нет интернета. Ожидаем подключения…')}}
    window.addEventListener('online',online);window.addEventListener('offline',offline)
    return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline)}
  },[])
  // Search preview shares the single persistent media element. Promoting it never
  // pauses playback, changes the media URL or resets the current position.
  const promotePreview=()=>{
    if(!previewRef.current)return
    previewRef.current=false;setPreview(false);lastMain.current=active.current
    if(queueRef.current?.order[queueRef.current.index]?.id!==active.current.id&&canQueue(active.current))
      queueRef.current=makeQueue(viewQueue().filter(canQueue),active.current,shuffle)
  }
  const navigate = (next: Screen) => {
    promotePreview()
    if(next===0){
      if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur()
      resetSearch();openDiscovery();setProviderTrack(null);setScreen(0);setMenu(null);return
    }
    if(next===1&&screen===1){setMenu(null);return}
    if(next===1){
      setPlayerReturn(screen===2?2:0)
      if(providerTrack&&getEmbed(providerTrack)){
        select(asTrack(providerTrack),false);setProviderTrack(providerTrack)
      }else{
        const t=active.current.online
        setProviderTrack(t&&needsWidget(t)&&getEmbed(t)?t:null)
      }
    }else{
      setProviderTrack(null)
    }
    setSearchFocused(false);setHistoryIndex(-1);setScreen(next);setExpanded(false);setMenu(null)
  }
  const like = (track: Track) => {
    if(track.online){saveOnline(track.online);return}
    const exists=favorites.includes(track.id)
    if(!exists&&!(screen===0&&searchTerm))kindMoment()
    setFavorites(previous => previous.includes(track.id)
      ? previous.filter(id => id !== track.id) : [...previous, track.id])
    if(exists&&screen===2&&collection==='favorites')offerUndo('Убрано из избранного',()=>setFavorites(prev=>prev.includes(track.id)?prev:[...prev,track.id]))
  }

  const saveOnline = (track: OnlineTrack) => {
    const exists = onlineFavorites.some(t => t.id === track.id)
    const next = exists ? onlineFavorites.filter(t => t.id !== track.id) : [{...track,savedAt:Date.now()}, ...onlineFavorites]
    try {
      writeOnlineFavorites(next)
      setOnlineFavorites(next)
      if(!exists){
        if(!(screen===0&&searchTerm))kindMoment();void requestDurableStorage()
        if(active.current.id===track.id)try{localStorage.setItem('zifa.v1.lastTrack',track.id)}catch{/* storage unavailable */}
      }
      if(!exists && previewRef.current && active.current.id===track.id && !(screen===0&&searchTerm)){
        // Promote the running sample into the existing player without restarting it.
        promotePreview()
      }
      if(exists&&screen===2&&collection==='favorites'){
        const previous=onlineFavorites.find(t=>t.id===track.id)!
        const index=onlineFavorites.findIndex(t=>t.id===track.id)
        offerUndo('Убрано из избранного',()=>{try{const list=readOnlineFavorites();if(!list.some(t=>t.id===previous.id)){list.splice(index,0,previous);writeOnlineFavorites(list);setOnlineFavorites(list)}}catch{toast('Не удалось отменить удаление.')}})
      }else if(!(screen===0&&searchTerm))toast(exists?'Удалено из избранного.':'Добавлено в избранное. Для прослушивания нужен интернет.')
    } catch {
      toast('Не удалось сохранить ссылку. Проверь доступ к хранилищу браузера.')
    }
  }

  const connectApple = async () => {
    const token=appleDraft.trim()
    if(!validDeveloperToken(token)){toast('Введи подписанный MusicKit Developer Token.');return}
    setAppleConnecting(true)
    try {
      if(active.current.online?.source==='Apple Music') select(lastMain.current,false)
      await configureApple(token)
      try {localStorage.setItem('zifa.apple.developerToken',token)} catch { /* session only */ }
      setAppleToken(token)
      toast('Apple Music подключён. Можно нажать Play.')
    } catch {toast('Не удалось подключить MusicKit. Проверь токен и срок его действия.')}
    finally {setAppleConnecting(false)}
  }
  const authorizeApple=async()=>{
    if(!appleToken){toast('Сначала подключи MusicKit.');return}
    setAppleConnecting(true)
    try {
      const player=await configureApple(appleToken)
      await player.authorize()
      toast('Вход в Apple Music завершён.')
    }catch{toast('Не удалось войти в Apple Music.')}
    finally{setAppleConnecting(false)}
  }
  const saveYoutubeKey=()=>{
    const key=youtubeDraft.trim()
    if(key&&!/^[A-Za-z0-9_-]{15,150}$/.test(key)){toast('Проверь API key YouTube.');return}
    try{if(key)localStorage.setItem('zifa.youtube.apiKey',key);else localStorage.removeItem('zifa.youtube.apiKey')}
    catch{toast('Не удалось сохранить ключ YouTube в браузере.');return}
    setYoutubeKey(key);setYoutubeDraft(key);setCatalogConfig(null);setCatalogEnabled('YouTube',!!key)
    if(key)retryYoutube(n=>n+1)
    toast(key?'Ключ YouTube сохранён. Поиск включён.':'Поиск YouTube отключён, ключ удалён.')
  }
  const downloadTrack=async(track:OnlineTrack)=>{
    if(downloadLock.current || loading)return
    if(tracks.some(t=>t.id===offlineId(track))){toast('Уже сохранено на устройстве.');return}
    if(!downloadableCandidate(track)){toast('Для этого трека скачивание не разрешено.');return}
    if(track.source==='Jamendo'&&!jamendoId){setCatalogConfig('Jamendo');toast('Нужен Client ID Jamendo.');return}
    const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),90000)
    downloadLock.current=true;setDownloading(track.id)
    try{
      const record=await saveAllowedAudio(track,jamendoId,controller.signal)
      await saveStoredTrack(record)
      const local=localTrack(record,true,urls.current)
      setTracks(prev=>[local,...prev.filter(t=>t.id!==local.id)])
      setFavorites(prev=>prev.includes(local.id)?prev:[...prev,local.id])
      const next=[{...track,savedAt:Date.now()},...readOnlineFavorites().filter(t=>t.id!==track.id)]
      try{writeOnlineFavorites(next);setOnlineFavorites(next)}catch{/* offline file already stored */}
      // Best-effort persistence request; the browser may still reclaim data.
      if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>{})
      toast('Сохранено на устройстве. Можно слушать без интернета.')
    }catch(error){
      toast(controller.signal.aborted?'Загрузка не завершилась вовремя.':
        error instanceof Error&&/Автор|Client ID|файл|МБ|разрешил|распознать/i.test(error.message)?error.message:
        'Не удалось сохранить через API. Скачай разрешённый файл на сайте и добавь вручную.')
    }finally{window.clearTimeout(timer);downloadLock.current=false;setDownloading(null)}
  }
  const selectOnline = (track: OnlineTrack,shelf?:OnlineTrack[]) => {
    rememberQuery()
    const downloaded=tracks.find(t=>t.id===offlineId(track))
    if(downloaded){if(active.current.id===downloaded.id)togglePlayback();else chooseTrack(downloaded,false,shelf?.map(asTrack));return}
    const backend=onlineBackend(track)
    if(backend==='external' || (backend==='apple' && !appleToken)){
      if(providerTrack?.id===track.id && ((expanded&&screen===0)||screen===1))return
      const embed=getEmbed(track)
      if(!embed){toast('Трек доступен через официальный сайт. Нажми на название источника.');return}
      if(screen===0&&searchTerm){
        // Search retains its own visible, official provider player only when needed.
        select(previewRef.current?lastMain.current:active.current,false)
        setProviderTrack(track);setExpanded(true)
      }else{
        // Saved tracks and mood suggestions enter the actual Player screen, never create a search.
        setPlayerReturn(screen===2?2:0)
        select(asTrack(track),false);setProviderTrack(track);setScreen(1);setExpanded(false);setMenu(null)
      }
      return
    }
    if(track.source==='Jamendo' && !jamendoId){setCatalogConfig('Jamendo');toast('Для прослушивания нужен Client ID Jamendo.');return}
    if(active.current.id===track.id){togglePlayback();return}
    chooseTrack(asTrack(track),screen===0&&!!searchTerm&&!onlineFavorites.some(t=>t.id===track.id),shelf?.map(asTrack))
  }
  const addLink = () => {
    const track = trackFromLink(link,linkTitle,linkArtist)
    if(!track) {setLinkError('Нужна прямая HTTPS-ссылка на отдельный трек и его название.');return}
    if(onlineFavorites.some(t=>t.id===track.id)) {setLinkError('Этот трек уже есть в избранном.');return}
    try {
      const next = [{...track,savedAt:Date.now()},...onlineFavorites]
      writeOnlineFavorites(next)
      setOnlineFavorites(next);void requestDurableStorage()
      setAdding(false);setLink('');setLinkTitle('');setLinkArtist('');setLinkError('')
      setCollection('favorites')
      toast('Трек добавлен. Для онлайн-прослушивания нужен интернет.')
    } catch {setLinkError('Не удалось сохранить трек в браузере.')}
  }
  const saveJamendo = () => {
    const id=jamendoDraft.trim()
    if(id && !/^[A-Za-z0-9_-]{4,128}$/.test(id)){toast('Проверь формат Client ID.');return}
    try {
      if(id) localStorage.setItem('zifa.jamendo.clientId',id)
      else localStorage.removeItem('zifa.jamendo.clientId')
      setJamendoId(id);setJamendoDraft(id);setCatalogConfig(null);setCatalogEnabled('Jamendo',!!id)
      if(id)retryJamendo(n=>n+1)
      toast(id?'Client ID сохранён. Поиск Jamendo включён.':'Поиск Jamendo отключён, Client ID удалён.')
    } catch {toast('Не удалось сохранить Client ID.')}
  }
  const select = (track: Track, autoplay = true, sample = false,resumeAt=0) => {
    const id=++generation.current
    cancelRetry();pendingStart.current=autoplay;positionRef.current=resumeAt;recovery.current={wanted:autoplay,attempts:0,timer:undefined,resume:resumeAt};setStreamStatus('')
    playbackAbort.current?.abort();playbackAbort.current=null
    setProviderTrack(null)
    const player=audio.current
    player?.pause()
    void Promise.resolve(getAppleInstance()?.stop()).catch(()=>{})
    applePrepared.current=null
    // Cancel any old HTML media request, including a stream.
    if(player){player.removeAttribute('src');player.load()}
    active.current=track;activeTrackId.current=track.id
    previewRef.current=sample;setPreview(sample)
    if(!sample)lastMain.current=track
    setCurrent(track);setElapsed(resumeAt);setLength(track.duration);setPlaying(false);setBusy(false);persistPlayback()
    if(!sample&&(track.stored||track.online&&onlineFavorites.some(t=>t.id===track.id)))try{localStorage.setItem('zifa.v1.lastTrack',track.id)}catch{ /* private mode */ }
    if(!player)return
    if(track.online){
      if(!autoplay)return
      const backend=onlineBackend(track.online)
      if(backend==='apple'){
        if(!appleToken){setCatalogConfig('Apple Music');toast('Подключи MusicKit в поиске Apple Music.');return}
        setBusy(true)
        appleChain.current=appleChain.current.catch(()=>{}).then(async()=>{
          if(id!==generation.current)return
          try{
            const kit=await configureApple(appleToken)
            if(id!==generation.current)return
            await kit.setQueue({song:track.id.slice(6)})
            if(id!==generation.current)return
            applePrepared.current=track.id
            await kit.play()
            if(id!==generation.current){await kit.stop();return}
            setPlaying(kit.isPlaying)
          }catch{if(id===generation.current){applePrepared.current=null;toast('Apple Music не воспроизвёл трек. Проверь доступ или подписку.')}}
          finally{if(id===generation.current)setBusy(false)}
        })
        return
      }
      const url=streamEndpoint(track.online,jamendoId)
      if(!url){
        if(track.online.source==='Jamendo'&&jamendoId){
          const ctrl=new AbortController();playbackAbort.current=ctrl;setBusy(true)
          const timer=window.setTimeout(()=>ctrl.abort(),15000)
          void resolveStream(track.online,jamendoId,ctrl.signal).then(resolved=>{
            if(id!==generation.current||!recovery.current.wanted)return
            if(!resolved)throw new Error('Поток недоступен')
            player.src=resolved
            scheduleRetry(15000)
            return player.play()
          }).catch(()=>{if(id===generation.current&&recovery.current.wanted){recovery.current.wanted=false;pendingStart.current=false;toast('Jamendo не воспроизвёл трек. Проверь подключение.')}})
          .finally(()=>{window.clearTimeout(timer);if(id===generation.current)setBusy(false)})
        }else {recovery.current.wanted=false;pendingStart.current=false;toast('Трек недоступен внутри приложения. Открой официальный источник.')}
        return
      }
      player.src=url
      scheduleRetry(15000)
    }else if(track.url)player.src=track.url
    else{recovery.current.wanted=false;pendingStart.current=false;if(autoplay)toast('Демо-трек без аудио. Добавь собственный файл.');return}
    if(autoplay){
      setBusy(true)
      void player.play().catch(()=>{
        if(id===generation.current&&recovery.current.wanted){if(track.online&&(player.error?.code===2||!navigator.onLine))scheduleRetry(2000);else {recovery.current.wanted=false;pendingStart.current=false;cancelRetry();setStreamStatus('');toast(track.online?'Сервис не разрешил воспроизведение или нет связи.':'Не удалось воспроизвести файл.')}}
      }).finally(()=>{if(id===generation.current)setBusy(false)})
    }
  }
  const resumeNative=()=>{
    const t=active.current,p=audio.current
    if(!p||!p.getAttribute('src')||p.error){select(t,true,previewRef.current,positionRef.current>=length-.25&&length>0?0:positionRef.current);return}
    if(!p.paused&&!p.ended)return
    const r=recovery.current,id=generation.current
    r.wanted=true;r.attempts=0;pendingStart.current=true;setStreamStatus('')
    if(p.ended){p.currentTime=0;positionRef.current=0}
    void p.play().catch(()=>{if(id!==generation.current||!r.wanted)return;pendingStart.current=false;if(t.online&&(p.error?.code===2||!navigator.onLine))scheduleRetry(1000);else{r.wanted=false;toast('Воспроизведение недоступно.')}})
  }
  const togglePlayback = () => {
    const track=active.current
    const player=audio.current
    if(track.online?.source==='Apple Music'){
      if(busy){select(track,false,previewRef.current);return}
      const kit=getAppleInstance()
      if(!kit || applePrepared.current!==track.id){select(track,true,previewRef.current);return}
      if(kit.isPlaying)void Promise.resolve(kit.pause()).catch(()=>toast('Не удалось поставить на паузу.'))
      else void kit.play().catch(()=>toast('Apple Music не воспроизвёл трек.'))
      return
    }
    if(busy||(player&&!player.paused)||(pendingStart.current&&recovery.current.wanted))pauseNative()
    else resumeNative()

  }
  const playPause = () => {
    const t=active.current
    if(t.online&&needsWidget(t.online)){selectOnline(t.online);return}
    togglePlayback()
  }
  const canQueue=(t:Track)=>!!t.url||!!(t.online&&onlineBackend(t.online)!=='external'&&(t.source!=='Apple Music'||appleToken)&&(t.source!=='Jamendo'||jamendoId))
  const playableOnline=onlineFavorites.filter(t=>!tracks.some(local=>local.id===offlineId(t))).map(asTrack).filter(canQueue)
  const defaultQueue=[...tracks.filter(t=>t.url),...playableOnline]
  const freshTrack=(t:Track)=>t.online?(tracks.find(local=>local.id===offlineId(t.online!))||t):tracks.find(local=>local.id===t.id)
  const eligible=(t:Track)=>{const fresh=freshTrack(t);return !!fresh&&canQueue(fresh)&&(!!fresh.url||navigator.onLine)}
  const chooseTrack=(track:Track,sample=false,fromShelf?:Track[])=>{
    rememberQuery()
    if(canQueue(track))queueRef.current=makeQueue((fromShelf||viewQueue()).filter(t=>canQueue(t)&&(t.id===track.id||(!t.online&&!track.online)||!sameRecording(t,track))),track,shuffle)
    kindMoment();select(track,true,sample)
  }
  const step=(direction:-1|1,automatic=false)=>{
    promotePreview()
    const selected=active.current
    if(!queueRef.current||queueRef.current.order[queueRef.current.index]?.id!==selected.id){
      const list=defaultQueue.filter(eligible)
      if(!list.length){if(!automatic)toast('В очереди пока нет доступной музыки.');return}
      if(!eligible(selected)){const next=direction===1?list[0]:list[list.length-1];queueRef.current=makeQueue(list,next,shuffle);select(next);return}
      queueRef.current=makeQueue(list,selected,shuffle)
    }
    const next=advanceQueue(queueRef.current,direction,repeat,automatic,shuffle,eligible)
    if(next){const fresh=freshTrack(next)!;if(fresh.id!==next.id){const q=queueRef.current;q.order[q.index]=fresh;q.original=q.original.map(t=>t.id===next.id?fresh:t)}select(fresh)}
    else if(automatic){setPlaying(false);pendingStart.current=false;recovery.current.wanted=false;cancelRetry();persistPlayback()}
    else toast('Конец очереди.')
  }
  const changeShuffle=()=>{
    promotePreview()
    const selected=active.current
    if(canQueue(selected))queueRef.current=makeQueue(queueRef.current?.original||defaultQueue,selected,!shuffle)
    setShuffle(!shuffle)
  }
  const seek = (seconds: number) => {
    if(previewRef.current)return
    if(active.current.online?.source==='Apple Music'){
      const kit=getAppleInstance()
      if(kit && applePrepared.current===active.current.id)void kit.seekToTime(seconds).catch(()=>toast('Перемотка недоступна.'))
    }else if(audio.current && Number.isFinite(audio.current.duration)){
      audio.current.currentTime=seconds;positionRef.current=seconds;setElapsed(seconds);persistPlayback()
    }
  }
  // Read real SDK playback state; no simulated time or playing indicator.
  const onAppleEnd=useRef<()=>void>(()=>{})
  onAppleEnd.current=()=>{if(previewRef.current)return;step(1,true)}
  useEffect(()=>{
    let wasPlaying=false
    let lastTime=0
    let lastId=''
    const timer=window.setInterval(()=>{
      const kit=getAppleInstance()
      if(!kit || active.current.online?.source!=='Apple Music' || applePrepared.current!==active.current.id){
        wasPlaying=false;lastId='';lastTime=0;return
      }
      if(lastId!==active.current.id){wasPlaying=false;lastTime=0;lastId=active.current.id}
      const time=kit.currentPlaybackTime,duration=kit.currentPlaybackDuration
      const now=!!kit.isPlaying
      setPlaying(now)
      if(Number.isFinite(time)&&time>=0)setElapsed(time)
      if(Number.isFinite(duration)&&duration>0)setLength(duration)
      if(wasPlaying&&!now&&duration>0&&(time>=duration-.5||lastTime>=duration-.5))onAppleEnd.current()
      wasPlaying=now;lastTime=time
    },250)
    return()=>window.clearInterval(timer)
  },[])
  const shown=current
  const shownPlaying=playing
  const shownElapsed=elapsed
  const shownLength=length
  const isLiked=(track:Track)=>track.online?onlineFavorites.some(t=>t.id===track.id):favorites.includes(track.id)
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
      promotePreview()
      openDiscovery(); resetSearch(); setScreen(0)
      if(added.some(t=>t.stored))void requestDurableStorage()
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

  const removeLocalTrack = (track: Track) => {
    if(!track.url)return
    const index=tracks.findIndex(t=>t.id===track.id),liked=favorites.includes(track.id)
    const restore=()=>{setTracks(prev=>{if(prev.some(t=>t.id===track.id))return prev;const next=[...prev];next.splice(Math.max(0,index),0,track);return next});if(liked)setFavorites(prev=>prev.includes(track.id)?prev:[...prev,track.id])}
    setTracks(prev=>prev.filter(t=>t.id!==track.id));setFavorites(prev=>prev.filter(id=>id!==track.id));setMenu(null)
    offerUndo('Трек удалён из медиатеки',restore,()=>{void (async()=>{
      try{
        if(track.stored)await deleteStoredTrack(track.id)
        if(active.current.id===track.id){queueRef.current=null;select(demo[0],false);try{localStorage.removeItem('zifa.v1.playerMemory');localStorage.removeItem('zifa.v1.lastTrack')}catch{/* optional */}}
        for(const url of [track.url,track.artwork])if(url){URL.revokeObjectURL(url);const i=urls.current.indexOf(url);if(i>=0)urls.current.splice(i,1)}
      }catch{restore();toast('Не удалось удалить файл.')}
    })()})
  }

  const text = searchTerm.toLocaleLowerCase()
  const matched = tracks.filter(t => t.url && (!text || [t.title,t.artist,t.album,t.source]
    .join(' ').toLocaleLowerCase().includes(text)))
  const onlineOnly=onlineFavorites.filter(t=>!tracks.some(local=>local.id===offlineId(t)))
  const searchIds=new Set([...audius.tracks,...jamendo.tracks,...apple.tracks,...youtube.tracks,...openverse.tracks].map(t=>t.id))
  const savedSearchSnapshot=useRef<{term:string;items:OnlineTrack[]}>({term:'',items:[]})
  if(savedSearchSnapshot.current.term!==searchTerm)savedSearchSnapshot.current={term:searchTerm,items:onlineOnly.slice()}
  const savedMatched=savedSearchSnapshot.current.items.filter(t=>!!text&&!searchIds.has(t.id)&&[t.title,t.artist,t.source].join(' ').toLocaleLowerCase().includes(text))
  const merged=source==='Все'?findDuplicates([...audius.tracks,...jamendo.tracks,...apple.tracks]):[]
  const mergedIds=new Set(merged.flatMap(group=>[group.best.id,...group.alternatives.map(t=>t.id)]))
  const hasRealTracks = tracks.some(t => t.url) || onlineFavorites.length > 0
  const baseCollection=tracks.filter(t=>hasRealTracks?!!t.url:true)
  const visible=baseCollection.filter(t=>mood==='all'||t.mood===mood||listeningHistory.some(h=>h.id===t.id&&h.category===mood))
  const moodSaved=onlineOnly.filter(t=>mood==='all'||matchesMood(t,mood)||listeningHistory.some(h=>h.id===t.id&&h.category===mood))
  // Preserve stored order for older online bookmarks without a timestamp.
  const homeSaved=[...baseCollection,...onlineOnly.map(asTrack)].sort((a,b)=>(b.addedAt||0)-(a.addedAt||0)).slice(0,9)
  const libraryTracks = collection === 'favorites' ? baseCollection.filter(t => favorites.includes(t.id))
    : collection === 'files' ? tracks.filter(t => t.url&&t.stored) : []
  const selectedPlaylist=playlists.find(p=>p.id===playlistId)
  const resolveEntry=(entry:PlaylistEntry):Track|undefined=>tracks.find(t=>t.id===entry.id||(entry.online&&t.id===offlineId(entry.online)))||(entry.online?asTrack(entry.online):undefined)
  const viewQueue=():Track[]=>{
    if(screen===2&&collection==='playlists'&&selectedPlaylist)return selectedPlaylist.entries.map(resolveEntry).filter((t):t is Track=>!!t)
    if(screen===2)return [...libraryTracks,...(collection==='favorites'?onlineOnly.map(asTrack):[])]
    if(screen===0&&searchTerm)return [...(showLocal?[...matched,...savedMatched.map(asTrack)]:[]),...merged.map(g=>asTrack(g.best)),...(showAudius?audius.tracks:[]),...(showJamendo?jamendo.tracks:[]),...(showApple?apple.tracks:[])].filter((t):t is Track|OnlineTrack=>!!t).map(t=>'color' in t?t:asTrack(t)).filter(t=>!t.online||!mergedIds.has(t.id)||merged.some(g=>g.best.id===t.id))
    if(screen===0)return [...visible,...moodSaved.map(asTrack),...recommendations.tracks.map(asTrack)]
    return queueRef.current?.original||defaultQueue
  }
  const commitLists=(next:Playlist[])=>{try{savePlaylists(next);setPlaylists(next);void requestDurableStorage();return true}catch{toast('Не удалось сохранить плейлист.');return false}}
  const addToList=(id:string,track:Track)=>{
    const entry=entryFor(track)
    if(!entry.online&&!entry.id.startsWith('local:')){toast('Сначала добавь настоящий трек.');return}
    const p=playlists.find(p=>p.id===id)
    if(!p)return
    if(p.entries.some(e=>e.id===entry.id||resolveEntry(e)?.id===track.id)){toast('Этот трек уже в плейлисте.');setPlaylistDialog(null);return}
    if(p.entries.length>=1000){toast('В плейлисте уже 1000 треков.');return}
    if(commitLists(playlists.map(x=>x.id===id?{...x,entries:[...x.entries,entry]}:x))){setPlaylistDialog(null);toast('Добавлено в плейлист.');kindMoment()}
  }
  const submitPlaylist=()=>{
    const name=playlistDraft.trim(),dialog=playlistDialog
    if(!name||!dialog)return
    if(dialog.kind==='rename'){
      if(commitLists(playlists.map(p=>p.id===dialog.id?{...p,name}:p)))setPlaylistDialog(null)
      return
    }
    if(playlists.length>=200){toast('Достигнут предел плейлистов.');return}
    const p=makePlaylist(name)
    if(dialog.track){const e=entryFor(dialog.track);if(!e.online&&!e.id.startsWith('local:')){toast('Сначала добавь настоящий трек.');return}p.entries=[e]}
    if(commitLists([...playlists,p])){setPlaylistDialog(null);if(dialog.kind==='create')setPlaylistId(p.id);toast(dialog.track?'Трек добавлен в новый плейлист.':'Плейлист создан.');kindMoment()}
  }
  const editEntry=(id:string,index:number,direction:-1|0|1)=>{
    const p=playlists.find(p=>p.id===id);if(!p)return
    const entries=[...p.entries]
    if(direction===0)entries.splice(index,1)
    else {const target=index+direction;if(target<0||target>=entries.length)return;[entries[index],entries[target]]=[entries[target],entries[index]]}
    if(commitLists(playlists.map(x=>x.id===id?{...x,entries}:x))&&direction===0){
      const removed=p.entries[index]
      offerUndo('Трек убран из плейлиста',()=>{const list=readPlaylists();commitLists(list.map(x=>{if(x.id!==id||x.entries.some(e=>e.id===removed.id))return x;const next=[...x.entries];next.splice(index,0,removed);return {...x,entries:next}}))})
    }
  }
  const deletePlaylist=(p:Playlist)=>{
    const index=playlists.findIndex(x=>x.id===p.id)
    if(commitLists(playlists.filter(x=>x.id!==p.id))){setPlaylistId(null);offerUndo('Плейлист удалён',()=>{const list=readPlaylists();if(!list.some(x=>x.id===p.id)){list.splice(index,0,p);commitLists(list)}})}
  }
  const menuPlaylistIndex=screen===2&&collection==='playlists'&&selectedPlaylist&&menu?selectedPlaylist.entries.findIndex(e=>resolveEntry(e)?.id===menu.id):-1
  const openPlaylist=(track?:Track)=>{setPlaylistDraft('');setPlaylistDialog(track?{kind:'add',track}:{kind:'create'});setMenu(null)}
  const widgetTrack=screen===1&&current.online&&needsWidget(current.online)?current.online:null
  const widget=widgetTrack?getEmbed(widgetTrack):null


  const row = (track: Track) => <div key={track.id} className={'track-row' + (track.id === current.id && !preview ? ' current' : '')}>
    <button className="track-main" onClick={() => {rememberQuery();if(active.current.id===track.id&&track.url)togglePlayback();else chooseTrack(track)}} aria-label={'Выбрать ' + track.title}>
      <Cover track={track}/>
      <div className="track-info"><strong>{track.title}</strong><small>{track.artist}</small>
        <span className="source-line"><i className={'source-dot ' + (track.url ? 'local' : track.source.toLowerCase())}/>
          {track.url ? (track.stored ? 'На устройстве'+(track.origin?' · '+track.origin.source:'') : 'Только в этой сессии') : track.source + ' · демо'}</span>
      </div>
      {track.id === current.id && playing && <AudioLines size={17} className="accent"/>}
      <span className="track-time">{track.duration ? clock(track.duration) : '—'}</span>
    </button>
    <button className={'icon-button tiny ' + (favorites.includes(track.id) ? 'liked' : '')}
      onClick={() => like(track)} aria-label="Избранное"><Heart size={18} fill={favorites.includes(track.id) ? 'currentColor' : 'none'}/></button>
    <button className="icon-button tiny" onClick={() => setMenu(track)} aria-label="Действия с треком"><MoreHorizontal size={19}/></button>
  </div>

  const onlineRow = (track: OnlineTrack,shelf?:OnlineTrack[]) => {
    const local=tracks.find(t=>t.id===offlineId(track))
    const existingLocal=local||matched.find(t=>sameRecording(t,track))
    const liked = local ? favorites.includes(local.id) : onlineFavorites.some(t => t.id === track.id)
    const selected=providerTrack?.id===track.id || current.id===track.id || current.id===local?.id
    const canDownload=downloadableCandidate(track) && !local
    const canPlay=!!existingLocal || onlineBackend(track)!=='external' || !!getEmbed(track)
    return <div key={track.id} className={'online-row'+(selected?' selected-online':'')}>
      <div className="online-track-link online-track-info">
        <Cover track={asTrack(track)}/>
        <div className="track-info">
          <strong>{track.title}</strong><small>{shelf?<button type="button" className="artist-search" aria-label={'Найти исполнителя '+track.artist} onClick={()=>searchArtist(track.artist)}>{track.artist}</button>:track.artist}</small>
          <a className="source-line source-link" href={track.href} target="_blank" rel="noopener noreferrer" aria-label={`Открыть ${track.title} в ${track.source}`}>
            {track.source==='YouTube'?<img className="yt-icon" src={youtubeIcon} alt=""/>:<i className={'source-dot '+(track.source==='Audius'?'audius':track.source==='Apple Music'?'apple':'other')}/>} {track.source} · {local?'на устройстве':track.source==='YouTube'?'видео':track.source==='Openverse'?(track.license?'лицензия '+track.license+' · проверить':'на сайте'):onlineBackend(track)==='audio'?'онлайн':'на сервисе'}
          </a>
        </div>
        <span className="track-time">{track.duration?clock(track.duration):'—'}</span>
      </div>
      {canPlay?<button className="icon-button tiny online-play" onClick={()=>{rememberQuery();if(existingLocal){if(active.current.id===existingLocal.id)togglePlayback();else chooseTrack(existingLocal,false,shelf?.map(asTrack))}else selectOnline(track,shelf)}}
        aria-label={`${selected&&(playing||busy)?'Пауза':'Play'}: ${track.title}`} title={onlineBackend(track)==='external'||(track.source==='Apple Music'&&!appleToken)?'Открыть плеер сервиса в полном поиске':selected&&playing?'Пауза':'Воспроизвести'}>
        {selected&&busy?<OrnamentLoader size={22}/>:selected&&playing?<Pause size={19} fill="currentColor"/>:<Play size={19}/>}
      </button>:<a className="online-external" href={track.href} target="_blank" rel="noopener noreferrer" aria-label={`Слушать в ${track.source}: ${track.title}`}><ExternalLink size={16}/></a>}
      {canDownload && <button className="icon-button tiny download-track" aria-label={'Скачать разрешённый трек: '+track.title} title="Сохранить для офлайн" disabled={!!downloading} onClick={()=>{rememberQuery();void downloadTrack(track)}}>
        {downloading===track.id?<OrnamentLoader size={22}/>:<Download size={17}/>}
      </button>}
      <button className={'icon-button tiny '+(liked?'liked':'')} onClick={()=>{if(local)like(local);else saveOnline(track)}}
        aria-label={`${liked?'Удалить из избранного':'Добавить в избранное'}: ${track.title}`} aria-pressed={liked}>
        <Heart size={19} fill={liked?'currentColor':'none'}/>
      </button>
      <button className="icon-button tiny online-more" onClick={()=>setMenu(local||asTrack(track))} aria-label={'Действия: '+track.title}><MoreHorizontal size={18}/></button>
    </div>
  }
  const catalogGroup = (name: OnlineSource, state: ReturnType<typeof useCatalogSearch>, retry: () => void) => {
    const list=source==='Все'?state.tracks.filter(t=>!mergedIds.has(t.id)):state.tracks
    return <div className="search-group">
      <div className="search-group-title">
        <span className="online-source">{name==='YouTube'?<img className="yt-icon" src={youtubeIcon} alt=""/>:<i className={'source-dot '+(name==='Audius'?'audius':name==='Apple Music'?'apple':'other')}/>}{name}</span>
        {state.status==='ready' && <span>{list.length}</span>}
      </div>
      {searchTerm.length<2?<p className="search-empty">Введи минимум два символа.</p>:
        state.status==='error'?<div className="search-status"><p>{state.error}</p><button className="text-button" onClick={retry}>Повторить</button></div>:
        state.status==='idle'?<p className="search-empty">Выполни поиск.</p>:
        state.status!=='ready'?<div className="search-status" role="status"><OrnamentLoader size={20}/>Ищем в {name}…</div>:
        list.length?<>{(expanded?list:list.slice(0,5)).map(t=>onlineRow(t))}
          {!expanded&&list.length>5&&<button className="import-button" onClick={()=>setExpanded(true)}>Все результаты {name} <ChevronRight size={16}/></button>}</>:
        <p className="search-empty">{state.tracks.length?'Совпадения показаны выше.':'Ничего не найдено в '+name+'.'}</p>}
    </div>
  }

  useMediaSession({active:!!(current.url||current.online&&onlineBackend(current.online)==='audio')&&!providerTrack,track:current,playing,position:elapsed,duration:length,actions:{
    play:()=>resumeNative(),pause:()=>pauseNative(),stop:()=>{pauseNative();if(audio.current&&Number.isFinite(audio.current.duration))audio.current.currentTime=0;positionRef.current=0;setElapsed(0);persistPlayback()},
    next:()=>step(1),previous:()=>step(-1),seek:(seconds)=>{const p=audio.current;if(p&&Number.isFinite(p.duration)){p.currentTime=Math.max(0,Math.min(p.duration,seconds));positionRef.current=p.currentTime;setElapsed(p.currentTime);persistPlayback()}}
  }})
  return <div className="app-shell" data-app-version={APP_VERSION}>
    <input ref={input} type="file" accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.opus" multiple hidden disabled={loading || importing} onChange={event => { void importFiles(event) }}/>
    <audio ref={audio} loop={repeat==='one' && !preview} preload="none"
      onPlay={()=>{if(active.current.online?.source==='Apple Music')return;if(!recovery.current.wanted){audio.current?.pause();return}setPlaying(true)}}
      onPause={()=>{const p=audio.current;if(active.current.online?.source==='Apple Music'||!p?.paused)return;setPlaying(false);if(!pendingStart.current&&!p.ended){recovery.current.wanted=false;cancelRetry();persistPlayback()}}}
      onTimeUpdate={()=>{const p=audio.current;if(!p||active.current.online?.source==='Apple Music'||recovery.current.resume>0||!p.getAttribute('src'))return;positionRef.current=p.currentTime;setElapsed(p.currentTime);if(Date.now()-lastMemoryWrite.current>4000){lastMemoryWrite.current=Date.now();persistPlayback()}}}
      onPlaying={()=>{if(!recovery.current.wanted){audio.current?.pause();return}pendingStart.current=false;setPlaying(true);cancelRetry();setStreamStatus('')}}
      onWaiting={()=>scheduleRetry()} onStalled={()=>scheduleRetry()}
      onLoadedMetadata={() => {
        const p=audio.current,r=recovery.current
        if(p&&r.resume>0&&Number.isFinite(p.duration)){try{p.currentTime=Math.min(r.resume,Math.max(0,p.duration-.1));positionRef.current=p.currentTime;setElapsed(p.currentTime)}catch{/* non-seekable stream */}r.resume=0}
        if(active.current.online?.source==='Apple Music')return
        const duration = audio.current?.duration ?? 0
        if (Number.isFinite(duration)) {
          setLength(duration)
          const id = activeTrackId.current
          setTracks(prev => prev.map(t => t.id === id ? {...t,duration} : t))
          setCurrent(prev => prev.id === id ? {...prev,duration} : prev)
          if (id.startsWith('local:')) void saveDuration(id, duration).catch(() => { /* optional cache */ })
        }
      }}
      onEnded={() => { setPlaying(false); cancelRetry();if (recovery.current.wanted&&active.current.online?.source!=='Apple Music') step(1,true) }}
      onError={() => {if(active.current.online?.source!=='Apple Music'){setPlaying(false);if(audio.current?.error?.code===2||!navigator.onLine)scheduleRetry(2000);else{recovery.current.wanted=false;pendingStart.current=false;cancelRetry();setStreamStatus('')}}}}/>

    <main ref={surface} className={'screen screen-' + screen}>
      {screen === 0 && <>
        <header className="topbar">
          <button type="button" className="wordmark home-brand" onClick={()=>navigate(0)} aria-label="ZIFA MUSIC — на главную" title={'ZIFA MUSIC '+APP_VERSION}><span className="brand-mark"><AudioLines size={21}/></span>ZIFA <span>MUSIC</span></button>
          <button className="icon-button" title="Добавить музыку" disabled={loading || importing} onClick={() => {setAdding(true);setLinkError('')}}><CirclePlus size={24}/></button>
        </header>
        <div className="search-wrap" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)){window.clearTimeout(searchBlurTimer.current);searchBlurTimer.current=window.setTimeout(()=>{setSearchFocused(false);setHistoryIndex(-1)},160)}}}><form className="search" onSubmit={event => { event.preventDefault(); if(searchTerm.length<2)return; if(historyIndex>=0&&historySuggestions[historyIndex]){chooseHistory(historySuggestions[historyIndex]);return} rememberQuery();setYoutubeQuery(searchTerm);setExpanded(true) }}>
          {expanded && <button type="button" className="icon-button" onClick={() => {setExpanded(false);setProviderTrack(null)}} aria-label="Назад"><ArrowLeft size={19}/></button>}
          <button type="submit" className="search-submit" aria-label="Найти музыку" title="Начать поиск"><Search size={20}/></button>
          <input enterKeyHint="search" aria-label="Поиск музыки" placeholder="Найти музыку" value={query}
            autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={historySuggestions.length>0} aria-controls={historySuggestions.length?'search-history-options':undefined} aria-activedescendant={historyIndex>=0&&historySuggestions[historyIndex]?'history-option-'+historyIndex:undefined}
            onFocus={()=>{window.clearTimeout(searchBlurTimer.current);setSearchFocused(true)}}
            onClick={()=>{window.clearTimeout(searchBlurTimer.current);setSearchFocused(true)}}
            onKeyDown={event=>{
              if(event.key==='Escape'){setSearchFocused(false);setHistoryIndex(-1);return}
              if(!historySuggestions.length)return
              if(event.key==='ArrowDown'||event.key==='ArrowUp'){
                event.preventDefault()
                setHistoryIndex(i=>event.key==='ArrowDown'?Math.min(i+1,historySuggestions.length-1):Math.max(-1,i-1))
              }
            }}
            onChange={event => { promotePreview();if(!event.target.value.trim()){setExpanded(false);setYoutubeQuery('')}setSearchFocused(true);setHistoryIndex(-1);setProviderTrack(null);setQuery(event.target.value);setVersionsOpen([]);setSource('Все') }}/>
          {query && <button type="button" className="icon-button tiny" onClick={() => {setProviderTrack(null);promotePreview();resetSearch(true)}} aria-label="Очистить"><X size={17}/></button>}
        </form>
        {historySuggestions.length>0&&<div className="search-history search-suggestions">
          <div className="suggestion-head"><span>Недавние запросы</span><button className="text-button" type="button" onPointerDown={e=>e.preventDefault()} onClick={eraseSearchHistory}>Очистить</button></div>
          <div id="search-history-options" role="listbox" aria-label="Подходящие прошлые запросы">
            {historySuggestions.map((term,i)=><button type="button" id={'history-option-'+i} role="option" aria-selected={historyIndex===i} key={term} className={'history-item'+(historyIndex===i?' selected':'')} onPointerDown={e=>e.preventDefault()} onClick={()=>chooseHistory(term)}><History size={11}/><span>{term}</span></button>)}
          </div>
        </div>}
        </div>
        {expanded || text ? <section className="search-results">
          <div className="section-heading"><h1>{expanded ? 'Результаты поиска' : 'Быстрый поиск'}</h1>
            {!expanded && <button className="text-button" onClick={() => {rememberQuery();setYoutubeQuery(searchTerm);setExpanded(true)}}>Все <ChevronRight size={16}/></button>}</div>
          <div className="chips search-chips">{['Все','Мои файлы',...activeCatalogs].map(s =>
            <button key={s} className={s===source?'active':''} onClick={() => setSource(s)}>{s}</button>)}</div>
          {showLocal && <div className="search-group">
            <div className="search-group-title">На устройстве <span>{matched.length}</span></div>
            {(expanded ? matched : matched.slice(0,3)).map(row)}
            {!matched.length && <p className="search-empty">Нет совпадений в личных файлах.</p>}
          </div>}
          {showLocal && savedMatched.length>0 && <div className="search-group">
            <div className="search-group-title">Сохранённые онлайн <span>{savedMatched.length}</span></div>
            {(expanded?savedMatched:savedMatched.slice(0,3)).map(t=>onlineRow(t))}
          </div>}
          {merged.length>0&&<div className="search-group">
            <div className="search-group-title">Доступные версии <span>{merged.length}</span></div>
            {(expanded?merged:merged.slice(0,3)).map(g=><div key={g.best.id}>
              {onlineRow(g.best)}
              <button className="text-button version-button" onClick={()=>setVersionsOpen(prev=>prev.includes(g.best.id)?prev.filter(id=>id!==g.best.id):[...prev,g.best.id])}>
                {versionsOpen.includes(g.best.id)?'Свернуть':'Другие версии ('+g.alternatives.length+')'} <ChevronRight size={14}/>
              </button>
              {versionsOpen.includes(g.best.id)&&g.alternatives.map(t=>onlineRow(t))}
            </div>)}
            {!expanded&&merged.length>3&&<button className="import-button" onClick={()=>setExpanded(true)}>Все совпадения <ChevronRight size={16}/></button>}
          </div>}
          {(showAudius || showApple || showJamendo || showYouTube || showOpenverse) && searchTerm.length>=2 && <p className="hint online-hint">▶ — прослушать. ♡ — сохранить.</p>}
          {showAudius && catalogGroup('Audius',audius,()=>retryAudius(n=>n+1))}
          {showJamendo && catalogGroup('Jamendo',jamendo,()=>retryJamendo(n=>n+1))}
          {showApple && catalogGroup('Apple Music',apple,()=>retryApple(n=>n+1))}
          {showOpenverse && catalogGroup('Openverse',openverse,()=>retryOpenverse(n=>n+1))}
          {showYouTube && (youtubeQuery===searchTerm&&searchTerm.length>=2?catalogGroup('YouTube',youtube,()=>retryYoutube(n=>n+1)):
            <div className="search-group">
              <div className="search-group-title"><span className="online-source"><img className="yt-icon" src={youtubeIcon} alt=""/>YouTube</span></div>
              {searchTerm.length>=2?<button className="text-button" onClick={()=>{rememberQuery();setYoutubeQuery(searchTerm)}}>Искать в YouTube <Search size={15}/></button>:<p className="search-empty">Введи минимум два символа.</p>}
            </div>)}
          <section className="search-group source-settings" aria-label="Источники поиска">
            <div className="search-group-title">Источники поиска <span className="source-settings-tools"><small className="release-number">{APP_VERSION}</small><button type="button" className="icon-button tiny source-config-button" aria-label="Настройки подключений" title="Настройки подключений" onClick={()=>setCatalogConfig('connections')}><Settings size={19}/></button></span></div>
            <div className="source-choices">
              {SEARCH_CATALOGS.map(name=>{
                const enabled=activeCatalogs.includes(name),requiresKey=!catalogCredential(name,jamendoId,youtubeKey)
                return <div key={name} className={'source-pill'+(enabled?' enabled':'')}>
                  <button type="button" className={'source-choice'+(enabled?' enabled':'')+(requiresKey?' needs-key':'')} aria-pressed={enabled} aria-label={name+(requiresKey?' — подключить':' — '+(enabled?'включён':'отключён'))} title={requiresKey?'Нужен собственный ключ':enabled?'Исключить из поиска':'Включить в поиск'} onClick={()=>toggleCatalog(name)}>
                    {name==='YouTube'?<img className="yt-icon" src={youtubeIcon} alt=""/>:null}<span>{name}</span>{requiresKey?<KeyRound size={12}/>:enabled?<Check size={13}/>:null}
                  </button>
                  <a className="source-website-link" href={catalogWebsite(name,searchTerm)} onClick={rememberQuery} target="_blank" rel="noopener noreferrer" aria-label={'Сайт '+name} title={'Открыть сайт '+name}><ExternalLink size={12}/></a>
                </div>
              })}
            </div>
            <p className="hint source-settings-hint">{activeCatalogs.length===0?'Онлайн-поиск отключён. Личные файлы доступны.':'Яркие источники участвуют в поиске.'} {(!jamendoId||!youtubeKey)&&'Значок ключа — нужно подключение.'}</p>
          </section>
          {searchTerm.length>=2 && <section className="search-group external-search" aria-label="Поиск на сайтах">
            <div className="search-group-title">Поиск на сайтах <span>Открываются отдельно</span></div>
            <div className="source-choices">
              {WEB_SEARCH_SITES.map(([name])=>{
                const enabled=webSearchSites.includes(name)
                return <div key={name} className={'source-pill'+(enabled?' enabled':'')}>
                  <button className={'source-choice'+(enabled?' enabled':'')} type="button" aria-pressed={enabled} aria-label={name+' — '+(enabled?'ссылка включена':'ссылка отключена')} onClick={()=>toggleWebSite(name)}>{name}{enabled&&<Check size={13}/>}</button>
                  {enabled?<a className="source-website-link" href={webSearchWebsite(name,searchTerm)} onClick={rememberQuery} target="_blank" rel="noopener noreferrer" aria-label={'Сайт '+name} title={'Открыть сайт '+name}><ExternalLink size={12}/></a>:<span className="source-website-link unavailable" title="Включи ссылку"><ExternalLink size={12}/></span>}
                </div>
              })}
            </div>
            <p className="hint source-settings-hint">Название — переключатель; маленькая стрелка — переход на сайт. Это ссылки, не внутренний поиск.</p>
          </section>}
          <button className="import-button" onClick={()=>{setAdding(true);setLinkError('')}}><CirclePlus size={16}/> Добавить трек по ссылке</button>
        </section> : <div className="home-layout">
          <aside className="mood-rail" aria-label="Настроение и жанры">
            {moods.map(({id,label,Icon}) => <button key={id} className={'mood-button '+(!genre&&!personalOpen&&mood===id?'active':'')}
              onClick={()=>openDiscovery(id)} title={label}><Icon size={22} strokeWidth={1.65}/><span>{label}</span></button>)}
            <div className="rail-divider" aria-hidden="true"/>
            {discoveryGenres.map(item=>{const Icon=genreIcons[item.id];return <button key={item.id} type="button" className={'mood-button '+(genre===item.id?'active':'')} aria-pressed={genre===item.id} onClick={()=>openDiscovery('all',item.id)} title={item.label}><Icon size={21} strokeWidth={1.6}/><span>{item.label}</span></button>})}
          </aside>
          <section className="track-list" key={detailKey||'home'}>
            {detailKey?<><div className="section-heading discovery-detail-heading">
              <button type="button" className="text-button discovery-back" onClick={()=>openDiscovery()} aria-label="Ко всем подборкам"><ArrowLeft size={20}/></button>
              <h1>{detailLabel}</h1>
              <button className="icon-button tiny" onClick={()=>setRecommendRefresh(n=>n+1)} title="Обновить подборку" aria-label="Обновить подборку"><RefreshCw size={17}/></button>
            </div>
            <DiscoveryFeed key={detailKey+'-'+recommendRefresh} label={detailLabel||''} mood={mood} genre={genre||undefined} catalogs={activeCatalogs} jamendoId={jamendoId} artists={taste.artists} genres={taste.genres} excludedIds={personalOpen?excludedRecommendations:[]} refresh={recommendRefresh} renderTrack={onlineRow}/>
            </>:<>
              <div className="section-heading"><h1>Моя музыка</h1><span className="count">{homeSaved.length}</span></div>
              <p className={'hint'+(loading?' loading-hint':'')}>{loading&&<OrnamentLoader size={19}/>} {loading?'Загрузка медиатеки…':importing?importStatus:hasRealTracks?'Личные файлы и сохранённые треки':'Демо-коллекция'}</p>
              <div className="home-recent" aria-label="Последние сохранённые">
                {homeSaved.length>0&&homeSaved.every(t=>t.online)&&<div className="search-group-title">Сохранённые онлайн <span>{homeSaved.length}</span></div>}
                {homeSaved.map(t=>t.online?onlineRow(t.online):row(t))}
              </div>
              <button className="import-button" disabled={loading || importing} onClick={()=>input.current?.click()}><CirclePlus size={19}/> Добавить свои MP3 / FLAC</button>
              {recSources&&<section className="search-group mood-discovery" aria-label="Для тебя">
                <div className="search-group-title personal-heading">
                  <button type="button" className="discovery-open" aria-label="Открыть подборку Для тебя" onClick={()=>openDiscovery('all',null,true)}><strong>Для тебя</strong><ChevronRight size={17}/></button>
                  <button className="icon-button tiny" onClick={()=>setRecommendRefresh(n=>n+1)} title="Обновить подборку" aria-label="Обновить подборку"><RefreshCw size={17}/></button>
                </div>
                {recommendations.status==='loading'?<div className="search-status" role="status"><OrnamentLoader size={20}/>Подбираем музыку…</div>:
                  recommendations.status==='error'?<p className="search-empty">Каталоги недоступны. Сохранённые файлы остаются на устройстве.</p>:
                  recommendations.tracks.length?recommendations.tracks.slice(0,9).map(t=>onlineRow(t,recommendations.tracks)):<p className="search-empty">Пока нет новых совпадений. Попробуй обновить подборку.</p>}
                {recommendations.partial&&<p className="hint">Некоторые каталоги сейчас недоступны.</p>}
              </section>}
              <div className="discovery-directory">
                <h2 className="discovery-directory-title">По жанрам</h2>
                {discoveryGenres.map(item=><DiscoveryShelf key={item.id} label={item.label} genre={item.id} catalogs={activeCatalogs} jamendoId={jamendoId} artists={taste.artists} genres={taste.genres} renderTrack={onlineRow} onOpen={()=>openDiscovery('all',item.id)}/>)}
                <h2 className="discovery-directory-title">По настроению</h2>
                {moods.filter(item=>item.id!=='all').map(item=><DiscoveryShelf key={item.id} label={item.label} mood={item.id} catalogs={activeCatalogs} jamendoId={jamendoId} artists={taste.artists} genres={taste.genres} renderTrack={onlineRow} onOpen={()=>openDiscovery(item.id)}/>)}
              </div>
            </>}
          </section>
        </div>}
      </>}
      {screen === 1 && <section className="player" style={{ '--player-tint': current.color } as CSSProperties}>
        <header className="topbar"><button className="icon-button" onClick={() => navigate(playerReturn)} aria-label="Назад"><ArrowLeft size={22}/></button>
          <span className="player-label">Сейчас играет</span>
          <button className="icon-button" onClick={() => setMenu(current)} aria-label="Настройки трека"><MoreHorizontal size={24}/></button>
        </header>
        {widgetTrack?<div className="player-content provider-content">
          <div className="song-heading"><div><h1><Marquee key={widgetTrack.id} text={widgetTrack.title}/></h1><p><Marquee text={widgetTrack.artist}/></p></div><button className={'icon-button '+(isLiked(current)?'liked':'')} onClick={()=>like(current)} aria-label="Избранное"><Heart size={25} fill={isLiked(current)?'currentColor':'none'}/></button></div>
          <div className="track-origin">{widgetTrack.source} · онлайн</div>
          {widget?<iframe key={widgetTrack.id} src={widget.url} title={'Плеер '+widgetTrack.source} referrerPolicy="strict-origin-when-cross-origin" height={widget.height} allow="autoplay; encrypted-media; fullscreen" allowFullScreen/>:<a className="import-button" href={widgetTrack.href} target="_blank" rel="noopener noreferrer">Открыть источник <ExternalLink size={17}/></a>}
          <a className="text-button source-link" href={widgetTrack.href} target="_blank" rel="noopener noreferrer">Открыть в {widgetTrack.source}<ExternalLink size={14}/></a>
        </div>:<div className="player-content native-player">
          <Cover track={current} large/>
          <div className="song-heading"><div><h1><Marquee key={current.id} text={current.title}/></h1><p><Marquee text={current.artist}/></p></div>
            <button className={'icon-button '+(isLiked(current)?'liked':'')} onClick={() => like(current)} aria-label="Избранное"><Heart size={26} fill={isLiked(current)?'currentColor':'none'}/></button></div>
          <div className="track-origin">{current.online?current.source+' · онлайн':current.url ? (current.stored ? 'Личный файл · на устройстве' : 'Личный файл · только в этой сессии') : current.source+' · демонстрационный трек без аудио'}</div>
          <div className="player-controls-area">
          <input aria-label="Перемотка" className="seek" type="range" min={0} max={length || 1}
            value={Math.min(elapsed,length || 1)} disabled={!(current.url||current.online) || busy} onChange={event => seek(Number(event.target.value))}/>
          <div className="times"><span>{clock(elapsed)}</span><span>{clock(length)}</span></div>
          <div className="play-controls">
            <button className={'icon-button '+(shuffle?'accent':'')} onClick={changeShuffle} aria-label="Случайный порядок" aria-pressed={shuffle}><Shuffle size={22}/></button>
            <button className="icon-button" onClick={() => step(-1)} aria-label="Предыдущий"><SkipBack size={28} fill="currentColor"/></button>
            <button className="play-large" onClick={playPause} aria-label={playing?'Пауза':'Воспроизвести'}>{busy?<OrnamentLoader size={36} inverse/>:playing?<Pause size={31} fill="currentColor"/>:<Play size={31} fill="currentColor"/>}</button>
            <button className="icon-button" onClick={() => step(1)} aria-label="Следующий"><SkipForward size={28} fill="currentColor"/></button>
            <button className={'icon-button '+(repeat!=='off'?'accent':'')} onClick={() => setRepeat(cycleRepeat(repeat))} aria-label="Повтор" aria-pressed={repeat!=='off'} title={repeat==='off'?'Повтор выключен':repeat==='all'?'Повтор всей очереди':'Повтор одного трека'}>{repeat==='one'?<Repeat1 size={22}/>:<Repeat size={22}/>}</button>
          </div>
          </div>
          {!current.url && !current.online && <button className="import-button" disabled={loading || importing} onClick={() => input.current?.click()}><CirclePlus size={19}/> Добавить настоящий аудиофайл</button>}
        </div>}
      </section>}
      {screen === 2 && <section className="library-screen">
        <header className="topbar"><h1>Моя музыка</h1><button className="icon-button" disabled={loading || importing} onClick={() => {setAdding(true);setLinkError('')}} title="Добавить музыку"><CirclePlus size={24}/></button></header>
        <div className="chips library-chips">
          {([{id:'favorites',label:'Избранное'},{id:'playlists',label:'Плейлисты'},{id:'files',label:'Скачанные'}] as const).map(c =>
            <button key={c.id} className={collection===c.id?'active':''} onClick={()=>{setCollection(c.id);setPlaylistId(null)}}>{c.label}</button>)}
        </div>
        {collection==='files' && <p className={'hint'+(loading?' loading-hint':'')}>{loading&&<OrnamentLoader size={32}/>} {loading ? 'Загрузка…' : importing ? importStatus : `${tracks.filter(t => t.stored).length} сохранено · ${(tracks.reduce((sum, t) => sum + (t.stored ? t.size ?? 0 : 0), 0) / 1048576).toFixed(1)} МБ`}</p>}
        {collection==='playlists'?<div className="playlist-section">
          {selectedPlaylist?<><div className="playlist-header"><button className="text-button back-link" onClick={()=>setPlaylistId(null)}><ArrowLeft size={17}/><strong>{selectedPlaylist.name}</strong></button>
            <button className="icon-button tiny" aria-label="Переименовать плейлист" onClick={()=>{setPlaylistDraft(selectedPlaylist.name);setPlaylistDialog({kind:'rename',id:selectedPlaylist.id})}}><Pencil size={17}/></button>
            <button className="icon-button tiny" aria-label="Удалить плейлист" onClick={()=>deletePlaylist(selectedPlaylist)}><Trash2 size={17}/></button></div>
            {!!selectedPlaylist.entries.length&&<button className="import-button" onClick={()=>{const list=selectedPlaylist.entries.map(resolveEntry).filter((t):t is Track=>!!t&&eligible(t));const next=list[0];if(next)chooseTrack(next,false,list);else toast('Нет треков для непрерывного воспроизведения.')}}><Play size={17}/> Воспроизвести плейлист</button>}
            {selectedPlaylist.entries.map((entry,i)=>{const t=resolveEntry(entry);return <div key={entry.id} className="playlist-entry">
              {t?(t.online?onlineRow(t.online):row(t)):<p className="hint">{entry.title} · файл недоступен</p>}
              {!t&&<button className="text-button" onClick={()=>editEntry(selectedPlaylist.id,i,0)}>Убрать</button>}
            </div>})}
            {!selectedPlaylist.entries.length&&<p className="hint playlist-empty">Добавляй треки через меню •••.</p>}
          </>:<><button className="import-button" onClick={()=>openPlaylist()}><CirclePlus size={18}/> Создать плейлист</button>{playlists.map(p=><button key={p.id} className="playlist-card" onClick={()=>setPlaylistId(p.id)}><span className="playlist-icon"><ListMusic size={23}/></span><span><strong>{p.name}</strong><small>{p.entries.length} треков</small></span><ChevronRight size={18}/></button>)}</>}
        </div>:<>
          {libraryTracks.map(row)}
          {collection==='favorites' && onlineOnly.length>0 && <div className="saved-online-group">
            <div className="search-group-title">Онлайн <span>{onlineOnly.length}</span></div>
            {onlineOnly.map(t=>onlineRow(t))}
          </div>}
          {!libraryTracks.length && !(collection==='favorites' && onlineOnly.length) && <div className="empty"><Heart size={30} strokeWidth={1.3}/><p>{collection==='favorites'?'Нажми на сердечко рядом с любимым треком.':'Добавь собственные аудиофайлы.'}</p></div>}
        </>}
      </section>}

    </main>
    <div className="bottom">
      <div className="notice-stack">
      {downloading&&<div className="import-status" role="status"><OrnamentLoader size={26}/> Сохраняем разрешённый трек…</div>}
      {importing && <div className="import-status" role="status"><OrnamentLoader size={26}/>{importStatus}</div>}
      {streamStatus&&!notice&&!importing&&<div className="notice" role="status">{streamStatus.startsWith('Восстанавливаем')&&<OrnamentLoader size={26}/>} {streamStatus}</div>}
      {visibleEasterMessage&&<div className="easter-notice" role="status"><Heart size={16}/>{visibleEasterMessage}</div>}
      {notice && !importing && <div role="status" className="notice">{notice}<button className="icon-button tiny" onClick={()=>setNotice('')} aria-label="Закрыть"><X size={16}/></button></div>}
      {undoNotices.map(n=><div key={n.id} className="notice undo-notice" role="status"><span>{n.message}</span><button className="text-button" onClick={()=>cancelUndo(n.id)}>Отменить</button><i className="undo-line"/></div>)}
      </div>
      {screen===0 && expanded && providerTrack && getEmbed(providerTrack) && <div className="expanded-provider">
        <div className="provider-actions">
          <a className="source-link" href={providerTrack.href} target="_blank" rel="noopener noreferrer">{providerTrack.source} <ExternalLink size={13}/></a>
          <button className={'icon-button tiny '+(onlineFavorites.some(t=>t.id===providerTrack.id)?'liked':'')} onClick={()=>saveOnline(providerTrack)} aria-label="Избранное онлайн"><Heart size={18} fill={onlineFavorites.some(t=>t.id===providerTrack.id)?'currentColor':'none'}/></button>
          <button className="icon-button tiny" onClick={()=>setProviderTrack(null)} aria-label="Закрыть плеер сервиса"><X size={18}/></button>
        </div>
        <iframe key={providerTrack.id} src={getEmbed(providerTrack)!.url} title={'Плеер '+providerTrack.source} referrerPolicy="strict-origin-when-cross-origin" height={getEmbed(providerTrack)!.height} allow="autoplay; encrypted-media; fullscreen" allowFullScreen/>
      </div>}
      {screen!==1 && !(screen===0&&expanded&&providerTrack) && <div className="mini-player">
        <div className="mini-progress" style={{width: (shownLength ? Math.min(100,shownElapsed/shownLength*100) : 0)+'%'}}/>
        <button className="mini-title" onClick={()=>navigate(1)}><Cover track={shown}/><span><strong><Marquee key={shown.id} text={shown.title}/></strong><small>{shown.artist}</small></span></button>
        <button className={'icon-button mini-heart '+(isLiked(shown)?'liked':'')} disabled={!shown.url&&!shown.online} aria-label="Избранное мини-плеера" aria-pressed={isLiked(shown)} onClick={()=>like(shown)}><Heart size={21} fill={isLiked(shown)?'currentColor':'none'}/></button>
        <button className="icon-button" onClick={playPause} aria-label={shownPlaying?'Пауза':'Воспроизвести'}>{busy?<OrnamentLoader size={25}/>:shownPlaying?<Pause size={23} fill="currentColor"/>:<Play size={23} fill="currentColor"/>}</button>
        <button className="icon-button" onClick={()=>step(1)} aria-label="Следующий"><SkipForward size={23} fill="currentColor"/></button>
      </div>}
      <nav className="navigation" aria-label="Основные экраны">
        {([{Icon:ShanyrakIcon,label:'Главная'},{Icon:IrekIcon,label:'Плеер'},{Icon:KoshkarIcon,label:'Моя музыка'}] as const).map(({Icon,label},i) =>
          <button key={label} className={screen===i?'active':''} onClick={()=>navigate(i as Screen)} aria-current={screen===i?'page':undefined}><Icon size={23} strokeWidth={screen===i?2:1.7}/><span>{label}</span></button>)}
      </nav>
    </div>
    {catalogConfig&&<div className="modal-backdrop" onClick={()=>{if(!appleConnecting)setCatalogConfig(null)}}>
      <section className="track-menu source-config-dialog" role="dialog" aria-modal="true" aria-label="Настройки подключений" onClick={e=>e.stopPropagation()}>
        <div className="menu-heading"><strong>Подключения <small className="release-number">· {APP_VERSION}</small></strong><button className="icon-button" onClick={()=>setCatalogConfig(null)} disabled={appleConnecting} aria-label="Закрыть"><X size={21}/></button></div>
        <div className="chips source-config-tabs">{(['Jamendo','YouTube','Apple Music'] as const).map(name=><button type="button" key={name} className={catalogConfig===name?'active':''} onClick={()=>setCatalogConfig(name)} disabled={appleConnecting}>{name}</button>)}</div>
        {catalogConfig==='connections'&&<p className="hint">Выбери сервис для настройки доступа. Выключение источника не удаляет его ключ или сохранённую музыку.</p>}
        {catalogConfig==='Jamendo'&&<form className="catalog-config" onSubmit={e=>{e.preventDefault();saveJamendo()}}>
          <p className="hint">Нужен собственный Client ID. <a href="https://developer.jamendo.com/" target="_blank" rel="noopener noreferrer">Получить в Jamendo</a>. Сохраняется в этом браузере.</p>
          <input aria-label="Client ID Jamendo" placeholder="Client ID" value={jamendoDraft} onChange={e=>setJamendoDraft(e.target.value)} autoComplete="off" spellCheck={false}/>
          <button className="import-button" type="submit">Сохранить настройку</button>
          {jamendoId&&<button className="text-button" type="button" onClick={()=>setJamendoDraft('')}>Очистить Client ID</button>}
        </form>}
        {catalogConfig==='YouTube'&&<form className="catalog-config" onSubmit={e=>{e.preventDefault();saveYoutubeKey()}}>
          <p className="hint">Нужен ключ YouTube Data API v3 из <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer">Google Cloud</a>. Ограничь ключ этим API и разрешёнными адресами сайта. Ключ хранится в браузере; он не является секретом серверного приложения.</p>
          <p className="hint">Поиск запускается после Enter или лупы, чтобы не тратить квоту при вводе. Видео — в официальном видимом плеере. <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">Условия YouTube</a> · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Политика Google</a>.</p>
          <input type="password" aria-label="YouTube API key" placeholder="YouTube API key" value={youtubeDraft} onChange={e=>setYoutubeDraft(e.target.value)} autoComplete="off" spellCheck={false}/>
          <button className="import-button" type="submit">Сохранить ключ</button>
          {youtubeKey&&<button className="text-button" type="button" onClick={()=>setYoutubeDraft('')}>Очистить ключ</button>}
        </form>}
        {catalogConfig==='Apple Music'&&<div className="catalog-config">
          <p className="hint">Поиск работает без токена. Для полного прослушивания своими кнопками нужен подписанный <a href="https://developer.apple.com/musickit/" target="_blank" rel="noopener noreferrer">MusicKit Developer Token</a> (не закрытый ключ) и активная подписка.</p>
          <input type="password" aria-label="MusicKit Developer Token" placeholder="Developer Token" value={appleDraft} onChange={e=>setAppleDraft(e.target.value)} autoComplete="off" spellCheck={false}/>
          <button className="import-button" onClick={()=>void connectApple()} disabled={appleConnecting}>Подключить MusicKit</button>
          {appleToken&&<button className="text-button" onClick={()=>void authorizeApple()} disabled={appleConnecting}>Войти в Apple Music</button>}
        </div>}
      </section>
    </div>}
    {adding && <div className="modal-backdrop" onClick={()=>setAdding(false)}>
      <section className="track-menu add-music-dialog" role="dialog" aria-modal="true" aria-label="Добавить музыку" onClick={e=>e.stopPropagation()}>
        <div className="menu-heading"><strong>Добавить музыку</strong><button className="icon-button" onClick={()=>setAdding(false)} aria-label="Закрыть"><X size={21}/></button></div>
        <button onClick={()=>{setAdding(false);input.current?.click()}}><FolderOpen size={20}/> Свой MP3 / FLAC</button>
        <form onSubmit={e=>{e.preventDefault();addLink()}} className="catalog-config">
          <strong>По ссылке на трек</strong>
          <p className="hint">YouTube, Spotify, SoundCloud, Deezer, Apple Music, Audius, Jamendo, Bandcamp, Free Music Archive, Openverse. Сохраняется ссылка, не аудиофайл.</p>
          <input type="url" aria-label="Ссылка на трек" placeholder="https://…" value={link} onChange={e=>setLink(e.target.value)} required/>
          <input aria-label="Название трека" placeholder="Название трека" value={linkTitle} onChange={e=>setLinkTitle(e.target.value)} required/>
          <input aria-label="Исполнитель" placeholder="Исполнитель (необязательно)" value={linkArtist} onChange={e=>setLinkArtist(e.target.value)}/>
          {linkError && <p role="alert" className="link-error">{linkError}</p>}
          <button type="submit" className="import-button"><CirclePlus size={18}/> Добавить к себе</button>
        </form>
      </section>
    </div>}
    {playlistDialog&&<div className="modal-backdrop" onClick={()=>setPlaylistDialog(null)}>
      <section className="track-menu playlist-dialog" role="dialog" aria-modal="true" aria-label="Плейлист" onClick={e=>e.stopPropagation()}>
        <div className="menu-heading"><strong>{playlistDialog.kind==='rename'?'Переименовать':playlistDialog.kind==='add'?'Добавить в плейлист':'Новый плейлист'}</strong><button className="icon-button" onClick={()=>setPlaylistDialog(null)} aria-label="Закрыть"><X size={20}/></button></div>
        {playlistDialog.kind==='add'&&playlists.map(p=><button key={p.id} onClick={()=>addToList(p.id,playlistDialog.track!)}><ListMusic size={19}/>{p.name}</button>)}
        <form className="catalog-config" onSubmit={e=>{e.preventDefault();submitPlaylist()}}><input aria-label="Название плейлиста" maxLength={80} placeholder="Название плейлиста" required value={playlistDraft} onChange={e=>setPlaylistDraft(e.target.value)}/><button type="submit" className="import-button">{playlistDialog.kind==='rename'?'Сохранить':'Создать плейлист'}</button></form>
      </section>
    </div>}
    {menu && <div className="modal-backdrop" onClick={()=>setMenu(null)}>
      <section className="track-menu" role="dialog" aria-label="Действия с треком" aria-modal="true" onClick={event=>event.stopPropagation()}>
        <div className="menu-heading"><Cover track={menu}/><div><strong>{menu.title}</strong><small>{menu.artist}</small></div><button className="icon-button" onClick={()=>setMenu(null)} aria-label="Закрыть"><X size={21}/></button></div>
        <button onClick={()=>{if(menu.online&&needsWidget(menu.online)){selectOnline(menu.online);setMenu(null);return}if (menu.id !== current.id) chooseTrack(menu);navigate(1)}}><Play size={20}/> Открыть проигрыватель</button>
        {menuPlaylistIndex>=0&&selectedPlaylist&&<>
          <button disabled={menuPlaylistIndex===0} onClick={()=>{editEntry(selectedPlaylist.id,menuPlaylistIndex,-1);setMenu(null)}}><ChevronUp size={19}/> Выше в плейлисте</button>
          <button disabled={menuPlaylistIndex===selectedPlaylist.entries.length-1} onClick={()=>{editEntry(selectedPlaylist.id,menuPlaylistIndex,1);setMenu(null)}}><ChevronDown size={19}/> Ниже в плейлисте</button>
          <button onClick={()=>{editEntry(selectedPlaylist.id,menuPlaylistIndex,0);setMenu(null)}}><X size={19}/> Убрать из плейлиста</button>
        </>}
        {(menu.url||menu.online)&&<button onClick={()=>openPlaylist(menu)}><ListPlus size={20}/> Добавить в плейлист</button>}
        <button onClick={()=>{like(menu);setMenu(null)}}><Heart size={20}/>{isLiked(menu)?'Убрать из избранного':'В избранное'}</button>
        <button onClick={()=>{if(menu.online&&downloadableCandidate(menu.online)){void downloadTrack(menu.online);setMenu(null);return}toast(menu.online?'Онлайн-трек: доступен только через подключённый сервис.':menu.url?(menu.stored?'Файл сохранён в памяти этого браузера.':'Файл доступен только в этой сессии.'):'Скачивание появится после подключения разрешённых источников.');setMenu(null)}}><Download size={20}/> Автономное прослушивание</button>
        <button onClick={()=>{toast(menu.online?'Источник: '+menu.source:menu.url ? (menu.origin?menu.origin.source+' · '+(menu.origin.license||'разрешено автором'):(menu.fileName || 'Личный файл')) : 'Источник: '+menu.source+' (тестовая запись)');setMenu(null)}}><FolderOpen size={20}/> Информация о файле</button>
        {(menu.online||menu.origin) && <a className="text-button" href={menu.online?.href||menu.origin?.href} target="_blank" rel="noopener noreferrer"><ExternalLink size={18}/> Открыть источник</a>}
        {menu.url && <button className="delete-track" onClick={()=>{void removeLocalTrack(menu)}}><Trash2 size={20}/> Удалить из медиатеки</button>}
      </section>
    </div>}
    {showLaunch&&<div className="launch-screen" role="status" aria-label="Загрузка ZIFA MUSIC"><OrnamentLoader size={112} speed={2.4}/><div className="wordmark">ZIFA MUSIC</div></div>}
    {newYear&&<section className="new-year-screen" role="dialog" aria-modal="true" aria-label="Новогоднее поздравление"><OrnamentLoader size={100}/><h1>С Новым годом, Зифа!</h1><p>Пусть каждый день этого года звучит по-особенному.</p><p>С любовью, Вадим ♡</p><button className="import-button" onClick={()=>{playKindSound();setNewYear(false)}}>К музыке</button></section>}
  </div>
}

export default App
