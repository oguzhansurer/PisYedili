import {test,expect} from '@playwright/test'

test.use({baseURL:'http://127.0.0.1:5179'})

test('iPhone kurulum rehberi, manifest ve gerçek PNG ikon boyutları',async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:/iPhone’a yükle/}).click()
  await expect(page.getByRole('heading',{name:'Ana Ekrana Ekle'})).toBeVisible()
  await expect(page.getByText(/Safari araç çubuğundaki/)).toBeVisible()
  await page.getByRole('button',{name:'Kapat'}).click()
  const metadata=await page.evaluate(async()=>{
    const url=document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href
    const manifest=await (await fetch(url)).json()
    const icons=await Promise.all(manifest.icons.map(async(icon:{src:string;sizes:string})=>{
      const image=new Image();image.src=icon.src;await image.decode()
      return [icon.sizes,image.naturalWidth+'x'+image.naturalHeight]
    }))
    return {manifest,icons,viewport:document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
      apple:document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href}
  })
  expect(metadata.manifest).toMatchObject({start_url:'/',scope:'/',display:'standalone',lang:'tr',short_name:'Pis 7'})
  expect(metadata.manifest.icons.some((i:{purpose?:string})=>i.purpose==='maskable')).toBe(true)
  expect(metadata.icons).toEqual(expect.arrayContaining([['192x192','192x192'],['512x512','512x512'],['180x180','180x180']]))
  expect(metadata.apple).toContain('apple-touch-icon');expect(metadata.viewport).toContain('viewport-fit=cover')
})

test('üretim servis çalışanı genel kabuğu çevrimdışı açar ve özel istekleri önbelleklemez',async({page,context})=>{
  await page.goto('/')
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await page.reload()
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
  const keys=await page.evaluate(async()=>{
    await fetch('/api/game',{method:'POST',headers:{Authorization:'Bearer fixture-non-member'},body:'{}'})
    await fetch('/not-a-shell-asset',{headers:{Authorization:'Bearer fixture-non-member'}})
    const result:string[]=[]
    for(const name of await caches.keys()){
      if(!name.startsWith('pis7-'))continue
      const cache=await caches.open(name)
      for(const req of await cache.keys())result.push(new URL(req.url).pathname)
    }
    return result
  })
  expect(keys).toContain('/index.html');expect(keys).toContain('/manifest.webmanifest')
  expect(keys).not.toContain('/api/game');expect(keys).not.toContain('/not-a-shell-asset')
  await context.setOffline(true)
  await page.reload({waitUntil:'domcontentloaded'})
  await expect(page.getByRole('heading',{name:/Dostluk/})).toBeVisible()
  await expect(page.getByText(/İnternet bağlantısı kesildi/)).toBeVisible()
  await page.getByRole('button',{name:/Masaya giriş/}).click()
  await expect(page.getByRole('button',{name:'Giriş yap',exact:true})).toBeDisabled()
  await context.setOffline(false)
  await expect(page.getByRole('button',{name:'Giriş yap',exact:true})).toBeEnabled()
})

