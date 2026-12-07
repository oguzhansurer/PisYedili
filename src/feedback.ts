export type Prefs = { sound:boolean; motion:boolean; vibration:boolean; fast:boolean }
export const initialPrefs:Prefs={sound:true,motion:true,vibration:false,fast:false}
type Cue='deal'|'draw'|'play'|'seven'|'series'|'joker'|'suit'|'reverse'|'skip'|'empty'|'refill'|'chain'|'turn'|'win'|'lose'
const patterns:Record<Cue,number[]>={deal:[270,330,390],draw:[270,200],play:[260,360],seven:[330,495],series:[330,495,660],joker:[235,370,558],suit:[480,600],reverse:[580,410],skip:[280,190],empty:[145],refill:[130,205,390],chain:[260,348,440],turn:[650],win:[392,494,587,784],lose:[370,294,220]}
let audio:AudioContext|undefined
export function unlockSound(){try{const C=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(C&&!audio)audio=new C();if(audio?.state==='suspended')void audio.resume().catch(()=>{})}catch{/* Audio is optional. */}}
export function feedback(cue:Cue,prefs:Prefs){
  if(prefs.vibration&&typeof navigator.vibrate==='function')navigator.vibrate(cue==='refill'?[35,45,65]:18)
  if(!prefs.sound||audio?.state!=='running')return
  for(const [i,hz] of patterns[cue].entries()){
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*.088
    osc.type=cue==='refill'?'triangle':'sine';osc.frequency.setValueAtTime(hz,t);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.035,t+.008);gain.gain.exponentialRampToValueAtTime(.0001,t+.13)
    osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.15);osc.onended=()=>{osc.disconnect();gain.disconnect()}
  }
}
