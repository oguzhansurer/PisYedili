import type { RoundResult } from '../game/engine.js'

function counters() {
  return {sevens:0,jokers:0,longestSeven:0,highestMultiplier:0,highestPenalty:0,lowestPenalty:null as number|null,
    longestWinStreak:0,longestLossStreak:0,longestChain:0,passesTaken:0,passesGiven:0,refills:0,mostJokersDrawn:0}
}
function opponent(id:string) {
  return {id,drawnByMe:0,drawnFromThem:0,winsAgainst:0,lossesAgainst:0,passesGiven:0,passesTaken:0}
}
export type Fact = ReturnType<typeof summarize>
export function summarize(id:string,ids:string[],history:RoundResult[],winners:string[]) {
  const records=counters()
  const opponents=Object.fromEntries(ids.filter(x=>x!==id).map(x=>[x,opponent(x)]))
  for(const other of Object.values(opponents)){
    if(winners.includes(id) && !winners.includes(other.id)) other.winsAgainst++
    if(!winners.includes(id) && winners.includes(other.id)) other.lossesAgainst++
  }
  for(const r of history){
    records.sevens+=r.plays[id]?.['7']??0
    records.jokers+=r.plays[id]?.JOKER??0
    if(r.winner===id) records.highestMultiplier=Math.max(records.highestMultiplier,r.multiplier)
    records.longestSeven=Math.max(records.longestSeven,r.longestSevenByPlayer?.[id]??0)
    const row=r.players.find(p=>p.id===id)
    if(row){
      records.highestPenalty=Math.max(records.highestPenalty,row.points)
      if(r.winner!==id) records.lowestPenalty=Math.min(records.lowestPenalty??row.points,row.points)
    }
    records.refills+=r.refillEvents.filter(e=>e.player===id).length
    const chain=r.chainEvents.filter(e=>e.player===id && !e.initial)
    records.longestChain=Math.max(records.longestChain,chain.length)
    records.mostJokersDrawn=Math.max(records.mostJokersDrawn,row?.jokerDrawCount??0)
    for(const p of r.penalties){
      if(p.from===id && opponents[p.to]){
        opponents[p.to].drawnByMe+=p.drawn;opponents[p.to].passesGiven+=p.misses;records.passesGiven+=p.misses
      }
      if(p.to===id && opponents[p.from]){
        opponents[p.from].drawnFromThem+=p.drawn;opponents[p.from].passesTaken+=p.misses;records.passesTaken+=p.misses
      }
    }
  }
  return {won:winners.includes(id),records,opponents:Object.values(opponents)}
}
export function combineFacts(facts:Fact[],ids:string[]) {
  const opponents=Object.fromEntries(ids.map(id=>[id,opponent(id)]))
  const records=counters()
  let wins=0,losses=0
  for(const f of facts){
    wins=f.won?wins+1:0;losses=f.won?0:losses+1
    records.longestWinStreak=Math.max(wins,records.longestWinStreak)
    records.longestLossStreak=Math.max(losses,records.longestLossStreak)
    for(const k of ['sevens','jokers','passesTaken','passesGiven','refills'] as const) records[k]+=f.records[k]
    for(const k of ['longestSeven','highestMultiplier','highestPenalty','longestChain','mostJokersDrawn'] as const)
      records[k]=Math.max(records[k],f.records[k])
    if(f.records.lowestPenalty!==null) records.lowestPenalty=Math.min(records.lowestPenalty??Infinity,f.records.lowestPenalty)
    for(const row of f.opponents){
      const target=opponents[row.id]??=opponent(row.id)
      for(const k of ['drawnByMe','drawnFromThem','winsAgainst','lossesAgainst','passesGiven','passesTaken'] as const) target[k]+=row[k]
    }
  }
  return {opponents:Object.values(opponents),records,asOf:new Date().toISOString()}
}
