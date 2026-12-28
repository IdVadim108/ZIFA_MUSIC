import type {OnlineTrack} from './onlineSearch'
import {jamendoById} from './onlineSearch'
import {readLocalFile} from './musicStorage'
import type {StoredTrack} from './musicStorage'

export function downloadableCandidate(t:OnlineTrack):boolean{
  return t.downloadable===true && ((t.source==='Jamendo'&&/^jamendo:\d+$/.test(t.id)) ||
    (t.source==='Audius'&&/^audius:[A-Za-z0-9]+$/.test(t.id)&&!t.restricted))
}
export const offlineId=(t:OnlineTrack)=>'local:download:'+t.id

/** Runs only on an explicit click in the browser. Re-check the rights flag before each request.
 * Never reads a streaming/preview/video URL as a file or bypasses a service restriction.
 */
export async function saveAllowedAudio(t:OnlineTrack,clientId:string,signal:AbortSignal):Promise<StoredTrack>{
  if(!downloadableCandidate(t))throw new Error('Автор не разрешил скачивание.')
  let endpoint:URL
  let license=t.license
  if(t.source==='Jamendo'){
    const id=t.id.slice(8)
    const raw=await jamendoById(id,clientId,signal)
    if(raw.audiodownload_allowed!==true || typeof raw.audiodownload!=='string'||!raw.audiodownload)
      throw new Error('Автор не разрешил скачивание.')
    license=typeof raw.license_ccurl==='string'?raw.license_ccurl:license
    endpoint=new URL('https://api.jamendo.com/v3.0/tracks/file/')
    endpoint.searchParams.set('client_id',clientId);endpoint.searchParams.set('id',id)
    endpoint.searchParams.set('action','download');endpoint.searchParams.set('audioformat','mp32')
  }else if(t.source==='Audius'){
    const id=t.id.slice(7)
    const response=await fetch('https://api.audius.co/v1/tracks/'+id,{signal,credentials:'omit',headers:{Accept:'application/json'}})
    if(!response.ok)throw new Error('Не удалось проверить разрешение на скачивание.')
    const p=await response.json();const raw=p?.data
    if(!raw || raw.id!==id || raw.is_unlisted===true || raw.is_delete===true||raw.is_available===false ||
      (raw.downloadable!==true && raw.is_downloadable!==true)||raw.is_download_gated===true||
      (raw.download_conditions&&Object.keys(raw.download_conditions).length>0))
      throw new Error('Автор не разрешил скачивание.')
    endpoint=new URL('https://api.audius.co/v1/tracks/'+id+'/download')
  }else throw new Error('Для этого источника скачивание не предусмотрено.')
  const response=await fetch(endpoint,{signal,credentials:'omit',cache:'no-store'})
  if(!response.ok)throw new Error('Сервис не разрешил загрузку. Открой официальный сайт.')
  const type=(response.headers.get('content-type')||'').split(';')[0].toLowerCase()
  const allowed=['audio/mpeg','audio/mp3','audio/flac','audio/x-flac','audio/mp4','audio/aac','audio/wav','audio/x-wav','audio/ogg','audio/opus','audio/aiff','application/octet-stream']
  if(!allowed.includes(type))throw new Error('Сервис не вернул аудиофайл.')
  const max=100*1024*1024
  const declared=Number(response.headers.get('content-length')||0)
  if(declared>max)throw new Error('Файл больше 100 МБ. Сохрани его на сайте и добавь вручную.')
  const reader=response.body?.getReader()
  if(!reader)throw new Error('Файл недоступен.')
  const chunks:Uint8Array<ArrayBuffer>[]=[]
  let total=0
  try{
    while(true){
      const part=await reader.read()
      if(part.done)break
      total+=part.value.byteLength
      if(total>max){await reader.cancel();throw new Error('Файл больше 100 МБ.')}
      chunks.push(new Uint8Array(part.value))
    }
  }finally{reader.releaseLock()}
  if(!total)throw new Error('Сервис вернул пустой файл.')
  const exts:Record<string,string>={'audio/flac':'flac','audio/x-flac':'flac','audio/mp4':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/opus':'opus','audio/aiff':'aiff'}
  const ext=exts[type]||'mp3'
  const name=(t.artist+' - '+t.title).replace(/[\\/:*?"<>|]/g,'_').slice(0,150)+'.'+ext
  const file=new File(chunks,name,{type:type==='application/octet-stream'?'audio/mpeg':type})
  const record=await readLocalFile(file,'#b5c6b1')
  // Preserve supplied artist/title and provenance; offline copy stays on this device.
  if(!record.duration)throw new Error('Не удалось распознать аудиофайл.')
  return {...record,id:offlineId(t),title:t.title,artist:t.artist,origin:{id:t.id,source:t.source,href:t.href,license}}
}
