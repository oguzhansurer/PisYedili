import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
await mkdir('public/icons',{recursive:true})
for(const [size,name] of [[180,'apple-touch-icon'],[192,'icon-192'],[512,'icon-512'],[512,'maskable-512']]){
  const margin=name==='maskable-512'?64:0
  await sharp('public/mark.svg',{density:600}).resize(size-2*margin,size-2*margin)
    .extend({top:margin,bottom:margin,left:margin,right:margin,background:'#080808'})
    .flatten({background:'#080808'}).png().toFile('public/icons/'+name+'.png')
}
