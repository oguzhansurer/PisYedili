import type { Session, SupabaseClient } from '@supabase/supabase-js'

export type Suit = 'clubs' | 'diamonds' | 'hearts' | 'spades'
export const suits: Record<Suit, [string, string]> = { spades: ['♠', 'Maça'], hearts: ['♥', 'Kupa'], diamonds: ['♦', 'Karo'], clubs: ['♣', 'Sinek'] }
export interface Card { id: string; suit: Suit | null; rank: string }
export interface CardRule {
  draw: number; skip: number; reverse: boolean; chooseSuit: boolean; extra: boolean; extraSameSuit: boolean;
  series: boolean; stack: boolean; drawEndsTurn: boolean; points: number; multiplier: number; seriesMultiplier: number; endDraw: number; chain: boolean
}
export interface Rules {
  name: string; chain: boolean; rounds: number; pointLimit: number; turnSeconds: number; lastWarning: boolean; lastPenalty: number; finishEffect: boolean;
  jackMode: 'wild' | 'match'; jokerMode: 'wild' | 'match'; cards: Record<string, CardRule>
}
export interface Member { id: string; slot: number; name: string; nickname: string; isAdmin: boolean; birthday: string | null; avatarPath: string | null; enabled?: boolean; suspended?: boolean }
export interface RoundResult {
  chainEvents?:{player:string;rank:string;amount:number;initial:boolean}[];refillEvents?:{kind:string;count:number;player:string}[];penalties?:{from:string;to:string;drawn:number;misses:number}[];
  winner: string; multiplier: number; streak: number; finish: Card; refills: number;
  players: { id: string; initialPoints: number; drawCount: number; drawPoints: number; points: number; initial?:Card[]; drawn?:Card[] }[]
}
export interface Game {
  deadline?:number|null;progress?:{player:string;pending:number;totalDrawn:number;earnedPoints:number;lastChain:{rank:string;amount:number}|null}|null;
  revealedHands?:Record<string,Card[]>;
  phase: 'playing'|'scoring'|'roundEnd'|'matchEnd'|'blocked'; turn: string; players:{id:string;count:number;skips:number;score:number}[];
  hand:Card[]; top:Card; activeSuit:Suit | null; direction: 1|-1; deckCount:number; sevenStreak:number;pendingDraw:number;
  round:number;version:number;rules:Rules;lastEvent:string;refills:number;winner:string|null;winners:string[];
  legal:{play:string[];draw:boolean;pass:boolean;last:boolean;settle:boolean;nextRound:boolean};result:RoundResult|null
}
export interface Room { log?:string[];id:string;code:string;hostId:string;version:number;status:'lobby'|'playing'|'paused'|'handOver'|'finished';players:{id:string;ready:boolean}[];rules:Rules;game:Game|null;handNumber:number;scores:Record<string,number> }
export interface Snapshot { me:Member;members:Member[];room:Room|null;notices:{id:string;kind:string;fromId:string;code:string}[];archive:ArchiveRow[];stats:unknown;ruleSets?:{id:string;name:string;rules:Rules;isDefault:boolean}[] }
export interface ArchiveRow {id:string;[key:string]:unknown}
export type Payload = Record<string, unknown> & {action:string}
export type Command = (payload: Payload) => Promise<boolean>
export async function callGame(client:SupabaseClient, session:Session, payload:Payload, signal?:AbortSignal):Promise<Snapshot> {
  const { data } = await client.auth.getSession()
  if (!data.session || data.session.user.id !== session.user.id) throw new Error('Oturumun sona erdi. Tekrar giriş yap.')
  const res = await fetch('/api/game', {method:'POST', cache:'no-store', credentials:'omit', signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(payload)})
  const value = await res.json().catch(()=>null)
  if (!res.ok || !value || value.error) throw Object.assign(new Error(typeof value?.error==='string' ? value.error : 'Masa sunucusuna ulaşılamadı.'),{status:res.status})
  return value
}
export const memberName = (m?:Member) => m ? m.nickname+' ('+m.name+')' : 'Oyuncu'
export const cardName = (c:Card) => c.rank === 'JOKER' ? 'Joker' : (c.suit ? suits[c.suit][1]+' ' : '')+({A:'As',J:'Vale',Q:'Kız',K:'Papaz'}[c.rank] ?? c.rank)
