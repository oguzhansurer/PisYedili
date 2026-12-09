import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Face, Sheet } from './Artwork'
import { ResultLines } from './Records'
import { RuleBook } from './Rules'
import { feedback, type Prefs } from './feedback'
import { cardName, memberName, suits, type Card, type Command, type Game, type Member, type Room, type Suit } from './uiTypes'
import './table.css'

export function Avatar({m,photo}:{m?:Member;photo?:string}){return <span className="avatar" aria-hidden="true">{photo?<img src={photo} alt=""/>:m?.nickname.slice(0,1)??'♠'}</span>}
type Props={me:Member;room:Room;members:Member[];send:Command;busy:boolean;back:()=>void;social:()=>void;prefs:Prefs;photos:Record<string,string>}
export function GameTable({me,room,members,send,busy,back,social,prefs,photos}:Props){
  const game=room.game!,[modal,setModal]=useState(''),[choose,setChoose]=useState<Card|null>(null),[drag,setDrag]=useState<string|null>(null)
  const start=useRef<{id:string;x:number;y:number}|null>(null),skipClick=useRef(false),drop=useRef<HTMLDivElement>(null)
  const previous=useRef<{version:number;top:string;dir:number;deck:number;refills:number;turn:string;phase:string}|null>(null)
  const host=room.hostId===me.id,paused=room.status==='paused',locked=paused||busy
  const who=(id:string)=>members.find(m=>m.id===id)
  const seat=game.players.findIndex(p=>p.id===me.id)
  const ordered=[...game.players.slice(seat+1),...game.players.slice(0,seat)]
  const current=game.players[seat]
  const playable=new Set(game.legal.play)
  const move=(type:string,extra:Record<string,unknown>={})=>send({action:'move',move:{type,...extra}})
  useEffect(()=>{
    const old=previous.current
    if(!old)feedback('deal',prefs)
    else if(old.version!==game.version){
      if(game.refills>old.refills)feedback('refill',prefs)
      else if(game.phase==='matchEnd'||game.phase==='roundEnd')feedback((game.phase==='matchEnd'?game.winners.includes(me.id):game.winner===me.id)?'win':'lose',prefs)
      else if(game.deckCount===0&&old.deck>0)feedback('empty',prefs)
      else if(game.direction!==old.dir)feedback('reverse',prefs)
      else if(game.top.id!==old.top)feedback(game.top.rank==='7'?(game.sevenStreak>1?'series':'seven'):game.top.rank==='JOKER'?'joker':game.top.rank==='J'?'suit':'play',prefs)
      else if(game.phase==='scoring')feedback('chain',prefs)
      else if(game.lastEvent.toLocaleLowerCase('tr').includes('pas'))feedback('skip',prefs)
      else if(game.deckCount<old.deck)feedback('draw',prefs)
      else if(game.turn===me.id&&old.turn!==me.id)feedback('turn',prefs)
    }
    previous.current={version:game.version,top:game.top.id,dir:game.direction,deck:game.deckCount,refills:game.refills,turn:game.turn,phase:game.phase}
  },[game,me.id,prefs])
  useEffect(()=>{setChoose(null);setDrag(null);start.current=null},[room.version])
  function play(card:Card){
    if(locked||!playable.has(card.id))return
    if(game.rules.cards[card.rank]?.chooseSuit&&game.hand.length>1)setChoose(card)
    else void move('play',{cardId:card.id})
  }
  function pointerUp(e:PointerEvent<HTMLButtonElement>,c:Card){
    if(start.current?.id!==c.id)return
    const dist=Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y);start.current=null;setDrag(null)
    if(dist<12)return
    skipClick.current=true
    const rect=drop.current?.getBoundingClientRect()
    if(rect&&e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom)play(c)
  }
  const result=game.result,finished=game.phase==='matchEnd'||game.phase==='roundEnd',progress=game.progress
  return <section className={'game-frame '+(prefs.fast?'fast':'')}>
    <div className="rotate-msg"><span aria-hidden="true">▯</span><h2>Oynamak için telefonunu yatay çevir</h2><button className="btn" onClick={back}>Ana menü</button></div>
    <div className="landscape-play"><div className="table-bar"><button className="quiet" onClick={back}>‹ Menü</button><strong>MASA {room.code}</strong><span>EL {game.round}</span><button className="chip" onClick={()=>setModal('options')}>Masa seçenekleri</button><button className="chip" onClick={social}>Ses ve sohbet</button></div>
    {finished&&result?<div className="end-sheet"><div className="result-hero"><span className={'signature sig-'+(who(result.winner)?.slot??0)} aria-hidden="true">{['✧','≈','ϟ','❧','♧','✧'][who(result.winner)?.slot??0]}</span><div><small className="eyebrow">{game.phase==='matchEnd'?'MAÇ SONUCU':'EL SONUCU'}</small><h2 className="player-name">{game.phase==='matchEnd'?game.winners.map(id=>who(id)?.nickname).join(' & '):who(result.winner)?.nickname}</h2><p>{game.phase==='matchEnd'?'Maçı kazandı.':'Eli bitirdi.'} {memberName(who(result.winner))} eli {cardName(result.finish)} ile kapattı.</p></div><div className="result-face"><Face card={result.finish}/></div></div>
      {result.refills>0&&<div role="status" className="refill-banner"><strong>HÖH!!</strong> Deste {result.refills} kez yenilendi.</div>}
      <ResultLines result={result} members={members}/><div className="row">{game.players.map(p=><span className="chip" key={p.id}>{who(p.id)?.nickname} · {p.score} maç puanı</span>)}</div>
      {game.revealedHands&&<details><summary>El sonundaki kartlar</summary>{Object.entries(game.revealedHands).map(([id,cards])=><p key={id}><b>{who(id)?.nickname}</b> · {cards.map(cardName).join(' · ')||'Eli boş'}</p>)}</details>}
      <div className="actions">{host&&(game.phase==='roundEnd'?<button className="btn primary" disabled={busy} onClick={()=>send({action:'nextHand'})}>Sonraki eli dağıt</button>:<button className="btn primary" disabled={busy} onClick={()=>send({action:'rematch'})}>Rövanş masası aç</button>)}<button className="btn" onClick={()=>setModal('leave')}>Odadan ayrıl</button></div></div>:
    <><div className={'felt players-'+ordered.length}>
      {ordered.map((p,i)=><div className={'seat seat-'+i+(game.turn===p.id?' active':'')} key={p.id}><Avatar m={who(p.id)} photo={photos[p.id]}/><div><b className="player-name">{who(p.id)?.nickname}</b><small>{who(p.id)?.name} · {p.count} kart · {p.score} puan</small>{p.skips>0&&<em>{p.skips} TUR PAS</em>}</div></div>)}
      <div className={'piles '+(drag?'drop-on':'')} ref={drop}><div className="pile"><button className="draw-pile" aria-label={'Kart çek. Destede '+game.deckCount+' kart'} disabled={locked||!game.legal.draw} onClick={()=>move('draw')}><b>7</b></button><small>{game.deckCount?game.deckCount+' KART':'DESTE BOŞ'}</small></div>
      <div className="pile"><div className="played" key={game.top.id}><Face card={game.top}/></div><small>AÇIK DESTE</small></div>
      <div className="pile-info"><strong aria-label={game.direction===1?'Oyun yönü sağa':'Oyun yönü sola'}>{game.direction===1?'↺':'↻'} {game.activeSuit?suits[game.activeSuit][0]:'✦'}</strong><small>{game.activeSuit?suits[game.activeSuit][1]:'Serbest tür'}</small><span className="streak">Seri ×{game.sevenStreak}</span>{game.pendingDraw>0&&<small>+{game.pendingDraw} kart<br/>Bitiş ×{game.sevenStreak?game.sevenStreak*game.rules.cards['7'].seriesMultiplier:1}</small>}</div></div>
      {paused||game.phase==='blocked'||game.phase==='scoring'?<div className="game-overlay"><div><h2>{paused?'Oyun duraklatıldı':game.phase==='blocked'?'Masada hamle kalmadı':'Elin hesabı'}</h2><p>{paused?'Masa sahibi devam ettirebilir.':game.lastEvent}</p>
      {!paused&&progress&&<div className="caption" aria-live="polite">{who(progress.player)?.nickname} · {progress.pending} kart bekliyor · {progress.totalDrawn} kart çekildi · +{progress.earnedPoints} puan{progress.lastChain&&<b className="chain-toast">+{progress.lastChain.amount} kart daha{progress.lastChain.rank==='JOKER'?' / +'+game.rules.cards.JOKER.points+' puan':''}</b>}</div>}
      {game.refills>0&&<strong className="refill-banner">HÖH!! ×{game.refills}</strong>}{paused&&host&&<button className="btn" disabled={busy} onClick={()=>send({action:'resume'})}>Oyuna devam et</button>}{!paused&&game.legal.settle&&<button className="btn" disabled={busy} onClick={()=>move('settle')}>Hesaplamaya devam et</button>}{game.phase==='blocked'&&host&&<button className="btn" disabled={busy} onClick={()=>send({action:'rematch'})}>Rövanş masası aç</button>}</div></div>:null}
    </div>
    <div className="hand-bar"><div><b className="player-name">{me.nickname}</b> <span>{me.name} · {game.hand.length} kart · {current?.score??0} puan</span>{!!current?.skips&&<em> · {current.skips} TUR PAS</em>}</div><strong aria-live="polite">{paused?'Duraklatıldı':game.turn===me.id?'Sıra sende':(who(game.turn)?.nickname??'Rakip')+' oynuyor'}</strong><div className="row"><button className="chip" disabled={locked||!game.legal.last} onClick={()=>move('last')}>Son kart!</button><button className="chip" disabled={locked||!game.legal.pass} onClick={()=>move('pass')}>Pas geç</button></div></div>
    <div className="hand" aria-label="Elindeki kartlar">{game.hand.map(c=><button key={c.id} className={'hand-card '+(playable.has(c.id)?'valid':'')} aria-label={cardName(c)+' oyna'} disabled={locked||!playable.has(c.id)}
      onPointerDown={e=>{skipClick.current=false;start.current={id:c.id,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(start.current?.id===c.id&&start.current.y-e.clientY>14)setDrag(c.id)}}
      onPointerCancel={()=>{start.current=null;setDrag(null)}} onPointerUp={e=>pointerUp(e,c)} onClick={()=>{if(!skipClick.current)play(c);skipClick.current=false}}><Face card={c}/></button>)}</div></>}</div>
    {modal==='options'&&<Sheet title="Masa seçenekleri" close={()=>setModal('')}><div className="stack"><details><summary>Masanın kuralları</summary><RuleBook rules={room.rules}/></details><details><summary>Hamle geçmişi</summary>{(room.log?.length?room.log:[game.lastEvent]).map((line,i)=><p key={i}>{line}</p>)}</details>{host&&game.phase==='playing'&&<button className="btn" disabled={busy} onClick={async()=>{if(await send({action:paused?'resume':'pause'}))setModal('')}}>{paused?'Devam et':'Oyunu duraklat'}</button>}<button className="btn" onClick={()=>setModal('leave')}>Odadan ayrıl</button></div></Sheet>}
    {modal==='leave'&&<Sheet title="Odadan ayrılsın mı?" close={()=>setModal('')}><div className="stack"><p>{finished?'Masa üyeliğin sona erecek.':'Devam eden maç kapanır ve diğer oyuncular bekleme odasına döner. Bağlantını koruyarak ana menüye de geçebilirsin.'}</p><button className="btn primary" disabled={busy} onClick={()=>send({action:'leave'})}>Odadan ayrıl</button><button className="btn" onClick={()=>setModal('')}>Masada kal</button></div></Sheet>}
    {choose&&<Sheet title="Yeni türü seç" close={()=>setChoose(null)}><div className="rule-grid">{(Object.keys(suits) as Suit[]).map(s=><button className="btn" key={s} onClick={async()=>{if(await move('play',{cardId:choose.id,suit:s}))setChoose(null)}} disabled={busy}>{suits[s][0]} {suits[s][1]}</button>)}</div></Sheet>}
  </section>
}
