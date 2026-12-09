/** Authoritative state. Only viewGame() may be sent to a client. */
export const suits = ['spades','hearts','diamonds','clubs'] as const
export const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K','JOKER'] as const
export type Suit = typeof suits[number]
export type Rank = typeof ranks[number]
export type Card = {id:string; suit:Suit|null; rank:Rank; deckId:string}
type Phase = 'playing'|'scoring'|'roundEnd'|'matchEnd'|'blocked'
type CardRule = {
  draw:number; skip:number; reverse:boolean; chooseSuit:boolean; extra:boolean; extraSameSuit:boolean
  series:boolean; stack:boolean; drawEndsTurn:boolean; points:number; multiplier:number
  seriesMultiplier:number; endDraw:number; chain:boolean
}
export type Rules = {
  name:string; chain:boolean; rounds:number; pointLimit:number; turnSeconds:number
  lastWarning:boolean; lastPenalty:number; finishEffect:boolean
  jackMode:'wild'|'match'; jokerMode:'wild'|'match'; cards:Record<Rank,CardRule>
}
const cards = Object.fromEntries(ranks.map(rank => {
  const draw = rank === '7' ? 3 : rank === 'A' ? 1 : rank === 'JOKER' ? 10 : 0
  const points = rank === 'A' ? 11 : rank === 'JOKER' ? 500 : Number(rank) || 10
  return [rank, {draw, skip:0, reverse:rank === '10', chooseSuit:rank === 'J',
    extra:rank === 'A', extraSameSuit:true, series:rank === '7', stack:true,
    drawEndsTurn:true, points, multiplier:rank === 'JOKER' ? 10 : 1,
    seriesMultiplier:rank === '7' ? 3 : 0, endDraw:draw, chain:true}]
})) as Record<Rank, CardRule>
export const defaultRules:Rules = {
  name:'Orijinal Dostluk Bozan Kuralları', chain:true, rounds:1, pointLimit:0, turnSeconds:0,
  lastWarning:true, lastPenalty:0, finishEffect:false, jackMode:'wild', jokerMode:'wild', cards
}

function fail(message:string):never { throw new Error(message) }
function object(value:unknown):Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Nesne bekleniyor.')
  return value as Record<string,unknown>
}
function integer(value:unknown, lo:number, hi:number):number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < lo || value > hi)
    fail('Sayısal kural izin verilen aralığın dışında.')
  return value
}
function bool(value:unknown):boolean {
  return typeof value === 'boolean' ? value : fail('Kural açık veya kapalı olmalı.')
}
export function validateRules(input:unknown = {}):Rules {
  const rules = structuredClone(defaultRules)
  for (const [key,value] of Object.entries(object(input))) {
    switch (key) {
      case 'name':
        if (typeof value !== 'string' || !value.trim() || value.length > 80) fail('Kural profili adı geçersiz.')
        rules.name = value.trim(); break
      case 'chain': case 'lastWarning': case 'finishEffect': rules[key] = bool(value); break
      case 'rounds': rules.rounds = integer(value,0,100); break
      case 'pointLimit': rules.pointLimit = integer(value,0,10000000); break
      case 'turnSeconds': rules.turnSeconds = integer(value,0,600); break
      case 'lastPenalty': rules.lastPenalty = integer(value,0,30); break
      case 'jackMode': case 'jokerMode':
        if (value !== 'wild' && value !== 'match') fail('Eşleştirme kuralı geçersiz.')
        rules[key] = value; break
      case 'cards':
        for (const [rank,settings] of Object.entries(object(value))) {
          if (!ranks.includes(rank as Rank)) fail('Kart değeri tanınmadı.')
          const rule = rules.cards[rank as Rank]
          for (const [field,v] of Object.entries(object(settings))) {
            switch (field) {
              case 'draw': case 'skip': case 'endDraw': rule[field] = integer(v,0,30); break
              case 'points': rule.points = integer(v,0,10000); break
              case 'multiplier': rule.multiplier = integer(v,1,100); break
              case 'seriesMultiplier': rule.seriesMultiplier = integer(v,0,100); break
              case 'reverse': case 'chooseSuit': case 'extra': case 'extraSameSuit':
              case 'series': case 'stack': case 'drawEndsTurn': case 'chain': rule[field] = bool(v); break
              default: fail('Kart kuralı tanınmadı.')
            }
          }
        }
        break
      default: fail('Kural tanınmadı veya sabittir.')
    }
  }
  if (!rules.rounds && !rules.pointLimit) fail('El veya puan sınırı seçilmeli.')
  const newDebt = ranks.reduce((sum,rank) => sum + (rules.cards[rank].chain ? rules.cards[rank].endDraw : 0) * (rank === 'JOKER' ? 2 : 8), 0)
  if (rules.chain && newDebt >= 106) fail('Tam destede zincir borcu azalmalı.')
  return rules
}

function shuffle<T>(list:T[]):T[] {
  const bits = new Uint32Array(1)
  for (let i=list.length-1;i>0;i--) {
    const n=i+1, limit = 0x100000000 - 0x100000000 % n
    do { crypto.getRandomValues(bits) } while (bits[0] >= limit)
    const j=bits[0]%n
    const saved=list[i];list[i]=list[j];list[j]=saved
  }
  return list
}
function freshDeck():Card[] {
  const pack:Card[] = []
  for(let copy=0;copy<2;copy++) {
    const deckId = crypto.randomUUID()
    for (const suit of suits) for (const rank of ranks) if (rank !== 'JOKER')
      pack.push({id:crypto.randomUUID(), deckId, rank, suit})
    pack.push({id:crypto.randomUUID(), deckId, rank:'JOKER', suit:null})
  }
  return shuffle(pack)
}
export type Penalty = {from:string; to:string; rank:Rank|null; requested:number; drawn:number; misses:number}
type Breakdown = {id:string;initialPoints:number;drawCount:number;drawPoints:number;points:number;jokerDrawCount:number}
export type RoundResult = {
  round:number;winner:string;finish:Card;streak:number;multiplier:number;players:Breakdown[];refills:number
  refillEvents:{kind:'discard'|'fresh';count:number;player:string}[]
  chainEvents:{player:string;cardId:string;rank:Rank;amount:number;initial:boolean}[]
  penalties:Penalty[];plays:Record<string,Partial<Record<Rank,number>>>;longestStreak:number
  longestSevenByPlayer:Record<string,number>
}
type Settlement = {
  order:string[];cursor:number;pending:Record<string,number>;processed:Record<string,true>
  details:RoundResult
}
export type Game = {
  ids:string[];rules:Rules;hands:Record<string,Card[]>;stock:Card[];discard:Card[]
  turn:string;direction:1|-1;activeSuit:Suit;phase:Phase;version:number;round:number
  pending:{rank:Rank;count:number;amount:number;source:string;contributions?:{from:string;amount:number}[]}|null
  extra:{sameSuit:Suit|null}|null;skips:Record<string,number>;forced:Record<string,number>
  afterVisit:Record<string,number>
  announced:Record<string,boolean>;passed:string[];lastEvent:string;deadline:number|null
  totals:Record<string,number>;result:RoundResult|null;history:RoundResult[];scoring:Settlement|null
  winner:string|null;winners:string[];penalties:Penalty[];longestStreak:number
  plays:Record<string,Partial<Record<Rank,number>>>;longestSevenByPlayer:Record<string,number>
}
function byId<T>(ids:string[], fn:(id:string)=>T):Record<string,T> {
  return Object.fromEntries(ids.map(id=>[id,fn(id)]))
}
function timer(g:Game) {
  g.deadline = g.rules.turnSeconds && g.phase === 'playing' ? Date.now()+1000*g.rules.turnSeconds : null
}
export function createGame(ids:string[],rules?:unknown):Game {
  return dealRound(ids,rules,1)
}
function dealRound(ids:string[],rules:unknown,round:number):Game {
  if (!Array.isArray(ids) || ids.length<2 || ids.length>5 || new Set(ids).size!==ids.length ||
    ids.some(id=>typeof id!=='string' || !id.trim() || id.length>128 || id in Object.prototype))
    fail('İki ila beş farklı üye gerekli.')
  const stock=freshDeck(), hands=byId<Card[]>(ids,()=>[])
  for(let i=0;i<7;i++) for(const id of ids) hands[id].push(stock.pop()!)
  const index=stock.findIndex(c=>['2','3','4','5','6','8','9','Q','K'].includes(c.rank))
  const [opening]=stock.splice(index,1)
  const g:Game={ids:[...ids],rules:validateRules(rules),hands,stock,discard:[opening],turn:ids[(round-1)%ids.length],
    direction:1,activeSuit:opening.suit!,phase:'playing',version:1,round,pending:null,extra:null,
    skips:byId(ids,()=>0),forced:byId(ids,()=>0),afterVisit:byId(ids,()=>0),announced:byId(ids,()=>false),passed:[],
    lastEvent:'Kartlar dağıtıldı.',deadline:null,totals:byId(ids,()=>0),result:null,history:[],scoring:null,
    winner:null,winners:[],penalties:[],longestStreak:0,plays:byId(ids,()=>({})),longestSevenByPlayer:byId(ids,()=>0)}
  resolveOrdinaryDraws(g)
  timer(g)
  return g
}
function neighbour(g:Game,id:string):string {
  return g.ids[(g.ids.indexOf(id)+g.direction+g.ids.length)%g.ids.length]
}
function top(g:Game):Card { return g.discard[g.discard.length-1] }
function playable(g:Game,c:Card):boolean {
  if (g.extra?.sameSuit && c.suit!==g.extra.sameSuit) return false
  if (g.pending) return c.rank===g.pending.rank
  if (g.extra?.sameSuit) return true
  if(c.rank==='J' && g.rules.jackMode==='wild') return true
  if(c.rank==='JOKER') return g.rules.jokerMode==='wild' || ['7','10','A','J','JOKER'].includes(top(g).rank)
  if(top(g).rank==='JOKER' && g.rules.jokerMode==='wild' && !g.rules.cards.JOKER.chooseSuit) return true
  return c.suit===g.activeSuit || c.rank===top(g).rank
}
function advance(g:Game) {
  function release(id:string) {
    g.skips[id]+=g.afterVisit[id]
    g.afterVisit[id]=0
  }
  release(g.turn)
  let next=neighbour(g,g.turn)
  while (g.forced[next]>0 || g.skips[next]>0) {
    if(g.forced[next]>0) g.forced[next]--
    else g.skips[next]--
    release(next)
    next=neighbour(g,next)
  }
  g.turn=next
  g.extra=null
}
function penalize(g:Game,from:string,to:string,amount:number,rank:Rank|null,defer=false) {
  const count=Math.min(amount,g.stock.length), misses=amount-count
  for(let i=0;i<count;i++) g.hands[to].push(g.stock.pop()!)
  if(defer) g.afterVisit[to]+=misses
  else g.skips[to]+=misses
  if(count) g.announced[to]=false
  g.penalties.push({from,to,requested:amount,drawn:count,misses,rank})
  g.passed=[]
}
function value(g:Game,c:Card):number {return g.rules.cards[c.rank].points}
function beginScoring(g:Game,actor:string,c:Card,count:number,normalDraw:number) {
  const rule=g.rules.cards[c.rank], order:string[]=[]
  let next=neighbour(g,actor)
  while(next!==actor){order.push(next);next=neighbour(g,next)}
  const details:RoundResult={round:g.round,winner:actor,finish:{...c},streak:count,
    multiplier:count && rule.seriesMultiplier ? count*rule.seriesMultiplier : rule.multiplier,
    refills:0,refillEvents:[],chainEvents:[],penalties:g.penalties,plays:g.plays,longestStreak:g.longestStreak,
    longestSevenByPlayer:g.longestSevenByPlayer,
    players:g.ids.map(id=>({id,initialPoints:g.hands[id].reduce((n,k)=>n+value(g,k),0),drawCount:0,drawPoints:0,points:0,jokerDrawCount:0}))}
  const scoring:Settlement={order,cursor:0,pending:byId(g.ids,()=>0),processed:{},details}
  for(const id of order) for(const card of g.hands[id]) addDebt(g,scoring,id,card,true)
  if(g.rules.finishEffect) scoring.pending[order[0]]+=normalDraw
  g.phase='scoring';g.scoring=scoring;g.winner=actor;g.pending=null;g.extra=null
  g.lastEvent='El bitti. Ceza kartları hesaplanıyor.'
}
function addDebt(g:Game,s:Settlement,id:string,c:Card,initial:boolean) {
  const rule=g.rules.cards[c.rank]
  if(!rule.endDraw || s.processed[c.id] || (!initial && !(g.rules.chain && rule.chain))) return
  s.processed[c.id]=true
  s.pending[id]+=rule.endDraw
  s.details.chainEvents.push({player:id,cardId:c.id,rank:c.rank,amount:rule.endDraw,initial})
}
function settle(g:Game) {
  const s=g.scoring!
  let budget=64, renewals=0
  while(s.cursor<s.order.length) {
    const id=s.order[s.cursor]
    if(s.pending[id]===0){s.cursor++;continue}
    if(!budget) break
    if(!g.stock.length) {
      const available=g.discard.splice(0,g.discard.length-1)
      g.stock=available.length ? shuffle(available) : freshDeck()
      s.details.refillEvents.push({player:id,kind:available.length?'discard':'fresh',count:g.stock.length})
      s.details.refills++;renewals++
    }
    const card=g.stock.pop()!, row=s.details.players.find(p=>p.id===id)!
    g.hands[id].push(card);s.pending[id]--;budget--
    row.drawCount++;row.drawPoints+=value(g,card)
    if(card.rank==='JOKER') row.jokerDrawCount++
    addDebt(g,s,id,card,false)
  }
  if(s.cursor===s.order.length) {
    for(const row of s.details.players) {
      row.points=(row.initialPoints+row.drawPoints)*s.details.multiplier
      g.totals[row.id]+=row.points
    }
    g.result=s.details;g.history.push(s.details);g.scoring=null
    const complete=(g.rules.rounds>0 && g.round>=g.rules.rounds) ||
      (g.rules.pointLimit>0 && Object.values(g.totals).some(n=>n>=g.rules.pointLimit))
    g.phase=complete?'matchEnd':'roundEnd'
    if(complete) g.winners=g.round===1 ? [s.details.winner] : g.ids.filter(id=>g.totals[id]===Math.min(...Object.values(g.totals)))
  }
  g.lastEvent=renewals ? 'HÖH!! Deste yenilendi.' : g.scoring ? 'Ceza çekimi sürüyor.' : 'Puanlar hesaplandı.'
}

function legal(g:Game, actor:string) {
  const active=g.phase==='playing' && actor===g.turn && !g.skips[actor]
  const play=active ? g.hands[actor].filter(c=>playable(g,c)).map(c=>c.id) : []
  return {play,draw:active && !g.extra && !!g.pending,
    pass:active && (!!g.extra || (!g.pending && !play.length && !g.stock.length)),
    last:active && g.rules.lastWarning && g.hands[actor].length===2 && !g.announced[actor],
    settle:g.phase==='scoring',nextRound:g.phase==='roundEnd'}
}
function play(g:Game,actor:string,id:unknown,choice:unknown) {
  const hand=g.hands[actor], index=hand.findIndex(c=>c.id===id)
  const c=hand[index]
  if(!c || !playable(g,c)) fail('Bu kart oynanamaz.')
  const rule=g.rules.cards[c.rank], finishing=hand.length===1
  if(rule.chooseSuit && !finishing && !suits.includes(choice as Suit)) fail('İskambil türü seçilmeli.')
  if(choice!==undefined && (!suits.includes(choice as Suit) || !rule.chooseSuit)) fail('Geçersiz tür seçimi.')
  hand.splice(index,1);g.discard.push(c);g.passed=[]
  g.plays[actor][c.rank]=(g.plays[actor][c.rank]??0)+1
  g.extra=null;g.activeSuit=(rule.chooseSuit && choice ? choice as Suit : c.suit) ?? g.activeSuit
  const serial=rule.series && rule.draw>0
  const count=serial ? (g.pending?.count??0)+1 : 0
  const amount=rule.draw+(serial && rule.stack ? g.pending?.amount??0 : 0)
  if(c.rank==='7') {
    g.longestStreak=Math.max(g.longestStreak,count)
    g.longestSevenByPlayer[actor]=Math.max(g.longestSevenByPlayer[actor],count)
  }
  if(rule.reverse && (!finishing || g.rules.finishEffect)) g.direction=g.direction===1?-1:1
  if(finishing){beginScoring(g,actor,c,count,amount);return}
  g.lastEvent=c.rank==='7' ? 'Pis yedili!' : c.rank==='JOKER' ? 'Joker!' : rule.reverse ? 'Yön değişti.' : rule.chooseSuit ? 'Tür değişti.' : 'Kart oynandı.'
  const target=neighbour(g,actor)
  if(serial) {
    const previous=g.pending
    const contributions=previous && rule.stack
      ? [...(previous.contributions??[{from:previous.source,amount:previous.amount}])]
      : []
    contributions.push({from:actor,amount:rule.draw})
    g.pending={rank:c.rank,count,amount,source:actor,contributions}
  }
  else if(amount) {
    penalize(g,actor,target,amount,c.rank,!rule.drawEndsTurn)
    if(rule.drawEndsTurn) g.forced[target]++
  }
  g.forced[target]+=rule.skip
  if(hand.length===1 && g.rules.lastWarning && !g.announced[actor]) {
    g.lastEvent+=' Son kart!'
    if(g.rules.lastPenalty) penalize(g,actor,actor,g.rules.lastPenalty,null)
  }
  g.announced[actor]=false
  if(rule.extra && !g.skips[actor]){
    g.extra={sameSuit:rule.extraSameSuit ? g.activeSuit : null}
    if(hand.some(card=>playable(g,card))) return
  }
  advance(g)
}
function collectSeries(g:Game,actor:string) {
  const {amount,source,rank,contributions}=g.pending!
  for (const part of contributions??[{from:source,amount}])
    penalize(g,part.from,actor,part.amount,rank,!g.rules.cards[rank].drawEndsTurn)
  g.pending=null
  g.lastEvent='Seri cezası karşılandı.'
  if(g.rules.cards[rank].drawEndsTurn || g.skips[actor]) advance(g)
}
function needsOrdinaryDraw(g:Game):boolean {
  return g.phase==='playing' && !g.extra && !g.pending && g.stock.length>0 &&
    !g.hands[g.turn].some(c=>playable(g,c))
}
function resolveOrdinaryDraws(g:Game) {
  const initialStock=g.stock.length
  while(needsOrdinaryDraw(g)) {
    const actor=g.turn, card=g.stock.pop()!
    g.hands[actor].push(card)
    g.announced[actor]=false
    g.passed=[]
    if(playable(g,card)) break
    advance(g)
  }
  const count=initialStock-g.stock.length
  if(count) g.lastEvent+=' '+count+' kart otomatik çekildi.'
}
function pass(g:Game,actor:string,timeout=false) {
  if(!g.extra && !g.stock.length && !g.pending && !g.hands[actor].some(c=>playable(g,c))) {
    if(!g.passed.includes(actor)) g.passed.push(actor)
    if(g.ids.every(id=>g.passed.includes(id))) {
      g.phase='blocked';g.lastEvent='Deste boş. Hiçbir oyuncunun hamlesi kalmadı.';return
    }
  }
  g.lastEvent=timeout?'Hamle süresi doldu.':'Pas geçildi.'
  advance(g)
}
export function applyMove(state:Game,actor:string,input:unknown):Game {
  if(!state.ids.includes(actor)) fail('Bu masada üye değilsin.')
  const move=object(input)
  if(typeof move.type!=='string') fail('Hamle türü gerekli.')
  const g=structuredClone(state)
  if(move.type==='settle') {
    if(g.phase!=='scoring') fail('Hesaplanacak ceza yok.')
    settle(g)
  } else if(move.type==='nextRound') {
    if(g.phase!=='roundEnd') fail('Yeni el başlatılamaz.')
    const next=dealRound(g.ids,g.rules,g.round+1)
    next.totals=g.totals;next.history=g.history;next.version=g.version+1
    return next
  } else {
    if(g.phase!=='playing') fail('El hamle almıyor.')
    // Older saved turns can still be waiting for a manual ordinary draw.
    const legacyDraw=move.type==='draw' && g.turn===actor && needsOrdinaryDraw(g)
    resolveOrdinaryDraws(g)
    if(move.type==='timeout') {
      if(g.deadline===null || Date.now()<g.deadline) fail('Hamle süresi dolmadı.')
      if(g.pending && !g.extra) collectSeries(g,g.turn)
      else pass(g,g.turn,true)
    } else if(legacyDraw) {
      if(g.deadline!==null && Date.now()>=g.deadline) fail('Hamle süresi doldu.')
    } else {
      if(g.turn!==actor || g.skips[actor]) fail('Hamle sırası sende değil.')
      if(g.deadline!==null && Date.now()>=g.deadline) fail('Hamle süresi doldu.')
      const allowed=legal(g,actor)
      switch(move.type) {
        case 'play': play(g,actor,move.cardId,move.suit);break
        case 'draw': if(!allowed.draw) fail('Kart çekilemez.');collectSeries(g,actor);break
        case 'pass': if(!allowed.pass) fail('Pas geçilemez.');pass(g,actor);break
        case 'last':
          if(!allowed.last) fail('Son kart uyarısı verilemez.')
          g.announced[actor]=true;g.lastEvent='Son kart bildirildi.';break
        default:fail('Hamle tanınmadı.')
      }
    }
  }
  resolveOrdinaryDraws(g)
  g.version++
  if(move.type!=='last') timer(g)
  return g
}
export function viewGame(g:Game,actor:string) {
  if(!g.ids.includes(actor)) fail('Bu masada üye değilsin.')
  if(needsOrdinaryDraw(g)) {
    g=structuredClone(g)
    resolveOrdinaryDraws(g)
  }
  const d=g.result
  const settlement=g.scoring
  const activePlayer=settlement?.order[settlement.cursor]
  const row=settlement?.details.players.find(p=>p.id===activePlayer)
  const latestChain=settlement?.details.chainEvents.filter(e=>!e.initial).at(-1)
  return structuredClone({
    phase:g.phase,turn:g.turn,players:g.ids.map(id=>({id,count:g.hands[id].length,skips:g.skips[id]+g.afterVisit[id],score:g.totals[id]})),
    hand:g.hands[actor],top:top(g),activeSuit:g.activeSuit,direction:g.direction,deckCount:g.stock.length,
    sevenStreak:g.pending?.rank==='7' ? g.pending.count : (g.scoring?.details??g.result)?.finish.rank==='7' ? (g.scoring?.details??g.result)!.streak : 0,
    pendingDraw:g.pending?.amount??0,round:g.round,version:g.version,rules:g.rules,lastEvent:g.lastEvent,
    refills:g.scoring?.details.refills??d?.refills??0,winner:g.winner,winners:g.winners,deadline:g.deadline,
    extra:!!g.extra,legal:legal(g,actor),
    progress:settlement && row && activePlayer ? {
      player:activePlayer,pending:settlement.pending[activePlayer],totalDrawn:row.drawCount,
      earnedPoints:row.drawPoints,lastChain:latestChain ? {rank:latestChain.rank,amount:latestChain.amount} : null
    }:null,
    ...(d ? {revealedHands:g.hands} : {}),
    result:d ? {
      ...d,players:d.players.map(player=>{
        const hand=g.hands[player.id],initialLength=hand.length-player.drawCount
        return {...player,initial:hand.slice(0,initialLength),drawn:hand.slice(initialLength)}
      })
    } : null,
  })
}


