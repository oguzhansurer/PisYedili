import type {SupabaseClient} from '@supabase/supabase-js'
async function save(client:SupabaseClient,sub:PushSubscription,action:'subscribe'|'unsubscribe'){
  const {data}=await client.auth.getSession()
  const res=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(data.session?.access_token||'')},
    body:JSON.stringify({action,...sub.toJSON()})})
  if(!res.ok) throw Error((await res.json()).error || 'Bildirim ayarı kaydedilemedi.')
}
export async function configurePush(client:SupabaseClient,enabled:boolean){
  if(!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))throw Error('Bu cihazda ana ekran kurulumundan sonra bildirim desteğini kontrol et.')
  const reg=await navigator.serviceWorker.getRegistration()
  if(!reg?.active)throw Error('Bildirimler kurulu üretim sürümünde kullanılabilir.')
  let sub=await reg.pushManager.getSubscription()
  if(!enabled){
    if(sub){await save(client,sub,'unsubscribe');await sub.unsubscribe()}
    return
  }
  const key=import.meta.env.VITE_VAPID_PUBLIC_KEY
  if(!key)throw Error('Sunucunun Web Push anahtarı henüz tanımlanmadı.')
  if(await Notification.requestPermission()!=='granted') throw Error('Bildirim izni verilmedi. Davetler uygulama içinde görünür.')
  if(!sub){
    const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
    sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
  }
  try{await save(client,sub,'subscribe')}catch(e){await sub.unsubscribe();throw e}
}
