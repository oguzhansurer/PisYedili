import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient, type Session } from '@supabase/supabase-js'
import { Arrow, DeckArt, Guide, Handbook, Mark, Sheet, Tile } from './Artwork'
import { MembersClub } from './MembersClub'
import { registerPwa } from './pwa'
import './club.css'

const endpoint=import.meta.env.VITE_SUPABASE_URL,publicKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client=endpoint&&publicKey?createClient(endpoint,publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null
const authFragment=new URLSearchParams(location.hash.slice(1))
const passwordLink=['invite','recovery'].includes(authFragment.get('type')??'')
const passwordSession=passwordLink&&client?handoffPasswordSession():null
async function handoffPasswordSession(){
  const access_token=authFragment.get('access_token')
  const refresh_token=authFragment.get('refresh_token')
  history.replaceState(history.state,'',location.pathname+location.search)
  if(!access_token||!refresh_token)return false
  try {
    const {data,error}=await client!.auth.setSession({access_token,refresh_token})
    return !error&&!!data.session
  }catch{return false}
}
function standalone(){return window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true}
function App(){
  const [setup,setSetup]=useState(passwordLink)
  const [setupReady,setSetupReady]=useState(false)
  const [session,setSession]=useState<Session|null>(null),[checking,setChecking]=useState(!!client),[panel,setPanel]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[installed,setInstalled]=useState(standalone),[online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{
    registerPwa()
    const net=()=>setOnline(navigator.onLine),installedNow=()=>setInstalled(standalone()),mq=window.matchMedia('(display-mode: standalone)')
    window.addEventListener('online',net);window.addEventListener('offline',net);mq.addEventListener('change',installedNow)
    const sub=client?.auth.onAuthStateChange((_event,next)=>{setSession(next);setChecking(false);if(next)setPanel('')}).data.subscription
    return ()=>{sub?.unsubscribe();window.removeEventListener('online',net);window.removeEventListener('offline',net);mq.removeEventListener('change',installedNow)}
  },[])
  useEffect(()=>{
    if(!passwordLink)return
    if(passwordSession)void passwordSession.then(setSetupReady)
  },[])
  async function savePassword(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!client||!setupReady||busy)return
    const data=new FormData(e.currentTarget)
    const password=String(data.get('password')??'')
    if(password!==data.get('confirm')){setError('Parolalar eşleşmiyor.');return}
    setBusy(true);setError('')
    try {
      const {error}=await client.auth.updateUser({password})
      if(error){setError('Parola kaydedilemedi. Bağlantıyı ve parola kurallarını kontrol et.');return}
      setSetup(false)
    }catch{setError('Parola kaydedilemedi. Tekrar dene.')}finally{setBusy(false)}
  }
  async function login(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!client){setError('Üye girişi için proje sahibinin Supabase bağlantısını yapılandırması gerekiyor.');return}
    const data=new FormData(e.currentTarget);setBusy(true);setError('')
    try{const res=await client.auth.signInWithPassword({email:String(data.get('email')).trim(),password:String(data.get('password'))});if(res.error)setError(res.error.status===429?'Çok fazla deneme yapıldı. Biraz sonra tekrar dene.':'Giriş yapılamadı. E-posta adresini, parolanı ve bağlantını kontrol et.')}catch{setError('Bağlantı kurulamadı. İnternet bağlantını kontrol et.')}finally{setBusy(false)}
  }
  const open=(p:string)=>{setError('');setPanel(p)}
  if(setup)return <main className="shell"><div className="wrap"><Mark/><h1>Parolanı belirle</h1>
    {setupReady?<form className="stack" onSubmit={savePassword}>
      <label className="field">Yeni parola<input name="password" type="password" minLength={10} autoComplete="new-password" required/></label>
      <label className="field">Parolayı tekrar yaz<input name="confirm" type="password" minLength={10} autoComplete="new-password" required/></label>
      {error&&<p role="alert">{error}</p>}<button className="btn primary" disabled={busy}>Parolayı kaydet</button>
    </form>:<><p>Davet bağlantısı doğrulanıyor. Ekran değişmezse yeni bir bağlantı iste.</p><a href="/">Girişe dön</a></>}
  </div></main>
  return <><div className="splash" aria-hidden="true"><Mark/></div>{!online&&<div className="errors" role="status">İnternet bağlantısı kesildi. Bağlantı dönünce masa güncellenecek.</div>}
    {session&&client?<MembersClub key={session.user.id} client={client} session={session} online={online} installed={installed}/>:<main className="shell"><div className="wrap">
    <header className="topbar"><Mark/><div className="header-actions"><button className="quiet" onClick={()=>open('rules')}>Oyun kuralları</button><button className="chip" onClick={()=>open('login')}>Üye girişi</button></div></header>
    <section className="hero"><div className="hero-copy"><span className="overline">ÖZEL İSKAMBİL KULÜBÜ</span><h1>Dostluk<br/><em>Bozan.</em></h1><p>Beş kişi. Bir masa. Sıfır merhamet (Opsiyonel)</p><div className="actions"><button className="btn primary" disabled={checking} onClick={()=>open('login')}>{checking?'Oturum açılıyor…':'Masaya giriş'} <Arrow/></button></div></div><DeckArt/></section>
    <div className="home-foot"><Tile icon="♧" title="Oyun kuralları" sub="Yedililer, cezalar ve bitiş çarpanları" click={()=>open('rules')}/>{!installed&&<Tile icon="⊞" title="iPhone’a yükle" sub="Pis 7’yi ana ekranından aç" click={()=>open('install')}/>}</div>
    </div></main>}
    {!session&&panel&&<Sheet title={panel==='login'?'Üye girişi':panel==='install'?'iPhone’a yükle':'Oyun kuralları'} close={()=>setPanel('')}>
    {panel==='login'?<form className="stack" onSubmit={login}><p className="caption">Masaya katılmak için kulüp hesabınla giriş yap.</p><label className="field">E-posta<input type="email" name="email" required autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false}/></label><label className="field">Parola<input type="password" name="password" required autoComplete="current-password"/></label>
    {error&&<p className="errors" role="alert">{error}</p>}<button className="btn primary" disabled={busy||!online}>{busy?'Giriş yapılıyor…':'Giriş yap'}</button></form>:panel==='install'?<Guide/>:<Handbook/>}</Sheet>}</>
}
const mount=document.getElementById('root')
if(mount)createRoot(mount).render(<App/>)
