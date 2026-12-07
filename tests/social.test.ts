import {beforeAll,afterAll,test,expect} from 'vitest'
import type {PGlite} from '@electric-sql/pglite'
// @ts-expect-error The fixture runs as plain ESM in Playwright and Node.
import {testDatabase} from './support/database.mjs'
import {validPushUrl} from '../server/deliverPush'
let pg:PGlite,ids:string[]
const room='20000000-0000-4000-8000-000000000001'
beforeAll(async()=>{
  ;({pg,ids}=await testDatabase())
  await pg.query("insert into pis_rooms(id,code,state,version) values ($1,'123456','{}',1)",[room])
  await pg.query('insert into pis_seats(room_id,user_id) values ($1,$2),($1,$3)',[room,ids[0],ids[1]])
},60000)
afterAll(async()=>{await pg?.close()})
async function act<T>(id:string,sql:string,args:unknown[]=[]){
  return pg.transaction(async tx=>{
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[id])
    return tx.query<T>(sql,args)
  })
}
test('ses sinyali sadece hedef oda üyesine görünür',async()=>{
  await act(ids[1],"insert into pis_voice(room_id,recipient,packet) values ($1,$2,'{}')",[room,ids[0]])
  expect((await act(ids[0],'select id from pis_voice')).rows).toHaveLength(1)
  for(const id of [ids[1],ids[2],ids[5]])expect((await act(id,'select id from pis_voice')).rows).toHaveLength(0)
  await expect(act(ids[2],"insert into pis_voice(room_id,recipient,packet) values ($1,$2,'{}')",[room,ids[0]])).rejects.toThrow()
  await expect(act(ids[1],"insert into pis_voice(room_id,recipient,packet) values ($1,$2,'{}')",[room,ids[2]])).rejects.toThrow()
})
test('odadaki hazır mesajlar için 10 saniyede en fazla üç gönderim',async()=>{
  const p=(await act<{id:string}>(ids[1],'select id from pis_phrases limit 1')).rows[0]
  const send=()=>act(ids[1],'insert into pis_bubbles(room_id,phrase_id) values ($1,$2)',[room,p.id])
  for(let i=0;i<3;i++)await send()
  await expect(send()).rejects.toThrow('bekle')
  expect((await act(ids[2],'select * from pis_bubbles')).rows).toHaveLength(0)
})
test('mesaj düzenleme yöneticide; altıncı hesap kulüp metinlerini göremez',async()=>{
  await act(ids[0],"insert into pis_phrases(body) values ('Yeni kutlama')")
  await expect(act(ids[1],"insert into pis_phrases(body) values ('Özel deneme')")).rejects.toThrow()
  expect((await act(ids[5],'select id from pis_phrases')).rows).toHaveLength(0)
})
test('doğum günü mesajının açılış gününü veritabanı belirler',async()=>{
  await pg.query("update pis_members set birthday=((now() at time zone 'Europe/Nicosia')::date + 1) where user_id=$1",[ids[1]])
  await act(ids[0],"insert into pis_birthdays(sender,recipient,body) values ($1,$2,'İyi ki doğdun!')",[ids[0],ids[1]])
  expect((await act(ids[1],'select body from pis_birthdays')).rows).toHaveLength(0)
  expect((await act(ids[0],'select body from pis_birthdays')).rows).toHaveLength(1)
  await pg.query("update pis_birthdays set opens_on=(now() at time zone 'Europe/Nicosia')::date")
  expect((await act(ids[1],'select body from pis_birthdays')).rows).toHaveLength(1)
  expect((await act(ids[2],'select body from pis_birthdays')).rows).toHaveLength(0)
})
test('push aboneliğine yalnızca sunucu erişir ve cihaz hesabı sabittir',async()=>{
  await expect(act(ids[0],'select * from pis_push')).rejects.toThrow()
  const save=(id:string,url:string)=>pg.query("select pis_save_push($1,$2,'{}')",[id,url])
  const endpoint='https://web.push.apple.com/fixture'
  await save(ids[0],endpoint)
  await expect(save(ids[1],endpoint)).rejects.toThrow()
  await expect(act(ids[1],"select pis_save_push($1,$2,'{}')",[ids[1],endpoint])).rejects.toThrow()
  await expect(save(ids[5],endpoint+'6')).rejects.toThrow()
})
test('push yalnızca desteklenen HTTPS cihaz uçlarına gönderilir',()=>{
  expect(validPushUrl('https://web.push.apple.com/device')).toBe(true)
  expect(validPushUrl('https://fcm.googleapis.com/fcm/send/example')).toBe(true)
  for(const url of ['http://web.push.apple.com/device','https://localhost/device','https://example.com/device','https://web.push.apple.com:1234/device'])expect(validPushUrl(url)).toBe(false)
})

