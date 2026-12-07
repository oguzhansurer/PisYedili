import { defineConfig, loadEnv } from 'vite'
import type {Plugin} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import type {IncomingMessage,ServerResponse} from 'node:http'
type Handler=(req:IncomingMessage,res:ServerResponse)=>unknown
function localApi():Plugin {
  return {name:'pis7-local-api',configureServer(server){
    for(const name of ['game','push']){
      server.middlewares.use('/api/'+name,async(req,res)=>{
        try{
          const mod=await server.ssrLoadModule('/api/'+name+'.ts')
          await (mod.default as Handler)(req,res)
        }catch{res.statusCode=500;res.end('{"error":"Oyun sunucusu kullanılamıyor."}')}
      })
    }
  }}
}
export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'')
  for(const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','VITE_VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT']){
    if(env[key] && !process.env[key]) process.env[key]=env[key]
  }
  return {plugins:[react(),tailwind(),localApi()]}
})
