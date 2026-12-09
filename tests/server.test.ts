import {afterAll,beforeAll,describe,expect,it} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {testDatabase} from './support/database.mjs'
import {execute,handleGameRequest} from '../server/http'
import type {Input} from '../server/rooms'
import type {Game} from '../game/engine'

describe('beş oturum ve PostgreSQL',()=>{
  let pg:Awaited<ReturnType<typeof testDatabase>>['pg'], ids:string[], db:SupabaseClient, roomId:string
  const command=(id:string,input:Input)=>execute(db,id,{operationId:crypto.randomUUID(),...input})
  const snapshot=(id:string)=>execute(db,id,{action:'snapshot'})
  const room=async(id:string)=>(await snapshot(id)).room!
  const change=async(id:string,patch:Input)=>{
    const r=await room(id)
    return command(id,{roomId:r.id,version:r.version,...patch})
  }
  beforeAll(async()=>{
    ;({pg,ids}=await testDatabase())
    const params:Record<string,string[]>={pis_context:['p_actor','p_op','p_join_code'],pis_commit:['p_actor','p_op','p_fingerprint','p_action','p_room','p_version','p_code','p_state','p_extra'],pis_rankings:['p_actor','p_period','p_day']}
    db={rpc:async(fn:string,args:Record<string,unknown>)=>{
      try{
        const values=params[fn].map(k=>args[k])
        const q=await pg.query('select * from public.'+fn+'('+values.map((_,i)=>'$'+(i+1)).join(',')+')',values)
        return {data:fn==='pis_rankings'?q.rows:q.rows[0][fn],error:null}
      }catch(error){return {data:null,error}}
    }} as unknown as SupabaseClient
  },60000)
  afterAll(()=>pg?.close())
  it('altıncı hesap ve oturumsuz istek reddedilir',async()=>{
    await expect(snapshot(ids[5])).rejects.toMatchObject({status:403})
    const r=await handleGameRequest(new Request('http://localhost/api/game',{method:'POST'}))
    expect(r.status).toBe(401);expect(r.headers.get('cache-control')).toContain('no-store')
  })
  it('beş üye aynı masada yalnızca kendi kartlarını görür',async()=>{
    const made=await command(ids[0],{action:'create'})
    roomId=made.room!.id
    await Promise.all(ids.slice(1,5).map(id=>command(id,{action:'join',code:made.room!.code})))
    for(const id of ids.slice(1,5)) await change(id,{action:'ready',ready:true})
    await change(ids[0],{action:'start'})
    const views=await Promise.all(ids.slice(0,5).map(room))
    const cards=views.flatMap(v=>v.game!.hand.map(c=>c.id))
    expect(new Set(cards).size).toBe(cards.length)
    views.forEach((v,i)=>{
      expect(v.game!.hand.length).toBeGreaterThanOrEqual(7)
      expect(v.game!.deckCount+cards.length+1).toBe(106)
      for(const c of views[(i+1)%5].game!.hand) expect(JSON.stringify(v)).not.toContain(c.id)
      expect(v.game).not.toHaveProperty('stock')
      expect(v.game).not.toHaveProperty('hands')
    })
  })
  it('eşzamanlı hamlelerden biri işlenir ve tekrar puanlanmaz',async()=>{
    const actor=(await room(ids[0])).game!.turn
    const start=await room(actor)
    const id=start.game!.legal.play[0],card=start.game!.hand.find(c=>c.id===id)
    const move=card?{type:'play',cardId:id,...(card.rank==='J'?{suit:'clubs'}:{})}:{type:'draw'}
    const a={action:'move',roomId,version:start.version,operationId:crypto.randomUUID(),move}
    const b={...a,operationId:crypto.randomUUID()}
    const results=await Promise.allSettled([execute(db,actor,a),execute(db,actor,b)])
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1)
    const used=results[0].status==='fulfilled'?a:b
    const after=await execute(db,actor,used)
    expect(after.room!.version).toBe(start.version+1)
    expect(after.room!.game!.version).toBe(start.game!.version+1)
    await expect(execute(db,actor,{...used,move:{type:'pass'}})).rejects.toMatchObject({status:409})
    expect((await room(actor)).game!.hand).toEqual(after.room!.game!.hand)
  })
  it('RLS kimliğe özel sinyalleri sınırlar ve özel tabloları kapatır',async()=>{
    await pg.exec('set role authenticated')
    try {
      await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[0]])
      expect((await pg.query('select user_id from public.pis_signals')).rows).toEqual([{user_id:ids[0]}])
      for(const n of ['pis_rooms','pis_members','pis_seats','pis_matches','pis_notices','pis_operations'])
        await expect(pg.query('select * from public.'+n)).rejects.toThrow(/permission denied/)
      const q=await pg.query("select has_function_privilege(current_user,'public.pis_commit(uuid,uuid,text,text,uuid,integer,text,jsonb,jsonb)','execute') as allowed")
      expect(q.rows[0].allowed).toBe(false)
    }finally{await pg.exec('reset role')}
  })
  it('askıya alma erişimi keser ve maç kaldığı yerden açılabilir',async()=>{
    const before=await room(ids[3])
    await command(ids[0],{action:'admin',targetId:ids[3],patch:{enabled:false}})
    await expect(snapshot(ids[3])).rejects.toMatchObject({status:403})
    expect((await room(ids[0])).status).toBe('paused')
    await expect(change(ids[0],{action:'resume'})).rejects.toMatchObject({status:403})
    await pg.query("insert into storage.objects(bucket_id,name) values('pis-avatars',$1)",[ids[0]+'/photo.webp'])
    await pg.exec('set role authenticated')
    try {
      await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[3]])
      expect((await pg.query('select * from storage.objects')).rows).toHaveLength(0)
      expect((await pg.query('select * from public.pis_signals')).rows).toHaveLength(0)
    }finally{await pg.exec('reset role')}
    await command(ids[0],{action:'admin',targetId:ids[3],patch:{enabled:true}})
    expect((await room(ids[3])).game!.hand).toEqual(before.game!.hand)
    await change(ids[0],{action:'resume'})
  })
  it('maç bitişi, puan ve arşiv tek işlemde kaydedilir',async()=>{
    const q=await pg.query('select state from public.pis_rooms where id=$1',[roomId])
    const s=q.rows[0].state,g:Game=s.game,actor=g.turn
    const last={...g.hands[actor][0],rank:'2' as const,suit:'clubs' as const}
    g.hands[actor]=[last];g.activeSuit='clubs';g.pending=null;g.extra=null
    await pg.query('update public.pis_rooms set state=$2 where id=$1',[roomId,s])
    await change(actor,{action:'move',move:{type:'play',cardId:last.id}})
    let active=await room(actor),lastInput:Input|undefined
    while(active.game!.phase==='scoring'){
      lastInput={action:'move',operationId:crypto.randomUUID(),roomId,version:active.version,move:{type:'settle'}}
      active=(await execute(db,actor,lastInput)).room!
    }
    expect(active.status).toBe('finished')
    if(lastInput) await execute(db,actor,lastInput)
    expect((await pg.query('select id from public.pis_matches')).rows).toHaveLength(1)
    const rankings=await execute(db,actor,{action:'stats',period:'week'})
    expect((rankings.stats as {id:string;wins:number}[]).find(x=>x.id===actor)?.wins).toBe(1)
  })
  it('oda sahibinin ayrılmasında koltuk devrolur',async()=>{
    await change(ids[0],{action:'leave'})
    expect((await snapshot(ids[0])).room).toBeNull()
    const remaining=await room(ids[1])
    expect(remaining.hostId).toBe(remaining.players[0].id)
    expect(remaining.players).toHaveLength(4)
  })
})
