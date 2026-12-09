import { useEffect, useRef, type ReactNode } from 'react'
import { cardName, suits, type Card } from './uiTypes'

export function Mark() { return <span className="brand"><span className="brand-icon" aria-hidden="true">7</span><span>PİS <b>7</b></span></span> }
export function Arrow(){return <span aria-hidden="true">↗</span>}
export function Tile({icon,title,sub,click}:{icon:string;title:string;sub:string;click:()=>void}){
  return <button className="tile" onClick={click}><b aria-hidden="true">{icon}</b><span><strong>{title}</strong><small>{sub}</small></span><i aria-hidden="true">↗</i></button>
}
export function DeckArt(){
  return <div className="deck-art" aria-hidden="true">
    <div className="halo halo-a"/><div className="halo halo-b"/>
    <div className="art-card art-back"><div className="back-field"><div className="back-emblem">7</div></div></div>
    <div className="art-card art-seven"><span className="corner">7<small>♥</small></span><div className="pips">{Array.from({length:7},(_,i)=><i key={i}>♥</i>)}</div><span className="corner reverse">7<small>♥</small></span></div>
    <div className="art-card art-ace"><span className="corner">A<small>♠</small></span><div className="ace-field"><span className="etched">♠</span><small>PİS YEDİLİ</small></div><span className="corner reverse">A<small>♠</small></span></div>
  </div>
}
export function Face({card}:{card:Card}){
  const pip = card.suit ? suits[card.suit][0] : '✦'
  return <span className={'face '+(card.suit==='hearts'||card.suit==='diamonds'?'red ':'')+(card.rank==='JOKER'?'joker':'')} aria-label={cardName(card)}>
    <span className="face-rank">{card.rank==='JOKER'?'★':card.rank}<small>{pip}</small></span>
    <b className="face-suit">{pip}</b><span className="face-end" aria-hidden="true">{card.rank==='JOKER'?'JOKER':card.rank}</span></span>
}
export function Sheet({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{const d=ref.current;d?.showModal();return ()=>{d?.close()}},[])
  return <dialog ref={ref} className="sheet" aria-label={title} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="sheet-inner"><header><h2>{title}</h2><button className="icon-btn" onClick={close} aria-label="Kapat">×</button></header>{children}</div>
  </dialog>
}
export function Guide(){
  return <div className="guide"><p>Oyun bağlantısını iPhone’da Safari ile aç.</p>
    {[['↑','Paylaş’a dokun','Safari araç çubuğundaki yukarı oklu kareyi seç.'],['⊞','Ana Ekrana Ekle','Gerekirse seçenekleri görmek için listeyi aşağı kaydır.'],['7','Pis 7’yi aç','Varsa “Web Uygulaması Olarak Aç” seçeneğini etkinleştir, Ekle’ye dokun ve ana ekrandaki simgeyi aç.']].map(([icon,title,body])=><div className="guide-step" key={title}><b aria-hidden="true">{icon}</b><div><h3>{title}</h3><p>{body}</p></div></div>)}
  </div>
}
export function Handbook(){
  return <div className="handbook"><p>İki ile beş oyuncu, 106 kart, kişi başı yedi kart. Elini ilk bitiren eli kazanır. Çok elli maçta en düşük toplam ceza puanı kazanır.</p>
    {[['Sıra sende','Açık kartla aynı türü veya değeri oyna. Sıra normalde sağına gider. Uygun kartın yoksa bir kart otomatik çekilir. Uyarsa oynarsın, uymazsa sıra geçer.'],['7 · Pis Yedili','Sonraki oyuncu 3 kart çeker veya bir yedili daha oynar. Her yedili cezaya 3 ekler. Yediliyle bitiş çarpanı serideki yedili sayısı × 3’tür.'],['As · Ek hamle','Sonraki oyuncu 1 kart çeker ve sırasını kaybeder. Ası oynayan aynı türden bir ek kart oynayabilir.'],['10 · Yön değiştir','Oyun yönünü tersine çevirir. İki kişilik masada sıra yine rakibe geçer.'],['J · Tür seç','Vale ile yeni aktif türü seç. Vale son kartınsa tür seçmeden bitirirsin.'],['Joker · 500 puan','Sonraki oyuncuya 10 kart çektirir. Jokerle bitişte rakiplerin güncellenmiş el puanı 10 ile çarpılır.'],['Deste boşsa','Normal oyun devam eder. Çekilemeyen her ceza kartı, sonraki kişisel sıralarda bir tur pas eder.'],['Elin hesabı','Rakiplerin ellerindeki özel kartlar ek çekme doğurur. Zincir açıksa yeni özel kartlar da ceza üretir. El sonu hesabında deste biterse HÖH!! ile yenilenir. Toplam el puanı en son bitiş çarpanıyla çarpılır.']].map(([title,body])=><details key={title}><summary>{title}</summary><p>{body}</p></details>)}</div>
}
