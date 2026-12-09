import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { callGame, type Payload, type Snapshot } from './uiTypes'
import { setMatchActive } from './pwa'

const roomActions=new Set(['ready','rules','start','move','pause','resume','leave','rematch','nextHand','invite'])
export function useClub(client:SupabaseClient,session:Session){
  const [data,setData]=useState<Snapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sync,setSync]=useState('Bağlanıyor')
  const live=useRef(true),sequence=useRef(0),working=useRef(false),current=useRef(data),retry=useRef<{key:string;id:string}|null>(null)
  const refreshAfterSend=useRef(false)
  const read=useCallback((p:Payload)=>callGame(client,session,p),[client,session.user.id])
  const apply=useCallback((v:Snapshot)=>{current.current=v;setData(v)},[])
  const refresh=useCallback(async()=>{
    const n=++sequence.current
    try{const d=await read({action:'snapshot'});if(live.current&&n===sequence.current){apply(d);setError('')}}
    catch(e){if(live.current&&n===sequence.current){if((e as {status?:number}).status===403){current.current=null;setData(null)}setError(e instanceof Error?e.message:'Masa alınamadı.')}}
  },[read,apply])
  useEffect(()=>{
    live.current=true;void refresh();let timer:ReturnType<typeof setTimeout>
    const request=()=>{
      clearTimeout(timer)
      timer=setTimeout(()=>{
        if(working.current)refreshAfterSend.current=true
        else void refresh()
      },16)
    }
    const visible=()=>{if(!document.hidden)request()}
    const channel=client.channel('pis-signals-'+session.user.id).on('postgres_changes',{event:'*',schema:'public',table:'pis_signals',filter:'user_id=eq.'+session.user.id},request)
      .subscribe(s=>{if(!live.current)return;if(s==='SUBSCRIBED'){setSync('Bağlı');request()}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(s))setSync('Yeniden bağlanıyor')})
    window.addEventListener('online',request);document.addEventListener('visibilitychange',visible)
    return()=>{live.current=false;++sequence.current;clearTimeout(timer);void client.removeChannel(channel);window.removeEventListener('online',request);document.removeEventListener('visibilitychange',visible)}
  },[refresh,client,session.user.id])
  const send=useCallback(async(p:Payload)=>{
    if(working.current||!navigator.onLine)return false
    const room=current.current?.room
    const body={...p,...(room&&roomActions.has(p.action)?{roomId:room.id,version:room.version}:{})},key=JSON.stringify(body)
    if(retry.current?.key!==key)retry.current={key,id:crypto.randomUUID()}
    const id=retry.current.id;working.current=true;++sequence.current;setBusy(true);setError('')
    try{const d=await read({...body,operationId:id});retry.current=null;if(live.current){++sequence.current;apply(d)}return true}
    catch(e){const msg=e instanceof Error?e.message:'İşlem tamamlanamadı.';if(live.current){await refresh();setError(msg)}return false}
    finally{
      working.current=false
      if(live.current){
        setBusy(false)
        if(refreshAfterSend.current){refreshAfterSend.current=false;void refresh()}
      }
    }
  },[read,refresh,apply])
  const game=data?.room?.game,active=!!game&&data?.room?.status!=='finished'
  useEffect(()=>{setMatchActive(active);return()=>setMatchActive(false)},[active])
  const room=data?.room
  useEffect(()=>{
    if(!room||room.status==='paused'||!game||!navigator.onLine)return
    const settle=game.phase==='scoring'&&game.legal.settle&&room.hostId===session.user.id
    const timeout=game.phase==='playing'&&game.deadline!=null
    if(!settle&&!timeout)return
    const delay=settle?300:Math.max(100,(game.deadline??0)-Date.now()+150+(data?.me.slot??1)*100)
    const timer=setTimeout(()=>{void send({action:'move',move:{type:settle?'settle':'timeout'}})},delay)
    return()=>clearTimeout(timer)
  },[room?.id,room?.version,room?.status,game?.deadline,game?.phase,send,session.user.id])
  return {data,read,send,refresh,error,setError,busy,sync}
}
