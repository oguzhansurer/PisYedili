import { createClient } from '@supabase/supabase-js'

// Operator tool. The service key stays in the process environment.
const [slotString,authId,expectedEmail]=process.argv.slice(2)
const slot=Number(slotString)
async function main(){
  if(!Number.isInteger(slot)||slot<1||slot>5||!authId||!/^[\da-f-]{36}$/i.test(authId)||!expectedEmail?.includes('@'))
    throw new Error('Kullanım: node --env-file=.env.local server/bind-member.mjs <1-5> <Auth UUID> <hesabın e-postası>')
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!url||!key) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli.')
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
  const auth=await client.auth.admin.getUserById(authId)
  if(auth.error||!auth.data.user||auth.data.user.email?.toLowerCase()!==expectedEmail.toLowerCase())
    throw new Error('Auth UUID ve doğrulanan e-posta aynı hesaba ait olmalı.')
  const read=await client.from('pis_members').select('slot,user_id,nickname').eq('slot',slot).single()
  if(read.error) throw new Error('Üye koltuğu okunamadı. Migration ve proje adresini kontrol et.')
  if(read.data.user_id===authId){console.log('Hesap bu koltuğa zaten bağlı.');return}
  if(read.data.user_id) throw new Error('Bu koltuk başka bir hesaba bağlı.')
  const result=await client.from('pis_members').update({user_id:authId}).eq('slot',slot).is('user_id',null).select('slot').maybeSingle()
  if(result.error||!result.data) throw new Error('Üye bağlanamadı. UUID tek bir koltuğa ait olabilir.')
  console.log(read.data.nickname+' hesabı '+slot+'. koltuğa bağlandı.')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
