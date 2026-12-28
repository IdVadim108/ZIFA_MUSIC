import type { OnlineTrack } from './onlineSearch'
import { jamendoById,jamendoStream } from './onlineSearch'

/** Only official playback APIs; no downloads, hidden provider widgets, or preview file extraction. */
export type PlaybackBackend = 'audio' | 'apple' | 'external'
export function onlineBackend(track: OnlineTrack): PlaybackBackend {
  if (track.source==='Audius' && /^audius:[A-Za-z0-9]+$/.test(track.id) && !track.restricted) return 'audio'
  if (track.source==='Jamendo' && /^jamendo:\d+$/.test(track.id)) return 'audio'
  if (track.source==='Apple Music' && /^apple:\d+$/.test(track.id)) return 'apple'
  return 'external'
}
export function streamEndpoint(track: OnlineTrack, jamendoId: string): string | undefined {
  // The actual artist-authorized service handles access restrictions. Only requested on explicit Play.
  if(track.source==='Audius' && onlineBackend(track)==='audio') {
    return 'https://api.audius.co/v1/tracks/'+track.id.slice(7)+'/stream'
  }
  if(track.source==='Jamendo' && onlineBackend(track)==='audio' && jamendoId)return jamendoStream(track.streamUrl)
}
export async function resolveStream(track:OnlineTrack,jamendoId:string,signal:AbortSignal):Promise<string|undefined>{
  const direct=streamEndpoint(track,jamendoId)
  if(direct)return direct
  if(track.source==='Jamendo'&&onlineBackend(track)==='audio'&&jamendoId){
    const fresh=await jamendoById(track.id.slice(8),jamendoId,signal)
    return jamendoStream(fresh.audio)
  }
}
export interface ApplePlayer {
  setQueue(descriptor: {song:string}): Promise<unknown>
  play(): Promise<unknown>
  pause(): Promise<unknown>|void
  stop(): Promise<unknown>|void
  seekToTime(seconds:number): Promise<unknown>
  authorize(): Promise<unknown>
  readonly isPlaying: boolean
  readonly currentPlaybackTime: number
  readonly currentPlaybackDuration: number
}
type SDK = { configure(options:{developerToken:string;app:{name:string;build:string}}):Promise<ApplePlayer>; getInstance():ApplePlayer }
const sdkWindow = window as Window & { MusicKit?: SDK }
let scriptPromise:Promise<SDK>|undefined
let instance:ApplePlayer|undefined
let configuredToken=''
let pending:Promise<ApplePlayer>|undefined
export function getAppleInstance(){ return instance }
function loadSDK():Promise<SDK>{
  if(sdkWindow.MusicKit) return Promise.resolve(sdkWindow.MusicKit)
  if(scriptPromise) return scriptPromise
  scriptPromise=new Promise<SDK>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://js-cdn.music.apple.com/musickit/v3/musickit.js'
    script.async=true
    const done=()=>{
      if(!sdkWindow.MusicKit)return
      cleanup()
      resolve(sdkWindow.MusicKit)
    }
    const fail=()=>{cleanup();script.remove();scriptPromise=undefined;reject(new Error('Apple Music недоступен.'))}
    const timer=window.setTimeout(fail,15000)
    function cleanup(){window.clearTimeout(timer); document.removeEventListener('musickitloaded',done)}
    document.addEventListener('musickitloaded',done)
    script.onload=done
    script.onerror=fail
    document.head.append(script)
  })
  return scriptPromise
}
export function validDeveloperToken(token:string){return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)}
export async function configureApple(token:string):Promise<ApplePlayer>{
  if(!validDeveloperToken(token))throw new Error('Нужен действительный MusicKit Developer Token.')
  if(instance && configuredToken===token)return instance
  if(pending) { await pending; if(instance && configuredToken===token)return instance }
  const task=(async()=>{
    const sdk=await loadSDK()
    if(instance)await instance.stop()
    const player=await sdk.configure({developerToken:token,app:{name:'ZIFA MUSIC',build:'012'}})
    instance=player;configuredToken=token;return player
  })()
  pending=task
  try{return await task}finally{if(pending===task)pending=undefined}
}
