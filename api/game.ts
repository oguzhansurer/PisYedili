import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleGameRequest, jsonReply, MAX_BODY } from '../server/http.js'

export default async function handler(req:IncomingMessage & {body?:unknown},res:ServerResponse){
  let reply:Response
  try {
    let raw:string
    if(req.body!==undefined){
      raw=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):JSON.stringify(req.body)
    }else{
      const chunks:Buffer[]=[]
      let length=0
      for await(const part of req){
        const chunk=Buffer.from(part)
        length+=chunk.byteLength
        if(length>MAX_BODY) break
        chunks.push(chunk)
      }
      raw=length>MAX_BODY?' '.repeat(MAX_BODY+1):Buffer.concat(chunks).toString('utf8')
    }
    const headers=new Headers()
    for(const k of ['authorization','content-type','content-length']){
      const v=req.headers[k]
      if(typeof v==='string') headers.set(k,v)
    }
    const method=req.method??'GET'
    reply=await handleGameRequest(new Request('http://localhost/api/game',{method,headers,
      body:method==='GET' || method==='HEAD'?undefined:raw}))
  }catch{reply=jsonReply(400,{error:'İstek okunamadı.'})}
  res.statusCode=reply.status
  reply.headers.forEach((v,k)=>res.setHeader(k,v))
  res.end(await reply.text())
}
