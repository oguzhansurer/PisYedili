import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authenticate, GameFault } from './auth.js'
import { guard, isUuid, plan, render, validDate, type Context, type Input } from './rooms.js'
import { combineFacts, type Fact } from './statistics.js'
import { deliverInvite } from './deliverPush.js'

export const MAX_BODY=32768
const reads=new Set(['snapshot','archive','stats','adminRooms','match','rivals'])
function fingerprint(input:Input){
  const sorted=(v:unknown):unknown=>{
    if(Array.isArray(v)) return v.map(sorted)
    if(v && typeof v==='object') return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,val])=>[k,sorted(val)]))
    return v
  }
  return createHash('sha256').update(JSON.stringify(sorted(input))).digest('hex')
}
function databaseFault(error:{message:string;code?:string}):never{
  const mapping:Record<string,[number,string]>={
    PIS_VERSION:[409,'Masa güncellendi. Son durumu kontrol et.'], PIS_OPERATION:[409,'İşlem anahtarı başka bir istek için kullanıldı.'],
    PIS_SEATED:[409,'Üye halen bir masada.'],PIS_FORBIDDEN:[403,'Bu işlem için yetkin yok.'],
    PIS_MEMBER:[403,'Üye erişimi kapalı.'],PIS_INVITE_RATE:[429,'Davet zaten gönderildi.'],
    PIS_RATE:[429,'Çok fazla işlem gönderildi. Biraz bekle.'],PIS_RULE_LIMIT:[409,'En fazla 20 kural profili kaydedilebilir.']
  }
  const e=mapping[error.message]
  if(e) throw new GameFault(e[0],e[1])
  throw new GameFault(503,'Veritabanı işlemi tamamlanamadı.')
}
async function context(db:SupabaseClient,actor:string,op:string|null,code:string|null):Promise<Context>{
  const {data,error}=await db.rpc('pis_context',{p_actor:actor,p_op:op,p_join_code:code})
  if(error) databaseFault(error)
  guard(data,'Üyelik erişimi kapalı.',403)
  return data as Context
}
const matchColumns='id,room_id,code,started_at,ended_at,player_ids,winners,scores,hand_count'
interface MatchRow {
  id:string;room_id:string;code:string;started_at:string;ended_at:string;player_ids:string[]
  winners:string[];scores:Record<string,number>;hand_count:number;detail?:Record<string,unknown>
}
function matchView(m:MatchRow){
  return {id:m.id,roomId:m.room_id,code:m.code,startedAt:m.started_at,endedAt:m.ended_at,playerIds:m.player_ids,
    winners:m.winners,scores:m.scores,handCount:m.hand_count,...m.detail}
}
async function readExtras(db:SupabaseClient,actor:string,ctx:Context,input:Input):Promise<Record<string,unknown>>{
  if(input.action==='stats'){
    const period=input.period??'all'
    guard(['all','week','month'].includes(String(period)) && (!input.date || validDate(input.date)),'Sıralama dönemi geçersiz.')
    const {data,error}=await db.rpc('pis_rankings',{p_actor:actor,p_period:period,p_day:input.date??null})
    if(error) databaseFault(error)
    return {stats:data??[]}
  }
  if(input.action==='match'){
    guard(isUuid(input.matchId),'Maç kimliği geçersiz.')
    const {data,error}=await db.from('pis_matches').select(matchColumns+',detail').eq('id',input.matchId).maybeSingle()
    if(error) databaseFault(error)
    guard(data,'Maç bulunamadı.',404)
    return {match:matchView(data as unknown as MatchRow)}
  }
  if(input.action==='archive'){
    let query=db.from('pis_matches').select(matchColumns).order('ended_at',{ascending:false}).order('id').limit(50)
    if(input.before){
      guard(typeof input.before==='string' && Number.isFinite(Date.parse(input.before)),'Arşiv imleci geçersiz.')
      query=query.lt('ended_at',input.before)
    }
    if(input.date){
      guard(validDate(input.date),'Tarih geçersiz.')
      // PostgreSQL resolves local midnight with the historical IANA offset, including DST.
      const next=new Date(Date.parse(input.date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
      query=query.gte('ended_at',input.date+' 00:00 Europe/Nicosia').lt('ended_at',next+' 00:00 Europe/Nicosia')
    }
    if(input.playerId){guard(isUuid(input.playerId),'Üye kimliği geçersiz.');query=query.contains('player_ids',[input.playerId])}
    const {data,error}=await query
    if(error) databaseFault(error)
    return {archive:(data as unknown as MatchRow[]).map(matchView)}
  }
  if(input.action==='rivals'){
    const facts:Fact[]=[]
    for(let offset=0;;offset+=200){
      const {data,error}=await db.from('pis_matches').select('facts').contains('player_ids',[actor])
        .order('ended_at').order('id').range(offset,offset+199)
      if(error) databaseFault(error)
      for(const row of data??[]) if(row.facts[actor]) facts.push(row.facts[actor])
      if(!data || data.length<200) break
    }
    return {rivals:combineFacts(facts,ctx.members.map(m=>m.user_id).filter(id=>id!==actor))}
  }
  if(input.action==='adminRooms'){
    guard(ctx.members.some(m=>m.user_id===actor && m.slot===1),'Yönetici yetkisi gerekli.',403)
    const {data,error}=await db.from('pis_rooms').select('id,code,status:state->>status,players:state->players')
    if(error) databaseFault(error)
    return {adminRooms:(data??[]).map(r=>({id:r.id,code:r.code,status:r.status,playerCount:Array.isArray(r.players)?r.players.length:0}))}
  }
  return {}
}
export async function execute(db:SupabaseClient,actor:string,input:Input){
  const read=reads.has(input.action)
  guard(read || isUuid(input.operationId),'Geçerli bir işlem anahtarı gerekli.')
  const op=read?null:input.operationId as string
  let code:string|null=null
  if(input.action==='join'){guard(typeof input.code==='string' && /^\d{6}$/.test(input.code),'Altı haneli masa kodunu gir.');code=input.code}
  const hash=read?'':fingerprint(input)
  for(let n=0;n<6;n++){
    const ctx=await context(db,actor,op,code)
    if(read) return {...render(ctx,actor),...await readExtras(db,actor,ctx,input)}
    if(ctx.receipt){
      guard(ctx.receipt===hash,'İşlem anahtarı başka bir istek için kullanıldı.',409)
      return render(ctx,actor)
    }
    const w=plan(ctx,actor,input)
    const {data:committed,error}=await db.rpc('pis_commit',{p_actor:actor,p_op:op,p_fingerprint:hash,p_action:input.action,
      p_room:w.roomId,p_version:w.expected,p_code:w.code,p_state:w.state,p_extra:w.extra})
    if(error){
      if(input.action==='create' && error.code==='23505' && error.message.includes('pis_rooms_code_key')) continue
      if(input.action==='join' && error.message==='PIS_VERSION') continue
      databaseFault(error)
    }
    // A successful move stores this exact state at version + 1. Duplicate commits read back the current room.
    if(input.action==='move' && committed===true && w.state && ctx.room){
      return render({...ctx,room:{...ctx.room,state:w.state,version:ctx.room.version+1}},actor)
    }
    if(input.action==='invite') {
      try { await deliverInvite(db,actor,w.extra.targetId as string,w.code!) } catch { /* The in-app invitation is already durable. */ }
    }
    return render(await context(db,actor,null,null),actor)
  }
  throw new GameFault(409,'Masa değişti. Tekrar dene.')
}
export function jsonReply(status:number,value:unknown) {
  return Response.json(value,{status,headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff',Vary:'Authorization'}})
}
export async function handleGameRequest(req:Request):Promise<Response>{
  try {
    guard(req.method==='POST','POST gerekli.',405)
    const auth=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)
    guard(auth,'Giriş yapmalısın.',401)
    guard(req.headers.get('content-type')?.split(';')[0].trim()==='application/json','JSON gövdesi gerekli.',415)
    guard(Number(req.headers.get('content-length')??0)<=MAX_BODY,'İstek çok büyük.',413)
    const raw=await req.text()
    guard(Buffer.byteLength(raw)<=MAX_BODY,'İstek çok büyük.',413)
    let body:unknown
    try {body=JSON.parse(raw)} catch {throw new GameFault(400,'JSON okunamadı.')}
    guard(body && typeof body==='object' && !Array.isArray(body) && 'action' in body && typeof body.action==='string','İşlem gerekli.')
    const {db,userId}=await authenticate(auth[1])
    return jsonReply(200,await execute(db,userId,body as Input))
  } catch(e) {
    if(e instanceof GameFault) return jsonReply(e.status,{error:e.message})
    return jsonReply(500,{error:'Oyun isteği tamamlanamadı.'})
  }
}
