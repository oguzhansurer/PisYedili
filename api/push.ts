import type { IncomingMessage, ServerResponse } from 'node:http'
import { authorize, GameFault } from '../server/auth.js'
import { validPushUrl } from '../server/deliverPush.js'
export default async function handle(request:IncomingMessage & {body?:unknown},res:ServerResponse){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json')
  try{
    if(request.method!=='POST') throw new GameFault(405,'POST gerekli.')
    const {db,userId}=await authorize((request.headers.authorization||'').replace(/^Bearer /,''))
    let body=request.body
    if(body===undefined){
      let raw=''
      for await(const chunk of request){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw new GameFault(413,'İstek çok büyük.')}
      try{body=JSON.parse(raw)}catch{throw new GameFault(400,'Geçersiz veri.')}
    }
    const input=typeof body==='object'&&body!==null?body as Record<string,unknown>:{}
    if(!validPushUrl(input.endpoint))throw new GameFault(400,'Desteklenmeyen bildirim hizmeti.')
    if(input.action==='unsubscribe'){
      const {error}=await db.from('pis_push').delete().eq('user_id',userId).eq('endpoint',input.endpoint)
      if(error) throw new GameFault(503,'Abonelik kaldırılamadı.')
    }else{
      const k=input.keys as {auth?:string;p256dh?:string}|undefined
      if(input.action!=='subscribe'||!k||!/^[-_A-Za-z0-9]{22}$/.test(k.auth||'')||!/^[-_A-Za-z0-9]{87}$/.test(k.p256dh||'')) throw new GameFault(400,'Geçersiz abonelik.')
      const {error}=await db.rpc('pis_save_push',{p_uid:userId,p_endpoint:input.endpoint,p_keys:{auth:k.auth,p256dh:k.p256dh}})
      if(error)throw new GameFault(409,'Abonelik kaydedilemedi. Önce eski cihaz aboneliklerini kaldır.')
    }
    res.end('{"ok":true}')
  }catch(e){res.statusCode=e instanceof GameFault?e.status:500;res.end(JSON.stringify({error:e instanceof GameFault?e.message:'Bildirim hizmeti kullanılamıyor.'}))}
}
