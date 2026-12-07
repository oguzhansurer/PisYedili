// Loopback-only test fixture for Playwright. No deployment route imports this module.
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {testDatabase} from './database.mjs'

const {pg,ids}=await testDatabase()
const port=55321,base='http://127.0.0.1:'+port,service='local-service-test-only'
const sessions=new Map()
const profiles=ids.map((id,i)=>({
  id,email:'oyuncu'+(i+1)+'@example.test',aud:'authenticated',role:'authenticated',
  app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[],
  created_at:'2025-01-01T00:00:00Z',updated_at:'2025-01-01T00:00:00Z',email_confirmed_at:'2025-01-01T00:00:00Z'
}))
function login(user){
  const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
  const ts=Math.floor(Date.now()/1000)
  const access_token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:user.id,exp:ts+3600,iat:ts,aud:'authenticated',role:'authenticated',iss:base+'/auth/v1',session_id:crypto.randomUUID()})+'.'+randomBytes(32).toString('base64url')
  const refresh_token=randomBytes(32).toString('hex')
  sessions.set(access_token,user);sessions.set(refresh_token,user)
  return {access_token,refresh_token,expires_in:3600,expires_at:ts+3600,token_type:'bearer',user}
}
const rpcs={
  pis_context:['p_actor','p_op','p_join_code'],
  pis_commit:['p_actor','p_op','p_fingerprint','p_action','p_room','p_version','p_code','p_state','p_extra'],
  pis_rankings:['p_actor','p_period','p_day']
}
const server=createServer(async(req,res)=>{
  const origin=req.headers.origin
  if(origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)){res.writeHead(403);res.end();return}
  res.setHeader('Access-Control-Allow-Origin',origin??base)
  res.setHeader('Access-Control-Allow-Headers','authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, accept-profile, content-profile, range')
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS')
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
  if(req.method==='OPTIONS'){send(200,{});return}
  try{
    const url=new URL(req.url,base), path=url.pathname
    const token=(req.headers.authorization??'').replace(/^Bearer /i,'')
    if(path==='/health'){send(200,{ready:true});return}
    let raw=''
    for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4*1024*1024){send(413,{});return}}
    const body=raw?JSON.parse(raw):{}
    if(path==='/auth/v1/token'){
      const user=url.searchParams.get('grant_type')==='refresh_token'?sessions.get(body.refresh_token):
        body.password==='ClubTestOnly2026!' && profiles.find(u=>u.email===body.email)
      if(!user){send(400,{error:'invalid_grant',error_description:'Test oturumu geçersiz.'});return}
      send(200,login(user));return
    }
    if(path==='/auth/v1/user'){const u=sessions.get(token);send(u?200:401,u??{error:'invalid_token'});return}
    if(path==='/auth/v1/logout'){sessions.delete(token);send(200,{});return}
    if(token!==service){send(403,{message:'Test sunucusunda bu uç nokta kapalı.'});return}
    if(path==='/rest/v1/pis_members' && req.method==='GET'){
      const id=url.searchParams.get('user_id')?.replace(/^eq\./,'')
      const {rows}=await pg.query('select * from public.pis_members where user_id=$1 and enabled',[id])
      send(200,req.headers.accept?.includes('object')?rows[0]??null:rows);return
    }
    const route=path.split('/').pop()
    if(path.startsWith('/rest/v1/rpc/') && Object.hasOwn(rpcs,route)){
      const args=rpcs[route].map(k=>body[k]??null)
      const placeholders=args.map((_,i)=>'$'+(i+1)).join(',')
      const {rows}=await pg.query('select * from public.'+route+'('+placeholders+')',args)
      send(200,route==='pis_rankings'?rows:rows[0]?.[route]??null);return
    }
    send(404,{message:'Bu işlem test adaptöründe tanımlı değil.'})
  }catch(error){send(400,{message:error.message,code:error.code})}
})
server.listen(port,'127.0.0.1',()=>console.log('Yerel PostgreSQL test servisi hazır '+base))
process.once('SIGINT',()=>server.close(()=>pg.close()))
