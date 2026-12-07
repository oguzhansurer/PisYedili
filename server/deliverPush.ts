import type {SupabaseClient} from '@supabase/supabase-js'
import {sendNotification} from 'web-push'

export function validPushUrl(raw:unknown) {
  if(typeof raw!=='string' || raw.length>2048) return false
  try {
    const url=new URL(raw)
    if(url.protocol!=='https:' || url.username || url.password || url.port || url.hash) return false
    return ['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].includes(url.hostname) ||
      url.hostname.endsWith('.push.apple.com') || url.hostname.endsWith('.notify.windows.com')
  }catch{return false}
}
export async function deliverInvite(db:SupabaseClient, sender:string, recipient:string, code:string){
  const publicKey=process.env.VITE_VAPID_PUBLIC_KEY, privateKey=process.env.VAPID_PRIVATE_KEY, subject=process.env.VAPID_SUBJECT
  if(!publicKey||!privateKey||!subject) return
  const {data:member}=await db.from('pis_members').select('user_id').eq('user_id',recipient).eq('enabled',true).maybeSingle()
  if(!member) return
  const {data:notice}=await db.from('pis_notices').select('id').eq('user_id',recipient).eq('from_id',sender).eq('code',code).order('created_at',{ascending:false}).limit(1).maybeSingle()
  if(!notice) return
  const {data:subs}=await db.from('pis_push').select('endpoint,keys').eq('user_id',recipient)
  if(!subs?.length) return
  const claim=await db.from('pis_push_claims').insert({notice_id:notice.id})
  if(claim.error) return
  await Promise.all(subs.filter(s=>validPushUrl(s.endpoint)).map(async s=>{
    try{await sendNotification({endpoint:s.endpoint,keys:s.keys},JSON.stringify({id:notice.id,code}),{TTL:300,timeout:3500,vapidDetails:{subject,publicKey,privateKey}})}
    catch(e){if([404,410].includes((e as {statusCode?:number}).statusCode ?? 0)) await db.from('pis_push').delete().eq('user_id',recipient).eq('endpoint',s.endpoint)}
  }))
}
