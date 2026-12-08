import { useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { Arrow, DeckArt, Guide, Handbook, Mark, Sheet, Tile } from './Artwork'
import ClubExtras from './ClubExtras'
import { Avatar, GameTable } from './GameTable'
import { Lobby } from './Lobby'
import { Admin, Archive, Rivals, Stats } from './Records'
import { memberName, type Member } from './uiTypes'
import { initialPrefs, unlockSound, type Prefs } from './feedback'
import { configurePush } from './push'
import { useClub } from './useClub'

interface Props {client:SupabaseClient;session:Session;online:boolean;installed:boolean}
const sections=[['friends','♧','Arkadaşlar','Kulüp üyeleri ve profilleri'],['social','◇','Sesli sohbet','Masa sesi, mesajlar ve bildirimler'],['stats','♛','Sıralama','Haftalık, aylık ve genel'],['rivals','♠','İntikam merkezi','Rakiplerin ve kişisel rekorların'],['archive','▤','Oyun arşivi','Bitmiş maçların el hesapları'],['settings','⚙','Ayarlar','Oyun tercihleri ve hesap'],['admin','♜','Yönetici paneli','Üyeler, erişim ve aktif masalar']]
function getPrefs(key:string):Prefs{try{return {...initialPrefs,...JSON.parse(localStorage.getItem(key)??'{}')}}catch{return initialPrefs}}
export function MembersClub({client,session,online,installed}:Props){
  const {data,read,send,refresh,error,setError,busy,sync}=useClub(client,session)
  const [page,setPage]=useState('menu'),[panel,setPanel]=useState(''),[code,setCode]=useState(''),[selected,setSelected]=useState<Member|null>(null)
  const [photos,setPhotos]=useState<Record<string,string>>({}),prefKey='pis7-preferences-'+session.user.id,[prefs,setPrefs]=useState(()=>getPrefs(prefKey)),handled=useRef(false),[signingOut,setSigningOut]=useState(false)
  const room=data?.room??null,me=data?.me,members=data?.members??[],locked=busy||!online
  const photosKey=JSON.stringify(members.filter(m=>m.avatarPath).map(m=>[m.id,m.avatarPath]))
  useEffect(()=>{
    let on=true;let timer:ReturnType<typeof setTimeout>
    async function load(){const pairs=JSON.parse(photosKey) as [string,string][];const entries=await Promise.all(pairs.map(async([id,path])=>[id,(await client.storage.from('pis-avatars').createSignedUrl(path,3600)).data?.signedUrl??'']))
      if(on){setPhotos(Object.fromEntries(entries));if(pairs.length)timer=setTimeout(()=>void load().catch(()=>{}),3300000)}}
    void load().catch(()=>{});return()=>{on=false;clearTimeout(timer)}
  },[photosKey,client])
  useEffect(()=>{document.documentElement.dataset.motion=prefs.motion?'on':'off';try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch{};return()=>{delete document.documentElement.dataset.motion}},[prefs,prefKey])
  useEffect(()=>{
    if(!data||handled.current)return;handled.current=true
    const url=new URL(location.href),invite=url.searchParams.get('oda')
    if(invite&&/^\d{6}$/.test(invite)){setCode(invite);if(!data.room)setPanel('join');url.searchParams.delete('oda');history.replaceState(null,'',url.pathname+url.search+url.hash)}
    if(data.room)setPage('room')
  },[data])
  useEffect(()=>{if(!room&&page==='room')setPage('menu')},[room,page])
  async function logout(){
    if(signingOut)return;setSigningOut(true)
    try{await configurePush(client,false).catch(()=>{});const res=await client.auth.signOut({scope:'local'});if(res.error)throw res.error;localStorage.removeItem(prefKey);setPhotos({})}
    catch(e){setError(e instanceof Error?e.message:'Çıkış yapılamadı.')}finally{setSigningOut(false)}
  }
  function navigate(p:string){setError('');setPage(p);setPanel('')}
  const inGame=page==='room'&&!!room?.game&&room.status!=='lobby'&&!!me,section=sections.find(s=>s[0]===page)
  const alerts=error?<div className="errors row" role="alert">{error}<button className="quiet" onClick={()=>setError('')}>Kapat</button></div>:null
  return <main className="shell" onPointerDown={()=>{if(prefs.sound)unlockSound()}}><div className="wrap">
    {!inGame&&<header className="topbar"><button className="brand-btn" onClick={()=>navigate('menu')} aria-label="Ana menü"><Mark/></button><div className="header-actions"><small className="caption" role="status">{!online?'Çevrimdışı':sync}</small>{me&&<button className="chip" onClick={()=>navigate('settings')}>{me.nickname}</button>}</div></header>}
    {alerts}
    {!data||!me?<section className="busy stack"><h2>Kulübe bağlanılıyor</h2><p className="caption">Üye erişimi ve masa bilgileri kontrol ediliyor.</p><div className="actions" style={{justifyContent:'center'}}><button className="btn" onClick={()=>void refresh()}>Yeniden bağlan</button><button className="btn" disabled={signingOut} onClick={()=>void logout()}>Çıkış yap</button></div></section>:<>
    {page==='menu'&&<><section className="hero"><div className="hero-copy"><span className="overline">{memberName(me)}</span><h1>Dostluk<br/><em>Bozan.</em></h1><p>Beş kişi. Bir masa. Sıfır merhamet (Opsiyonel)</p><div className="actions">{room?<button className="btn primary" onClick={()=>navigate('room')}>Masaya dön <Arrow/></button>:<><button className="btn primary" disabled={locked} onClick={async()=>{if(await send({action:'create'}))navigate('room')}}>Masa kur <Arrow/></button><button className="btn" onClick={()=>setPanel('join')}>Kodla katıl</button></>}</div></div><DeckArt/></section>
    {!!data.notices?.length&&<div className="gridlist">{data.notices.filter(n=>n.kind==='invite'&&n.code).map(n=><div className="list-item" key={n.id}><div><b>{members.find(x=>x.id===n.fromId)?.nickname??'Arkadaşın'} masaya çağırıyor</b><small>Masa {n.code}</small></div>{!room&&<button className="btn" onClick={()=>{setCode(n.code);setPanel('join')}}>Daveti aç</button>}</div>)}</div>}
    <div className="board-grid home-foot">{sections.filter(([p])=>p!=='admin'||me.isAdmin).map(([p,icon,title,sub])=><Tile key={p} icon={icon} title={title} sub={sub} click={()=>navigate(p)}/>)}</div></>}
    {page==='room'&&room&&(inGame?<GameTable room={room} me={me} members={members} send={send} busy={locked} prefs={prefs} photos={photos} back={()=>navigate('menu')} social={()=>navigate('social')}/>:<Lobby data={data} send={send} busy={locked} photos={photos} error={error} back={()=>navigate('menu')} social={()=>navigate('social')}/>)}
    {section&&<section className="section stack"><div className="area-head"><div><small>PİS 7 KULÜBÜ</small><h2>{section[2]}</h2></div><button className="btn" onClick={()=>navigate(room?'room':'menu')}>{room?'Masaya dön':'Ana menü'}</button></div>
      {page==='stats'&&<Stats read={read} members={members}/>}
      {page==='archive'&&<Archive read={read} members={members}/>}
      {page==='rivals'&&<Rivals read={read} members={members}/>}
      {page==='admin'&&me.isAdmin&&<Admin read={read} members={members} me={me} send={send}/>}
      {page==='friends'&&<div className="gridlist">{members.map(m=><button className="list-item" key={m.id} onClick={()=>setSelected(m)}><Avatar m={m} photo={photos[m.id]}/><div style={{textAlign:'left'}}><b className="player-name">{memberName(m)}</b><small>{m.isAdmin?'Yönetici ve kurucu':'Kurucu üye'}{room?.players.some(p=>p.id===m.id)?' · Masada':''}</small></div><Arrow/></button>)}</div>}
      {page==='settings'&&<div className="two-col"><div className="panel stack"><h3>Oyun tercihleri</h3>{([['sound','Oyun sesleri'],['motion','Kişisel animasyonlar'],['fast','Hızlı kart animasyonları'],...(typeof navigator.vibrate==='function'?[['vibration','Titreşim']]:[])] as [keyof Prefs,string][]).map(([k,label])=><label className="switch" key={k}><input type="checkbox" checked={prefs[k]} onChange={e=>{if(k==='sound'&&e.target.checked)unlockSound();setPrefs(p=>({...p,[k]:e.target.checked}))}}/>{label}</label>)}</div><div className="panel stack"><h3>Uygulama · 0.1.0</h3>{!installed&&<button className="btn" onClick={()=>setPanel('install')}>iPhone’a yükle</button>}<button className="btn" onClick={()=>setPanel('rules')}>Oyun kuralları</button><button className="btn" onClick={()=>navigate('social')}>Profil ve bildirim tercihleri</button><button className="quiet" disabled={busy||signingOut} onClick={()=>void logout()}>Hesaptan çıkış yap</button></div></div>}</section>}
    <div className={page==='social'?'':'extras-hidden'}><ClubExtras client={client} userId={me.id} roomId={room?.id??null} members={room?.players.map(p=>p.id)??[]} profileList={members} onProfileChanged={refresh}/></div>
    </>}
    {panel==='join'&&<Sheet title="Kodla masaya katıl" close={()=>setPanel('')}><form className="stack" onSubmit={async e=>{e.preventDefault();if(await send({action:'join',code}))navigate('room')}}><label className="field">Altı haneli oda kodu<input className="room-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>{alerts}<button className="btn primary" disabled={locked||code.length!==6}>Masaya katıl</button></form></Sheet>}
    {(panel==='rules'||panel==='install')&&<Sheet title={panel==='rules'?'Oyun kuralları':'iPhone’a yükle'} close={()=>setPanel('')}>{panel==='rules'?<Handbook/>:<Guide/>}</Sheet>}
    {selected&&<Sheet title={memberName(selected)} close={()=>setSelected(null)}><div className="stack"><Avatar m={selected} photo={photos[selected.id]}/><p>{selected.isAdmin?'Yönetici ve kurucu':'Kurucu üye'}</p>{selected.birthday&&<p>Doğum günü · {new Date(selected.birthday+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long'})}</p>}</div></Sheet>}
  </div></main>
}
