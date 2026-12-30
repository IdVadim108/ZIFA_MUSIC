import type { OnlineTrack } from './onlineSearch'
import { jamendoById,jamendoStream } from './onlineSearch'

/** Only official playback APIs; no downloads, hidden provider widgets, or preview file extraction. */
export type PlaybackBackend = 'audio' | 'external'
export function onlineBackend(track: OnlineTrack): PlaybackBackend {
  if (track.source==='Audius' && /^audius:[A-Za-z0-9]+$/.test(track.id) && !track.restricted) return 'audio'
  if (track.source==='Jamendo' && /^jamendo:\d+$/.test(track.id)) return 'audio'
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
