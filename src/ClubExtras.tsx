import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {Member} from './uiTypes'
import {connectVoice,type VoiceStatus} from './voice'
import {configurePush} from './push'
import './club-extras.css'

interface Props {client:SupabaseClient;userId:string;roomId:string|null;members?:string[];profileList?:Member[];onProfileChanged?:()=>unknown}
type Phrase={id:string;body:string}
type Note={id:string;body:string;opens_on:string;sender:string;recipient:string}
async function avatarBlob(file:File){
  if(file.size>12*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('12 MB altında JPEG, PNG veya WebP seç.')
  const url=URL.createObjectURL(file)
  try {
    const img=new Image();img.src=url;await img.decode()
    if(!img.naturalWidth||!img.naturalHeight)throw Error('Görsel açılamadı.')
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256
    const side=Math.min(img.naturalWidth,img.naturalHeight)
    canvas.getContext('2d')!.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,256,256)
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.82))
    if(blob?.type!=='image/webp')throw Error('Bu tarayıcı fotoğrafı WebP biçiminde kaydedemedi.')
    return blob
  }finally{URL.revokeObjectURL(url)}
}
const emptyMembers:Member[]=[]
export default function ClubExtras({client,userId,roomId,members=[],profileList=emptyMembers,onProfileChanged}:Props){
  const me=profileList.find(p=>p.id===userId)
  const name=(id:string)=>profileList.find(p=>p.id===id)?.nickname ?? 'Oyuncu'
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [phrases,setPhrases]=useState<Phrase[]>([]),[phrase,setPhrase]=useState(''),[editId,setEditId]=useState('')
  const [notes,setNotes]=useState<Note[]>([]),[to,setTo]=useState(''),[note,setNote]=useState('')
  const [birthday,setBirthday]=useState(me?.birthday||'')
  const [bubble,setBubble]=useState(''),[peers,setPeers]=useState<VoiceStatus[]>([]),[voiceOn,setVoiceOn]=useState(false),[mic,setMic]=useState(true)
  const connection=useRef<Awaited<ReturnType<typeof connectVoice>>|null>(null)
  const generation=useRef(0)
  const memberKey=[...members].sort().join(',')
  const refs=useRef({phrases,profileList});refs.current={phrases,profileList}
  async function loadNotes(){
    const {data,error}=await client.from('pis_birthdays').select('id,body,sender,recipient,opens_on').order('opens_on',{ascending:false}).limit(75)
    if(!error)setNotes(data||[])
  }
  async function loadPhrases(){
    const {data,error}=await client.from('pis_phrases').select('id,body').order('body')
    if(!error)setPhrases(data||[])
  }
  useEffect(()=>{void loadNotes();void loadPhrases()},[client,userId])
  useEffect(()=>{setBirthday(me?.birthday||'')},[me?.birthday])
  useEffect(()=>{
    if(!roomId)return
    let timeout:ReturnType<typeof setTimeout>
    const feed=client.channel('club-bubbles-'+roomId).on('postgres_changes',{event:'INSERT',schema:'public',table:'pis_bubbles',filter:'room_id=eq.'+roomId},ev=>{
      const text=refs.current.phrases.find(p=>p.id===ev.new.phrase_id)
      if(!text)return
      const nick=refs.current.profileList.find(p=>p.id===ev.new.sender)?.nickname||'Oyuncu'
      setBubble(nick+' · '+text.body);clearTimeout(timeout);timeout=setTimeout(()=>setBubble(''),3600)
    }).subscribe()
    return()=>{clearTimeout(timeout);setBubble('');void client.removeChannel(feed)}
  },[roomId,client])
  function stop(){
    generation.current++;connection.current?.close();connection.current=null;setVoiceOn(false);setMic(true);setPeers([])
  }
  useEffect(()=>{
    const interrupt=()=>{if(document.hidden){const wasConnected=!!connection.current;stop();if(wasConnected)setMessage('Arka plana geçildi. Masaya döndüğünde sesi yeniden açabilirsin.')}}
    document.addEventListener('visibilitychange',interrupt)
    window.addEventListener('pagehide',stop)
    return()=>{stop();window.removeEventListener('pagehide',stop);document.removeEventListener('visibilitychange',interrupt)}
  },[roomId,memberKey,userId,client])
  async function run(fn:()=>Promise<unknown>,success=''){
    if(busy)return
    setBusy(true);setMessage('')
    try{await fn();if(success)setMessage(success)}catch(e){setMessage(e instanceof Error?e.message:'İşlem tamamlanamadı. Bağlantını kontrol et.')}finally{setBusy(false)}
  }
  async function profile(patch:Record<string,unknown>){
    const {data}=await client.auth.getSession()
    const res=await fetch('/api/game',{method:'POST',headers:{Authorization:'Bearer '+data.session?.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({action:'profile',operationId:crypto.randomUUID(),...patch})})
    if(!res.ok)throw Error('Profil kaydedilemedi.')
    await onProfileChanged?.()
  }
  return <section className="club-extras" aria-label="Kulüp araçları">
    {!roomId && <p className="caption">Sesli sohbete başlamak için bir masa aç veya arkadaşının masasına katıl.</p>}
    {bubble&&createPortal(<div role="status" className="club-bubble">{bubble}</div>,document.body)}
    {roomId && <details open><summary>Masa sesi ve mesajlar</summary>
      <button disabled={busy || (!voiceOn && members.length<2)} onClick={()=>void run(async()=>{
        if(connection.current){stop();return}
        const revision=++generation.current
        const conn=await connectVoice(client,roomId,userId,members,setPeers,setMessage,()=>{
          if(revision!==generation.current)return
          connection.current=null
          setVoiceOn(false)
          setMic(true)
        })
        if(revision!==generation.current||document.hidden){conn.close();return}
        connection.current=conn;setVoiceOn(true);setMic(true)
      })}>{voiceOn?'Sesli sohbetten ayrıl':'Sesli sohbete bağlan'}</button>
      {voiceOn&&<button onClick={()=>{connection.current?.setMic(!mic);setMic(!mic)}}>{mic?'Mikrofonu kapat':'Mikrofonu aç'}</button>}
      {peers.map(p=><button key={p.id} className={p.speaking?'speaking':''} onClick={()=>connection.current?.mute(p.id)}>{name(p.id)} · {p.muted?'Sesi aç':p.connected?'Sessize al':'Bağlanıyor'}</button>)}
      <label>Hazır mesaj<select value={phrase} onChange={e=>setPhrase(e.target.value)}><option value="">Mesaj seç</option>{phrases.map(p=><option key={p.id} value={p.id}>{p.body}</option>)}</select></label>
      <button disabled={!phrase||busy} onClick={()=>void run(async()=>{const {error}=await client.from('pis_bubbles').insert({room_id:roomId,phrase_id:phrase});if(error)throw Error('Mesaj gönderilemedi. Biraz bekleyip tekrar dene.')})}>Masaya gönder</button>
    </details>}
    <details><summary>Profil ve doğum günü</summary>
      <label>Profil fotoğrafı<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void run(async()=>{
        const path=userId+'/photo.webp';const blob=await avatarBlob(f)
        const {error}=await client.storage.from('pis-avatars').upload(path,blob,{contentType:'image/webp',cacheControl:'0',upsert:true})
        if(error)throw Error('Fotoğraf yüklenemedi.');await profile({avatarPath:path})
      },'Fotoğraf kaydedildi.')}}/></label>
      <label>Doğum günün<input type="date" value={birthday} onChange={e=>setBirthday(e.target.value)}/></label>
      <button disabled={busy} onClick={()=>void run(()=>profile({birthday:birthday||null}),'Doğum günü kaydedildi.')}>Tarihi kaydet</button>
      <label>Kutlama kime?<select value={to} onChange={e=>setTo(e.target.value)}><option value="">Oyuncu seç</option>{profileList.filter(p=>p.id!==userId && p.birthday).map(p=><option key={p.id} value={p.id}>{p.nickname}</option>)}</select></label>
      <label>Kutlama mesajın<textarea value={note} maxLength={350} onChange={e=>setNote(e.target.value)} /></label>
      <button disabled={!to||!note.trim()||busy} onClick={()=>void run(async()=>{
        const {error}=await client.from('pis_birthdays').insert({sender:userId,recipient:to,body:note.trim()})
        if(error)throw Error('Kutlama kaydedilemedi. Her arkadaşına doğum günü başına bir mesaj yazabilirsin.')
        setNote('');await loadNotes()
      },'Kutlama kaydedildi. Alıcı doğum gününde okuyabilir.')}>Kutlamayı sakla</button>
      <ul>{notes.map(n=><li key={n.id}><strong>{name(n.sender)} → {name(n.recipient)}</strong><small>{n.opens_on}</small>{n.body}</li>)}</ul>
    </details>
    <details><summary>Oyun daveti bildirimleri</summary>
      <button disabled={busy} onClick={()=>void run(()=>configurePush(client,true),'Bu cihazda davet bildirimleri açık.')}>Bu cihazda aç</button>
      <button disabled={busy} onClick={()=>void run(()=>configurePush(client,false),'Bu cihazda davet bildirimleri kapalı.')}>Bu cihazda kapat</button>
    </details>
    {me?.isAdmin && <details><summary>Hazır mesajları yönet</summary>
      <select aria-label="Düzenlenecek mesaj" value={editId} onChange={e=>{setEditId(e.target.value);setNote('')}}><option value="">Yeni mesaj</option>{phrases.map(p=><option key={p.id} value={p.id}>{p.body}</option>)}</select>
      <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const body=String(new FormData(form).get('body')||'').trim();if(body)void run(async()=>{
        const table=client.from('pis_phrases');const {error}=await(editId?table.update({body}).eq('id',editId):table.insert({body}))
        if(error)throw Error('Hazır mesaj kaydedilemedi.');await loadPhrases();form.reset()
      },'Mesaj kaydedildi.')}}><input name="body" aria-label="Hazır mesaj metni" key={editId} defaultValue={phrases.find(p=>p.id===editId)?.body || ''} maxLength={96} required/><button disabled={busy}>Kaydet</button></form>
    </details>}
    {message && <p role="status">{message}</p>}
  </section>
}
