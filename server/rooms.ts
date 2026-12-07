import { randomInt, randomUUID } from 'node:crypto'
import { applyMove, createGame, defaultRules, validateRules, viewGame, type Game, type Rules } from '../game/engine.js'
import { GameFault, memberView, type MemberRow } from './auth.js'
import { summarize } from './statistics.js'

export type Input = Record<string, unknown> & {action: string}
type Seat = {id:string; ready:boolean}
type RoomState = {
  hostId:string; players:Seat[]; rules:Rules; status:'lobby'|'playing'|'paused'|'handOver'|'finished'
  game:Game|null; matchId:string|null; startedAt:string|null; remainingMs:number|null; log:string[]
}
export type RoomRow = {id:string;code:string;version:number;state:RoomState}
type NoticeRow = {id:string;kind:string;from_id:string;code:string;created_at:string}
type RuleSet = {id:string; name:string; rules:Rules; is_default:boolean}
export type Context = {members:MemberRow[];room:RoomRow|null;joinRoom:RoomRow|null;
  receipt:string|null;notices:NoticeRow[];ruleSets:RuleSet[]}
export type Write = {roomId:string|null;expected:number|null;code:string|null;state:RoomState|null;extra:Record<string,unknown>}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const isUuid = (v:unknown): v is string => typeof v==='string' && uuidPattern.test(v)
export function guard(test:unknown, message:string, status=400):asserts test {
  if (!test) throw new GameFault(status,message)
}
export function validDate(v:unknown):v is string {
  if (typeof v!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d=new Date(v+'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v
}
function rulesFor(input:unknown) {
  try {return validateRules(input)} catch(e) {throw new GameFault(422,e instanceof Error?e.message:'Geçersiz kurallar.')}
}
function lobby(id:string,rules:Rules):RoomState {
  return {hostId:id,players:[{id,ready:false}],rules,status:'lobby',game:null,matchId:null,startedAt:null,remainingMs:null,log:[]}
}
function statusOf(g:Game) {
  return g.phase==='matchEnd'?'finished':g.phase==='roundEnd'?'handOver':'playing'
}
function name(value:unknown,max:number) {
  guard(typeof value==='string' && value.trim().length && value.trim().length<=max,'Ad uzunluğu geçersiz.')
  return value.trim()
}
function authMember(ctx:Context,id:string) {
  const user=ctx.members.find(m=>m.user_id===id && m.enabled)
  guard(user,'Üyelik erişimi kapalı.',403)
  return user
}
export function render(ctx:Context,userId:string) {
  const row=ctx.room
  const state=row?.state
  const room=row && state && state.players.some(p=>p.id===userId) ? {
    id:row.id, code:row.code, version:row.version, hostId:state.hostId, players:state.players,
    status:state.status, rules:state.rules, game:state.game ? viewGame(state.game,userId):null,
    handNumber:state.game?.round??0,scores:state.game?.totals??{},log:state.log
  }:null
  return {me:memberView(authMember(ctx,userId)),members:ctx.members.map(memberView),room,
    notices:ctx.notices.map(n=>({id:n.id,kind:n.kind,fromId:n.from_id,code:n.code,createdAt:n.created_at})),
    ruleSets:ctx.ruleSets.map(s=>({id:s.id,name:s.name,rules:s.rules,isDefault:s.is_default})),
    archive:[],stats:[]}
}
export function plan(ctx:Context,userId:string,input:Input):Write {
  const actor=authMember(ctx,userId), action=input.action
  const out:Write={roomId:null,expected:null,code:null,state:null,extra:{}}
  if(action==='profile'){
    if('birthday' in input){
      guard(input.birthday===null || validDate(input.birthday),'Doğum tarihi geçersiz.')
      out.extra.birthday=input.birthday
    }
    if('avatarPath' in input){
      guard(input.avatarPath===null || input.avatarPath===userId+'/photo.webp','Fotoğraf yolu geçersiz.')
      out.extra.avatarPath=input.avatarPath
    }
    guard(Object.keys(out.extra).length,'Profil değişikliği eksik.')
    return out
  }
  if(action==='admin'){
    guard(actor.slot===1,'Yönetici yetkisi gerekli.',403)
    const target=ctx.members.find(m=>m.user_id===input.targetId)
    guard(target,'Üye bulunamadı.',404)
    guard(input.patch && typeof input.patch==='object' && !Array.isArray(input.patch),'Değişiklik eksik.')
    const patch=input.patch as Record<string,unknown>
    for (const [k,v] of Object.entries(patch)){
      if(k==='enabled') {guard(typeof v==='boolean' && (v || target.slot!==1),'Erişim değişikliği geçersiz.');out.extra[k]=v}
      else if(k==='name' || k==='nickname') out.extra[k]=name(v,40)
      else throw new GameFault(400,'Geçersiz profil alanı.')
    }
    guard(Object.keys(out.extra).length,'Değişiklik eksik.')
    out.extra.targetId=target.user_id
    return out
  }
  if(action==='saveRules' || action==='defaultRules'){
    guard(action!=='defaultRules' || actor.slot===1,'Yönetici yetkisi gerekli.',403)
    const rules=rulesFor(input.rules)
    out.extra={rules,name:name(input.name??rules.name,64)}
    return out
  }
  if(action==='create'){
    guard(!ctx.room,'Önce mevcut masadan ayrılmalısın.',409)
    const rules=rulesFor(input.rules??ctx.ruleSets.find(s=>s.is_default)?.rules??defaultRules)
    return {...out,roomId:randomUUID(),code:String(randomInt(100000,1000000)),state:lobby(userId,rules)}
  }
  const row=action==='join'?ctx.joinRoom:ctx.room
  guard(row,'Masa bulunamadı.',404)
  if (action==='join') guard(!ctx.room,'Zaten bir masadasın.',409)
  else {
    guard(row.id===input.roomId && row.state.players.some(p=>p.id===userId),'Bu masaya erişim iznin yok.',403)
    guard(input.version===row.version,'Masa güncellendi. Son durumu kontrol et.',409)
  }
  const state=structuredClone(row.state)
  Object.assign(out,{roomId:row.id,code:row.code,expected:row.version,state})
  if(['rules','start','pause','resume','rematch','nextHand'].includes(action)) guard(state.hostId===userId,'Masa sahibinin yetkisi gerekli.',403)
  const pregame=()=>guard(state.status==='lobby','Bu işlem bekleme odasında yapılabilir.',409)
  switch(action){
    case 'join':
      pregame();guard(state.players.length<5,'Masa dolu.',409)
      state.players.push({id:userId,ready:false});break
    case 'ready':
      pregame();guard(typeof input.ready==='boolean','Hazır bilgisi eksik.')
      state.players.find(p=>p.id===userId)!.ready=input.ready;break
    case 'rules':
      pregame();state.rules=rulesFor(input.rules)
      state.players.forEach(p=>{p.ready=false});break
    case 'start':
      pregame()
      guard(state.players.length>=2 && state.players.every(p=>p.ready || p.id===state.hostId),'En az iki oyuncu ve konukların hazır olması gerekli.',409)
      state.game=createGame(state.players.map(p=>p.id),state.rules)
      state.status='playing';state.startedAt=new Date().toISOString();state.matchId=randomUUID();state.log=[];break
    case 'move': case 'nextHand': {
      guard(state.game && state.status!=='paused','Maç aktif değil.',409)
      const move=action==='nextHand'?{type:'nextRound'}:input.move
      guard(move && typeof move==='object' && 'type' in move,'Hamle geçersiz.')
      guard(move.type!=='nextRound' || state.hostId===userId,'Sonraki eli masa sahibi başlatır.',403)
      const previous=state.game.phase
      try {state.game=applyMove(state.game,userId,move)} catch(e){throw new GameFault(422,e instanceof Error?e.message:'Geçersiz hamle.')}
      state.status=statusOf(state.game)
      state.log=[...state.log,state.game.lastEvent].slice(-30)
      if(previous!=='matchEnd' && state.game.phase==='matchEnd'){
        const g=state.game
        out.extra.match={id:state.matchId,startedAt:state.startedAt,winners:g.winners,scores:g.totals,handCount:g.round,
          detail:{rules:state.rules,history:g.history},
          facts:Object.fromEntries(g.ids.map(id=>[id,summarize(id,g.ids,g.history,g.winners)]))}
      }
      break
    }
    case 'pause':
      guard(state.status==='playing' && state.game,'Oyun duraklatılamaz.',409)
      state.remainingMs=state.game.deadline===null?null:Math.max(0,state.game.deadline-Date.now())
      state.game.deadline=null;state.status='paused';break
    case 'resume':
      guard(state.status==='paused' && state.game,'Oyun duraklatılmamış.',409)
      state.game.deadline=state.remainingMs===null?null:Date.now()+state.remainingMs
      state.remainingMs=null;state.status='playing';break
    case 'invite':
      pregame();guard(isUuid(input.targetId) && input.targetId!==userId && !state.players.some(p=>p.id===input.targetId),'Davet alıcısı geçersiz.')
      authMember(ctx,input.targetId);out.extra.targetId=input.targetId;break
    case 'rematch':
      guard(state.status==='finished' || state.game?.phase==='blocked','Rövanş için maç bitmeli.',409)
      out.state={...lobby(userId,state.rules),players:state.players.map(p=>({...p,ready:false}))};break
    case 'leave': {
      const remaining=state.players.filter(p=>p.id!==userId)
      if(!remaining.length) out.state=null
      else {
        const host=state.hostId===userId?remaining[0].id:state.hostId
        out.state={...lobby(host,state.rules),players:remaining.map(p=>({...p,ready:false}))}
      }
      break
    }
    default: throw new GameFault(400,'Bilinmeyen işlem.')
  }
  return out
}
