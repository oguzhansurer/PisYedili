import { useState } from 'react'
import type { CardRule, Command, Rules } from './uiTypes'

const cardLabels:Record<keyof CardRule,string> = {
  draw:'Çektirdiği kart',skip:'Atlanan sıra',reverse:'Oyun yönünü tersine çevir',chooseSuit:'Yeni tür seç',extra:'Ek hamle ver',extraSameSuit:'Ek hamlede aynı tür',series:'Seri halinde oynanabilir',stack:'Çekme cezası birikir',drawEndsTurn:'Çeken oyuncunun sırası geçer',points:'El puanı',multiplier:'Bitiş çarpanı',seriesMultiplier:'Seri başına bitiş çarpanı',endDraw:'Elde kalınca çekilen kart',chain:'Yeni çekilince zincire eklenir'
}
const range:Record<string,[number,number]>={draw:[0,30],skip:[0,30],points:[0,10000],multiplier:[1,100],seriesMultiplier:[0,100],endDraw:[0,30]}
export function RuleBook({rules}:{rules:Rules}){
  return <div className="stack"><h3>{rules.name}</h3><div className="metrics"><Metric label="El sınırı" value={rules.rounds||'Yok'}/><Metric label="Puan sınırı" value={rules.pointLimit||'Yok'}/><Metric label="Hamle süresi" value={rules.turnSeconds?rules.turnSeconds+' sn':'Serbest'}/></div>
    <p className="caption">106 kart · 2 Joker · 7 başlangıç kartı<br/>El sonu zinciri {rules.chain?'açık':'kapalı'} · Son kart uyarısı {rules.lastWarning?'açık':'kapalı'} · Uyarı cezası {rules.lastPenalty} kart<br/>Bitiş kartının normal etkisi {rules.finishEffect?'açık':'kapalı'} · Vale {rules.jackMode==='wild'?'serbest':'eşleşmeli'} · Joker {rules.jokerMode==='wild'?'serbest':'eşleşmeli'}</p>
    {Object.entries(rules.cards).map(([rank,rule])=><details key={rank}><summary>{rank==='JOKER'?'Joker':rank} · {rule.points} puan</summary><p>{Object.entries(cardLabels).map(([k,label])=>{const val=rule[k as keyof CardRule];return val===false?null:<span key={k} className="rule-line">{label}{val===true?'':' · '+val}</span>})}</p></details>)}</div>
}
export function Metric({label,value}:{label:string;value:string|number}){return <div className="metric"><small>{label}</small><b>{value}</b></div>}
export function RuleEditor({rules,save,close}:{rules:Rules;save:Command;close:()=>void}){
  const [draft,setDraft]=useState<Rules>(()=>structuredClone(rules)), [rank,setRank]=useState('7'),[saving,setSaving]=useState(false)
  const change=<K extends keyof Rules,>(key:K,value:Rules[K])=>setDraft(p=>({...p,[key]:value}))
  const edit=(key:keyof CardRule,value:number|boolean)=>setDraft(p=>({...p,cards:{...p.cards,[rank]:{...p.cards[rank],[key]:value}}}))
  return <form className="stack" onSubmit={async e=>{e.preventDefault();setSaving(true);if(await save({action:'rules',rules:draft}))close();setSaving(false)}}>
    <label className="field">Kural profili<input required maxLength={80} value={draft.name} onChange={e=>change('name',e.target.value)}/></label>
    <div className="rule-grid">{([['rounds','El sınırı',100],['pointLimit','Puan sınırı',10000000],['turnSeconds','Hamle süresi (sn)',600],['lastPenalty','Son kart uyarısı cezası',30]] as const).map(([key,label,max])=><label key={key} className="field">{label}<input type="number" min={0} max={max} required value={draft[key]} onChange={e=>change(key,Number(e.target.value))}/></label>)}</div>
    <p className="caption">Sınırı veya süreyi kapatmak için 0 gir. En az bir maç sınırı seç.</p>
    {([['chain','El sonunda zincirleme ceza'],['lastWarning','Son kart uyarısı'],['finishEffect','Bitiş kartının normal etkisini de uygula']] as const).map(([key,label])=><label className="switch" key={key}><input type="checkbox" checked={draft[key]} onChange={e=>change(key,e.target.checked)}/>{label}</label>)}
    <div className="rule-grid">{(['jackMode','jokerMode'] as const).map(key=><label className="field" key={key}>{key==='jackMode'?'Vale':'Joker'} eşleştirmesi<select value={draft[key]} onChange={e=>change(key,e.target.value as 'wild'|'match')}><option value="wild">Serbest</option><option value="match">Eşleşmeli</option></select></label>)}</div>
    <div className="panel stack"><label className="field">Kart özellikleri<select value={rank} onChange={e=>setRank(e.target.value)}>{Object.keys(draft.cards).map(k=><option key={k}>{k}</option>)}</select></label>
    <div className="rule-grid">{(Object.keys(cardLabels) as (keyof CardRule)[]).filter(k=>typeof draft.cards[rank][k]==='number').map(k=><label className="field" key={k}>{cardLabels[k]}<input type="number" required min={range[k][0]} max={range[k][1]} value={Number(draft.cards[rank][k])} onChange={e=>edit(k,Number(e.target.value))}/></label>)}</div>
    {(Object.keys(cardLabels) as (keyof CardRule)[]).filter(k=>typeof draft.cards[rank][k]==='boolean').map(k=><label className="switch" key={k}><input type="checkbox" checked={Boolean(draft.cards[rank][k])} onChange={e=>edit(k,e.target.checked)}/>{cardLabels[k]}</label>)}</div>
    <button className="btn primary" disabled={saving}>Masa kurallarını kaydet</button></form>
}
