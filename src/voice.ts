import type { SupabaseClient } from '@supabase/supabase-js'

interface Packet { kind: 'hello'|'ready'|'offer'|'answer'|'bye'; session: string; to?: string; sdp?: string }
interface Peer { session: string; pc: RTCPeerConnection; audio: HTMLAudioElement }
export interface VoiceStatus { id: string; connected: boolean; speaking: boolean; muted: boolean }
export async function connectVoice(db: SupabaseClient, room: string, me: string, members: string[],
    update: (state: VoiceStatus[]) => void, warn: (s: string) => void, onClosed: () => void) {
  const others = members.filter(id => id !== me)
  if (!others.length) throw Error('Ses için bir arkadaşının masaya katılmasını bekle.')
  if (!navigator.mediaDevices || !window.RTCPeerConnection) throw Error('Tarayıcı sesli sohbeti desteklemiyor.')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: {echoCancellation:true,noiseSuppression:true}, video:false })
  const peers = new Map<string,Peer>()
  const session = crypto.randomUUID()
  let closed = false
  let meter: AudioContext | undefined
  try {
    meter = new AudioContext()
    void meter.resume().catch(() => undefined)
  } catch { /* Speaking detection is optional. */ }
  const analysers = new Map<string,AnalyserNode>()
  const allowed = new Set(others)
  const send = async (id:string, packet:Omit<Packet,'session'>) => {
    const {error} = await db.from('pis_voice').insert({room_id:room,recipient:id,packet:{...packet,session}})
    if (error && !closed) throw Error('Ses sinyali iletilemedi.')
  }
  function report() {
    if (closed) return
    update(Array.from(peers, ([id,p]) => {
      const analyser = analysers.get(id)
      let speaking = false
      if (analyser) {
        const samples = new Uint8Array(analyser.fftSize)
        analyser.getByteTimeDomainData(samples)
        speaking = samples.some(value => Math.abs(value-128)>12)
      }
      return {id, speaking, muted:p.audio.muted, connected:p.pc.connectionState==='connected'}
    }))
  }
  function remove(id:string) {
    const peer=peers.get(id)
    if (!peer) return
    peers.delete(id)
    peer.pc.onconnectionstatechange=null
    peer.pc.close()
    peer.audio.pause()
    peer.audio.srcObject=null
    analysers.get(id)?.disconnect()
    analysers.delete(id)
    report()
  }
  function peerFor(id:string, remote:string) {
    const previous=peers.get(id)
    if (previous?.session===remote) return previous
    remove(id)
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
    const audio=document.createElement('audio')
    audio.autoplay=true
    audio.setAttribute('playsinline','')
    const peer={pc,audio,session:remote}
    peers.set(id,peer)
    for (const track of stream.getAudioTracks()) pc.addTrack(track,stream)
    pc.ontrack=event=>{
      const incoming=event.streams[0] || new MediaStream([event.track])
      audio.srcObject=incoming
      void audio.play().catch(()=>warn('Sesi başlatmak için ses panelinden tekrar bağlan.'))
      if (meter) {
        const analyser=meter.createAnalyser()
        analyser.fftSize=256
        meter.createMediaStreamSource(incoming).connect(analyser)
        analysers.set(id,analyser)
      }
    }
    pc.onconnectionstatechange=()=>{
      if (pc.connectionState==='failed') {remove(id);warn('Ses bağlantısı kurulamadı. Yeniden bağlanabilir veya oyuna sessiz devam edebilirsin.')}
      else report()
    }
    return peer
  }
  async function describe(pc:RTCPeerConnection) {
    if (pc.iceGatheringState!=='complete') await new Promise<void>(resolve=>{
      const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve()}
      const changed=()=>{if(pc.iceGatheringState==='complete') finish()}
      const timer=setTimeout(finish,4500)
      pc.addEventListener('icegatheringstatechange',changed)
    })
    return pc.localDescription?.sdp
  }
  async function receive(id:string,p:Packet) {
    if (closed || !allowed.has(id) || !p?.session || (p.to && p.to!==session)) return
    if(p.kind==='bye'){if(peers.get(id)?.session===p.session) remove(id);return}
    if(p.kind==='hello'){
      if(me>id) {await send(id,{kind:'ready',to:p.session});return}
    }
    if(p.kind==='ready' && me>id) return
    if(p.kind==='answer' && peers.get(id)?.session!==p.session) return
    const {pc}=peerFor(id,p.session)
    if(p.kind==='hello'||p.kind==='ready'){
      if(pc.signalingState!=='stable' || pc.localDescription) return
      await pc.setLocalDescription(await pc.createOffer())
      const sdp=await describe(pc)
      if(!closed && sdp) await send(id,{kind:'offer',to:p.session,sdp})
    }else if(p.kind==='offer' && me>id && p.sdp){
      await pc.setRemoteDescription({type:'offer',sdp:p.sdp})
      await pc.setLocalDescription(await pc.createAnswer())
      const sdp=await describe(pc)
      if(!closed && sdp) await send(id,{kind:'answer',to:p.session,sdp})
    }else if(p.kind==='answer' && pc.signalingState==='have-local-offer' && p.sdp){
      await pc.setRemoteDescription({type:'answer',sdp:p.sdp})
    }
  }
  const queues=new Map<string,Promise<void>>()
  const channel=db.channel('voice-'+room+'-'+session).on('postgres_changes',
    {event:'INSERT',schema:'public',table:'pis_voice',filter:'recipient=eq.'+me},event=>{
      const row=event.new
      if(row.room_id!==room || closed) return
      const next=(queues.get(row.sender) || Promise.resolve()).then(()=>receive(row.sender,row.packet))
        .catch(()=>{if(!closed) warn('Ses bağlantısı kesildi. Tekrar bağlanabilirsin.')})
      queues.set(row.sender,next)
    })
  const timer=setInterval(report,350)
  function close(){
    if(closed) return
    closed=true
    clearInterval(timer)
    stream.getTracks().forEach(t=>t.stop())
    for(const id of peers.keys()) remove(id)
    for(const id of others) void send(id,{kind:'bye'}).catch(()=>{})
    void db.removeChannel(channel)
    void meter?.close().catch(()=>{})
    update([])
    onClosed()
  }
  channel.subscribe(status=>{
    if(closed) return
    if(status==='SUBSCRIBED') for(const id of others) void send(id,{kind:'hello'}).catch(()=>warn('Ses sinyali iletilemedi.'))
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT') { warn('Ses kanalı açılamadı. Yeniden bağlanabilirsin.');close() }
  })
  return {close, mute(id:string){const p=peers.get(id);if(p){p.audio.muted=!p.audio.muted;report()}},
    setMic(enabled:boolean){stream.getAudioTracks().forEach(t=>{t.enabled=enabled})}}
}
