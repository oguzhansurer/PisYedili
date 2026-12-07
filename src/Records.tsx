import { useEffect, useState } from 'react'
import { Sheet } from './Artwork'
import { Metric, RuleBook } from './Rules'
import { cardName, memberName, type ArchiveRow, type Command, type Member, type Payload, type Rules, type Snapshot, type RoundResult } from './uiTypes'

export type Read = (payload:Payload)=>Promise<Snapshot>
interface Standing {id:string;wins:number;losses:number;matches:number;hands:number;winRate:number;points:number;average:number;rank:number}
interface Archived extends ArchiveRow {code:string;startedAt:string;endedAt:string;playerIds:string[];winners:string[];scores:Record<string,number>;handCount:number;history?:RoundResult[];rules?:Rules}
function useRead(read:Read,payload:Payload,revision=0){
  const [data,setData]=useState<Snapshot|null>(null),[error,setError]=useState(''),[load,setLoad]=useState(true),[retry,setRetry]=useState(0)
  const key=JSON.stringify(payload)
  useEffect(()=>{let on=true;setLoad(true);setError('');setData(null);read(JSON.parse(key)).then(v=>{if(on)setData(v)}).catch(e=>{if(on)setError(e.message)}).finally(()=>{if(on)setLoad(false)});return ()=>{on=false}},[key,read,retry,revision])
  const status=error?<div className="errors" role="alert">{error} <button className="quiet" onClick={()=>setRetry(v=>v+1)}>Tekrar dene</button></div>:load?<p className="empty" role="status">Kayıtlar yükleniyor…</p>:null
  return {data,status}
}
const fmt=(v:string)=>new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Nicosia'}).format(new Date(v))
export function ResultLines({result,members}:{result:RoundResult;members:Member[]}){
  const name=(id:string)=>members.find(m=>m.id===id)?.nickname??'Üye'
  return <div className="stack"><div className="metrics"><Metric label="Bitiş çarpanı" value={'×'+result.multiplier}/><Metric label="Yedili serisi" value={result.streak}/><Metric label="Deste yenileme" value={result.refills}/></div>
    <div className="table-scroll"><table><thead><tr>{['Oyuncu','İlk el puanı','Çekilen kart','Ek puan','Sonuç'].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{result.players.map(p=><tr key={p.id}><td className="player-name">{name(p.id)}</td><td>{p.initialPoints}</td><td>{p.drawCount}</td><td>+{p.drawPoints}</td><td><strong>{p.points}</strong></td></tr>)}</tbody></table></div>
    {result.chainEvents?.length ? <details><summary>Zincirleme çekme geçmişi · {result.chainEvents.length}</summary>{result.chainEvents.slice(0,200).map((e,i)=><p key={i}>{name(e.player)} · {e.rank} · +{e.amount} kart · {e.initial?'elde kaldı':'zincire eklendi'}</p>)}{result.chainEvents.length>200&&<p>İlk 200 olay gösteriliyor.</p>}</details>:null}
    {result.penalties?.length ? <details><summary>Oyun içi çekme ve pas cezaları</summary>{result.penalties.map((p,i)=><p key={i}>{name(p.from)} → {name(p.to)} · {p.drawn} kart · {p.misses} tur pas</p>)}</details>:null}
    {result.refillEvents?.length?<details><summary>HÖH!! · Deste yenilemeleri</summary>{result.refillEvents.map((e,i)=><p key={i}>{name(e.player)} · {e.kind==='fresh'?'Yeni çift deste':'Açık deste karıştırıldı'} · {e.count} kart</p>)}</details>:null}</div>
}
export function Stats({read,members}:{read:Read;members:Member[]}){
  const [period,setPeriod]=useState('week'),[date,setDate]=useState('');const {data,status}=useRead(read,{action:'stats',period,...(date&&period!=='all'?{date}:{})});const ratings=(data?.stats??[]) as Standing[]
  return <div className="stack"><div className="row">{[['week','Haftalık'],['month','Aylık'],['all','Tüm zamanlar']].map(([key,title])=><button key={key} className={'chip '+(period===key?'active':'')} aria-pressed={period===key} onClick={()=>setPeriod(key)}>{title}</button>)}</div>{status}
    {!status&&<>{ratings.length?<div className="table-scroll"><table><thead><tr>{['Sıra','Oyuncu','Galibiyet','Mağlubiyet','Oran','El / Maç','Ceza','Ort. ceza'].map(col=><th key={col}>{col}</th>)}</tr></thead><tbody>{ratings.map(p=><tr key={p.id}><td>{p.rank}</td><td className="player-name">{memberName(members.find(m=>m.id===p.id))}</td><td>{p.wins}</td><td>{p.losses}</td><td>%{p.winRate}</td><td>{p.hands} / {p.matches}</td><td>{p.points}</td><td>{p.average}</td></tr>)}</tbody></table></div>:<p className="empty">Bu dönemde tamamlanmış maç yok.</p>}</>}
    {period!=='all'&&<label className="field">Geçmiş bir dönemi görüntüle<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
    <p className="caption">Haftalık dönem Lefkoşa saatiyle pazartesi 00.00’da başlar.</p></div>
}
export function Archive({read,members}:{read:Read;members:Member[]}){
  const [date,setDate]=useState(''),[player,setPlayer]=useState(''),[selected,setSelected]=useState(''),[cursors,setCursors]=useState<string[]>([])
  const {data,status}=useRead(read,{action:'archive',...(date&&{date}),...(player&&{playerId:player}),...(cursors.length>0&&{before:cursors[cursors.length-1]})})
  const rows=(data?.archive??[]) as Archived[]
  return <div className="stack"><div className="rule-grid"><label className="field">Oyun tarihi<input type="date" value={date} onChange={e=>{setDate(e.target.value);setCursors([])}}/></label><label className="field">Oyuncu<select value={player} onChange={e=>{setPlayer(e.target.value);setCursors([])}}><option value="">Tüm oyuncular</option>{members.map(m=><option key={m.id} value={m.id}>{memberName(m)}</option>)}</select></label></div>{status}
    {!status&&!rows.length&&<p className="empty">Bu seçim için arşivde maç yok.</p>}
    {rows.map(m=><button className="tile" key={m.id} onClick={()=>setSelected(m.id)}><b aria-hidden="true">♜</b><span><strong>{m.winners.map(id=>members.find(x=>x.id===id)?.nickname).join(', ')} kazandı</strong><small>{fmt(m.endedAt)} · {m.handCount} el · Oda {m.code}</small></span><i>↗</i></button>)}
    <div className="row">{cursors.length>0&&<button className="btn" onClick={()=>setCursors(c=>c.slice(0,-1))}>Daha yeni maçlar</button>}{rows.length===50&&<button className="btn" onClick={()=>setCursors(c=>[...c,rows[rows.length-1].endedAt])}>Daha eski maçlar</button>}</div>
    {selected&&<Sheet title="Maç kaydı" close={()=>setSelected('')}><MatchDetail read={read} members={members} id={selected}/></Sheet>}</div>
}
function MatchDetail({read,members,id}:{read:Read;members:Member[];id:string}){
  const {data,status}=useRead(read,{action:'match',matchId:id});const m=(data as Snapshot&{match?:Archived})?.match
  return status??(m?<div className="stack"><p>{fmt(m.startedAt)} · {Math.max(1,Math.round((Date.parse(m.endedAt)-Date.parse(m.startedAt))/60000))} dakika</p><div className="metrics">{m.playerIds.map(id=><Metric key={id} label={members.find(x=>x.id===id)?.nickname??'Oyuncu'} value={m.scores[id]??0}/>)}</div>{m.rules&&<details><summary>{m.rules.name}</summary><RuleBook rules={m.rules}/></details>}{m.history?.map((r,i)=><details key={i}><summary>{i+1}. el · {cardName(r.finish)} · ×{r.multiplier}</summary><ResultLines result={r} members={members}/></details>)}</div>:<p>Maç kaydı bulunamadı.</p>)
}
export function Admin({read,members,me,send}:{read:Read;members:Member[];me:Member;send:Command}){
  const [id,setId]=useState(me.id),[revision,setRevision]=useState(0);const selected=members.find(x=>x.id===id)??me
  const {data,status}=useRead(read,{action:'adminRooms'},revision)
  const rooms=(data as Snapshot&{adminRooms?:{id:string;code:string;status:string;playerCount:number}[]})?.adminRooms??[]
  return <div className="stack"><label className="field">Üye<select value={id} onChange={e=>setId(e.target.value)}>{members.map(m=><option key={m.id} value={m.id}>{memberName(m)}</option>)}</select></label><form className="panel stack" key={id+selected.name+selected.nickname} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await send({action:'admin',targetId:id,patch:{name:f.get('name'),nickname:f.get('nickname'),enabled:id===me.id||f.get('enabled')==='on'}}))setRevision(r=>r+1)}}>
    <label className="field">Gerçek isim<input name="name" required maxLength={40} defaultValue={selected.name}/></label><label className="field">Lakap<input name="nickname" required maxLength={40} defaultValue={selected.nickname}/></label><label className="switch"><input type="checkbox" name="enabled" disabled={id===me.id} defaultChecked={selected.enabled!==false}/>Üye erişimi açık</label><button className="btn">Üyeyi güncelle</button></form>
    <h3>Aktif odalar</h3>{status??(rooms.length?rooms.map(r=><p key={r.id}>{r.code} · {r.playerCount} kişi · {({lobby:'Bekleme',playing:'Oyunda',paused:'Duraklatıldı',handOver:'El sonu',finished:'Tamamlandı'} as Record<string,string>)[r.status]??r.status}</p>):<p className="caption">Aktif oda yok.</p>)}</div>
}
export function Rivals({read,members}:{read:Read;members:Member[]}){
  const {data,status}=useRead(read,{action:'rivals'})
  const rivals=(data as Snapshot&{rivals?:{opponents:{id:string;drawnByMe:number;drawnFromThem:number;winsAgainst:number;lossesAgainst:number;passesGiven:number;passesTaken:number}[];records:Record<string,number|null>}})?.rivals
  const labels:Record<string,string>={sevens:'Oynanan yedili',jokers:'Oynanan Joker',longestSeven:'En uzun yedili serisi',highestMultiplier:'En yüksek bitiş çarpanı',highestPenalty:'En yüksek el cezası',lowestPenalty:'En düşük el cezası',longestWinStreak:'Galibiyet serisi',longestLossStreak:'Mağlubiyet serisi',longestChain:'En uzun ceza zinciri',passesTaken:'Alınan pas',passesGiven:'Verilen pas',refills:'HÖH!! sayısı',mostJokersDrawn:'Bir el sonunda çekilen Joker'}
  if(status)return status
  return rivals?<div className="stack"><div className="table-scroll"><table><thead><tr>{['Rakip','Çektirdiğim','Bana çektirdiği','Galibiyet','Mağlubiyet','Verilen pas','Alınan pas'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rivals.opponents.map(p=><tr key={p.id}><td className="player-name">{memberName(members.find(m=>m.id===p.id))}</td><td>{p.drawnByMe}</td><td>{p.drawnFromThem}</td><td>{p.winsAgainst}</td><td>{p.lossesAgainst}</td><td>{p.passesGiven}</td><td>{p.passesTaken}</td></tr>)}</tbody></table></div><h3>Kişisel rekorlar</h3><div className="metrics">{Object.entries(rivals.records).filter(([k])=>labels[k]).map(([k,v])=><Metric key={k} label={labels[k]} value={v??'—'}/>)}</div></div>:<p className="empty">Henüz karşılaşma kaydı yok.</p>
}
