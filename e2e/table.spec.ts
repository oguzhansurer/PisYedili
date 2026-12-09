import {test,expect,devices,type BrowserContext,type Page,type Response} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import type {Snapshot} from '../src/uiTypes'

const origin='http://127.0.0.1:5178'
type Player={page:Page;token:string}
type Body=Record<string,unknown>
function isAction(response:Response, action:string) {
  return response.url()===origin+'/api/game' && response.request().method()==='POST' &&
    response.request().postDataJSON()?.action===action
}
async function login(page:Page,slot:number):Promise<Player> {
  await page.goto(origin)
  await page.getByRole('button',{name:/Masaya giriş/}).click()
  await page.getByLabel('E-posta').fill('oyuncu'+slot+'@example.test')
  await page.getByLabel('Parola').fill('ClubTestOnly2026!')
  const tokenResponse=page.waitForResponse(r=>r.url().includes('/auth/v1/token?')&&r.request().method()==='POST')
  const firstSnapshot=page.waitForResponse(r=>isAction(r,'snapshot'))
  await page.getByRole('button',{name:'Giriş yap',exact:true}).click()
  const token=String((await (await tokenResponse).json()).access_token)
  expect((await firstSnapshot).status()).toBe(slot===6?403:200)
  return {page,token}
}
async function api(player:Player,body:Body) {
  return player.page.evaluate(async({token,body})=>{
    const response=await fetch('/api/game',{method:'POST',headers:{
      Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
    return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control')}
  },{token:player.token,body})
}
async function read(player:Player):Promise<Snapshot> {
  const res=await api(player,{action:'snapshot'});expect(res.status).toBe(200)
  return res.data as Snapshot
}
async function press(page:Page,action:string,label:RegExp) {
  const result=page.waitForResponse(r=>isAction(r,action))
  await page.getByRole('button',{name:label}).click()
  const response=await result
  expect(response.status()).toBe(200)
  return await response.json() as Snapshot
}

test('beş yalıtılmış oturum aynı masada oynar, tekrarlar ve yeniden bağlanma el bilgisini korur',async({browser,browserName})=>{
  const contexts:BrowserContext[]=[],players:Player[]=[]
  try {
    for(let slot=1;slot<=6;slot++){
      const descriptor=browserName==='webkit'?devices['iPhone 13']:devices['Pixel 7']
      const context=await browser.newContext({...descriptor,viewport:{width:844,height:390},locale:'tr-TR',reducedMotion:'reduce'})
      contexts.push(context)
      const player=await login(await context.newPage(),slot)
      if(slot===6){
        const denied=await api(player,{action:'snapshot'})
        expect(denied.status).toBe(403);expect(Object.keys(denied.data)).toEqual(['error'])
      } else players.push(player)
    }
    const [host]=players
    const {room}=await press(host.page,'create',/^Masa kur/)
    const code=room!.code
    expect(code).toMatch(/^\d{6}$/)
    for(const player of players.slice(1)){
      await player.page.getByRole('button',{name:'Kodla katıl'}).click()
      await player.page.getByLabel('Altı haneli oda kodu').fill(code)
      await press(player.page,'join',/^Masaya katıl$/)
      await press(player.page,'ready',/^Hazırım$/)
    }
    await host.page.reload()
    await expect(host.page.getByRole('heading',{name:'Masadakiler · 5/5'})).toBeVisible()
    await press(host.page,'start',/^Kartları dağıt$/)
    const views=await Promise.all(players.map(read))
    const allCards=views.flatMap(v=>v.room!.game!.hand.map(c=>c.id))
    expect(new Set(allCards).size).toBe(allCards.length)
    for(const v of views){
      const g=v.room!.game!
      expect(g.hand.length).toBeGreaterThanOrEqual(7);expect(g.deckCount+allCards.length+1).toBe(106);expect(g.players).toHaveLength(5)
      expect(g).not.toHaveProperty('stock');expect(g).not.toHaveProperty('hands');expect(g).not.toHaveProperty('revealedHands')
      const privateResponse=JSON.stringify(v),own=new Set(g.hand.map(c=>c.id))
      for(const id of allCards.filter(id=>!own.has(id)))expect(privateResponse).not.toContain(id)
    }
    const viewer=players[2],before=views[2].room!.game!.hand.map(c=>c.id)
    await viewer.page.context().setOffline(true)
    await expect(viewer.page.getByText(/İnternet bağlantısı kesildi/)).toBeVisible()
    await viewer.page.context().setOffline(false)
    const restored=viewer.page.waitForResponse(r=>isAction(r,'snapshot')&&r.status()===200)
    await viewer.page.reload();await restored
    expect((await read(viewer)).room!.game!.hand.map(c=>c.id)).toEqual(before)

    const loaded=host.page.waitForResponse(r=>isAction(r,'snapshot')&&r.status()===200)
    await host.page.reload();await loaded
    const table=host.page.locator('.game-frame')
    await expect(table.locator('.seat')).toHaveCount(4)
    await expect(table.locator('.hand-bar .player-name')).toHaveText(views[0].me.nickname)
    const portrait = await browser.newContext({
      ...devices['iPhone 13'], viewport: {width:390,height:844}, locale:'tr-TR',
      storageState: await host.page.context().storageState()
    })
    contexts.push(portrait)
    const portraitPage = await portrait.newPage()
    await portraitPage.goto(origin)
    await expect(portraitPage.getByText('Oynamak için telefonunu yatay çevir')).toBeVisible()
    await expect(table.locator('.hand')).toBeVisible()
    const activeIndex=views.findIndex(v=>v.me.id===views[0].room!.game!.turn)
    const active=players[activeIndex]
    if(active!==host)await active.page.reload()
    const activeTable=active.page.locator('.game-frame')
    const game=views[activeIndex].room!.game!
    const names=game.players.map(p=>views.find(v=>v.me.id===p.id)!.me.nickname)
    const mySeat=names.indexOf(views[activeIndex].me.nickname)
    const positions=[]
    for(let i=0;i<4;i++){
      const opponent=activeTable.locator('.seat-'+i)
      await expect(opponent.locator('.player-name')).toHaveText(names[(mySeat+i+1)%5])
      const bounds=await opponent.boundingBox()
      expect(bounds).toBeTruthy()
      positions.push(bounds!.x+bounds!.width/2)
    }
    expect(positions).toEqual([...positions].sort((a,b)=>b-a))
    const response=active.page.waitForResponse(r=>isAction(r,'move'))
    if(game.legal.play.length){
      const c=game.hand.find(card=>card.id===game.legal.play[0])!
      const button=activeTable.locator('.hand-card').nth(game.hand.findIndex(card=>card.id===c.id))
      await button.tap()
      if(game.rules.cards[c.rank].chooseSuit)await active.page.getByRole('button',{name:'♠ Maça',exact:true}).click()
    } else await activeTable.locator('.draw-pile').tap()
    const played=await response
    expect(played.status()).toBe(200)
    const payload=played.request().postDataJSON()
    const playedView=await played.json() as Snapshot
    const duplicate=await api(active,payload)
    expect(duplicate.status).toBe(200);expect(duplicate.cache).toContain('no-store')
    expect(duplicate.data.room.version).toBe(playedView.room!.version)
    expect(duplicate.data.room.game.hand).toEqual(playedView.room!.game!.hand)
    const old=await api(active,{...payload,operationId:randomUUID()})
    expect(old.status).toBe(409)
    const everyone=await Promise.all(players.map(read))
    expect(new Set(everyone.map(v=>v.room!.version)).size).toBe(1)
    expect(new Set(everyone.map(v=>v.room!.game!.top.id)).size).toBe(1)
    let dragged=false
    for(let attempt=0;attempt<80&&!dragged;attempt++){
      const state=(await read(host)).room!.game!
      const seat=views.findIndex(view=>view.me.id===state.turn),current=players[seat]
      await current.page.reload()
      const field=current.page.locator('.game-frame')
      await expect(field.locator('.hand')).toBeVisible()
      const view=(await read(current)).room!.game!
      const finished=current.page.waitForResponse(r=>isAction(r,'move'))
      if(view.legal.play.length){
        const i=view.hand.findIndex(c=>c.id===view.legal.play[0])
        const from=field.locator('.hand-card').nth(i), to=field.locator('.piles')
        await from.scrollIntoViewIfNeeded()
        if(browserName==='chromium'){
          const touch=await current.page.context().newCDPSession(current.page)
          const start=await from.boundingBox(),end=await to.boundingBox()
          if(!start||!end)throw new Error('Kart veya açık deste görünmüyor.')
          const x=start.x+start.width/2,y=start.y+start.height/2
          await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
          for(let step=1;step<=5;step++){
            await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
              x:x+(end.x+end.width/2-x)*step/5,y:y+(end.y+end.height/2-y)*step/5}]})
          }
          await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
          await touch.detach()
        } else await from.dragTo(to)
        if(view.rules.cards[view.hand[i].rank].chooseSuit)
          await current.page.getByRole('button',{name:'♠ Maça',exact:true}).click()
        dragged=true
      }else if(view.legal.draw)await field.locator('.draw-pile').tap()
      else await field.getByRole('button',{name:'Pas geç'}).tap()
      expect((await finished).status()).toBe(200)
    }
    expect(dragged).toBe(true)
  } finally {
    for(const player of [...players].reverse()){
      const snapshot=await api(player,{action:'snapshot'}).catch(()=>null)
      const room=snapshot?.data?.room
      if(room)await api(player,{action:'leave',operationId:randomUUID(),roomId:room.id,version:room.version}).catch(()=>null)
    }
    await Promise.all(contexts.map(c=>c.close()))
  }
})
