import {describe,expect,it,vi} from 'vitest'
import {applyMove,createGame,defaultRules,ranks,suits,validateRules,viewGame} from './engine'
import type {Card,Game,Rank,Suit} from './engine'

function card(rank:Rank,suit:Suit='hearts'):Card {
  return {id:crypto.randomUUID(),deckId:'fixture',rank,suit:rank==='JOKER'?null:suit}
}
function fixture(ids=['a','b','c'],rules?:unknown) {
  const g=createGame(ids,rules)
  g.discard=[card('4')];g.activeSuit='hearts';g.turn=ids[0]
  g.stock=Array.from({length:35},()=>card('2'))
  for(const id of ids) g.hands[id]=[card('5'),card('6')]
  return g
}
function run(g:Game,actor:string,type:string) {return applyMove(g,actor,{type})}
function play(g:Game,id:string,rank:Rank,suit?:Suit) {
  const c=g.hands[id].find(k=>k.rank===rank)!
  return applyMove(g,id,{type:'play',cardId:c.id,suit})
}
function score(g:Game) {
  while(g.phase==='scoring') g=run(JSON.parse(JSON.stringify(g)) as Game,g.ids[0],'settle')
  return g
}
function seededDeal(seed:number,deal:()=>Game) {
  const random=vi.spyOn(crypto,'getRandomValues').mockImplementation(buffer=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    if(buffer instanceof Uint32Array) buffer[0]=seed
    return buffer
  })
  try {return deal()} finally {random.mockRestore()}
}
describe('Sabit deste, erişim ve geçerli hamleler',()=>{
  it.each([2,3,4,5])('%i kişi için 106 bağımsız kart dağıtır',n=>{
    const ids=['a','b','c','d','e'].slice(0,n), g=createGame(ids)
    const all=[...Object.values(g.hands).flat(),...g.stock,...g.discard]
    expect(all.length).toBe(106)
    expect(all.filter(c=>c.rank==='JOKER')).toHaveLength(2)
    for(const rank of ranks.filter(r=>r!=='JOKER')) expect(all.filter(c=>c.rank===rank)).toHaveLength(8)
    expect(new Set(all.map(c=>c.id)).size).toBe(106)
    for(const id of ids) expect(g.hands[id].length).toBeGreaterThanOrEqual(7)
    expect(g.stock).toHaveLength(105-Object.values(g.hands).flat().length)
  })
  it('üye sayısını ve kimliklerini doğrular',()=>{
    for(const ids of [[],['a'],['a','b','c','d','e','f'],['a','a'],['constructor','a']])
      expect(()=>createGame(ids)).toThrow()
  })
  it('kapalı desteyi ve diğer elleri projeksiyondan çıkarır',()=>{
    const g=createGame(['a','b','c','d','e'])
    for(const id of g.ids) {
      const v=viewGame(g,id), wire=JSON.stringify(v)
      expect(v.hand).toEqual(g.hands[id]);expect(v.deckCount).toBe(g.stock.length)
      for(const c of [...g.stock,...g.ids.filter(i=>i!==id).flatMap(i=>g.hands[i])])
        expect(wire).not.toContain(c.id)
      v.hand.pop();expect(g.hands[id]).toHaveLength(v.hand.length+1)
    }
    expect(()=>viewGame(g,'outsider')).toThrow()
    expect(()=>run(g,'outsider','settle')).toThrow()
  })
  it('sıra, tür/değer ve sahiplik denetimlerini mutasyon olmadan yapar',()=>{
    const g=fixture(), wrong=card('3','clubs'), good=card('4','clubs')
    g.hands.a.push(wrong,good);g.hands.b.push(card('5','clubs'))
    for(const [id,c] of [['b',g.hands.b[0]],['a',wrong],['a',g.hands.b[0]]] as const)
      expect(()=>applyMove(g,id,{type:'play',cardId:c.id})).toThrow()
    expect(()=>run(g,'a','pass')).toThrow();expect(()=>run(g,'a','draw')).toThrow()
    const next=play(g,'a','4')
    expect(next.activeSuit).toBe('clubs');expect(next.turn).toBe('b');expect(g.turn).toBe('a')
    expect(next.version).toBe(g.version+1)
    for(const input of [null,{},[],{type:'invented'},{type:'play',cardId:123}])
      expect(()=>applyMove(g,'a',input)).toThrow()
  })
  it('dağıtımdan sonra ilk oyuncu uyumsuz çekerse başlangıç sırası ilerler',()=>{
    const g=seededDeal(2,()=>createGame(['a','b']))
    expect(g.hands.a).toHaveLength(8);expect(g.hands.b).toHaveLength(7)
    expect(g.turn).toBe('b');expect(viewGame(g,'b').legal.play.length).toBeGreaterThan(0)
  })
  it('otomatik çekilen vale elde kalır, tür seçimi ve etkisi oynandığında gerçekleşir',()=>{
    const g=fixture(),jack=card('J','clubs')
    g.hands.b=[card('9','clubs')];g.stock=[card('2'),jack]
    const n=play(g,'a','5')
    expect(n.turn).toBe('b');expect(n.stock).toHaveLength(1)
    expect(n.penalties).toHaveLength(0);expect(n.activeSuit).toBe('hearts')
    const own=viewGame(n,'b')
    expect(own.legal).toMatchObject({play:[jack.id],draw:false,pass:false,last:true})
    expect(JSON.stringify(viewGame(n,'a'))).not.toContain(jack.id)
    expect(()=>run(n,'b','draw')).toThrow()
    expect(()=>play(n,'b','J')).toThrow()
    expect(play(n,'b','J','diamonds').activeSuit).toBe('diamonds')
  })
  it('her oynayamayan oyuncu yalnız bir kart çeker ve oynayabilen oyuncuda durur',()=>{
    const g=fixture(),first=card('2','clubs'),second=card('3','spades')
    g.hands.b=[card('9','clubs')];g.hands.c=[card('8','spades')]
    g.stock=[card('K'),second,first]
    const n=play(g,'a','5')
    expect(n.hands.b.at(-1)).toEqual(first);expect(n.hands.c.at(-1)).toEqual(second)
    expect(n.turn).toBe('a');expect(n.stock).toHaveLength(1)
    expect(n.discard).toHaveLength(2);expect(n.version).toBe(g.version+1)
  })
  it('tüm çekişler uyumsuzsa deste boşalınca durur ve masasını paslarla kilitler',()=>{
    let g=fixture(['a','b'])
    g.hands.a=[card('4','clubs'),card('9','spades')];g.hands.b=[card('9','spades')]
    g.stock=Array.from({length:5},()=>card('2','hearts'))
    g=play(g,'a','4')
    expect(g.stock).toHaveLength(0);expect(g.hands.a).toHaveLength(3);expect(g.hands.b).toHaveLength(4)
    expect(g.turn).toBe('a');expect(viewGame(g,'a').legal.pass).toBe(true)
    g=run(run(g,'a','pass'),'b','pass')
    expect(g.phase).toBe('blocked')
  })
  it('kayıtlı eski turu tüm üyelere tutarlı gösterir ve çekilen kartı yalnız bir kez işler',()=>{
    const g=fixture(),joker=card('JOKER')
    g.hands.a=[card('3','clubs')];g.stock=[joker]
    const own=viewGame(g,'a'),other=viewGame(g,'b')
    expect(own.legal.play).toEqual([joker.id]);expect(own.deckCount).toBe(0)
    expect(other.players[0].count).toBe(2);expect(JSON.stringify(other)).not.toContain(joker.id)
    expect(g.stock).toHaveLength(1);expect(viewGame(g,'a')).toEqual(own)
    const n=run(g,'a','draw')
    expect(n.hands.a).toHaveLength(2);expect(n.penalties).toHaveLength(0);expect(n.turn).toBe('a')
    expect(()=>run(n,'a','draw')).toThrow()
    const played=applyMove(g,'a',{type:'play',cardId:joker.id})
    expect(played.discard.at(-1)).toEqual(joker);expect(played.hands.a).toHaveLength(1)
  })
})

describe('Özel kartlar ve normal oyun cezaları',()=>{
  it.each(suits)('vale %s seçer; seçim gelene kadar durum değişmez',suit=>{
    const g=fixture();g.hands.a=[card('J','clubs'),card('8')]
    g.hands.b=[card('3',suit),card('3',suits.find(s=>s!==suit)!)]
    expect(()=>play(g,'a','J')).toThrow()
    const n=play(g,'a','J',suit)
    expect(n.activeSuit).toBe(suit);expect(n.turn).toBe('b');expect(n.discard.at(-1)?.suit).toBe('clubs')
    expect(viewGame(n,'b').legal.play).toEqual([n.hands.b[0].id])
  })
  it('bitiren vale tür seçmeden oynanır',()=>{
    const g=fixture();g.hands.a=[card('J','clubs')]
    expect(play(g,'a','J').phase).toBe('scoring')
  })
  it.each([2,3,4,5])('%i kişide 10 yön değiştirir ve ek sıra atlatmaz',n=>{
    const ids=['a','b','c','d','e'].slice(0,n),g=fixture(ids)
    g.hands.a.unshift(card('10'));g.hands[ids[n-1]].unshift(card('10'))
    const step=play(g,'a','10')
    expect(step.direction).toBe(-1);expect(step.turn).toBe(ids[n-1])
    const again=play(step,step.turn,'10')
    expect(again.direction).toBe(1);expect(again.turn).toBe('a')
  })
  it('As ile hedef bir kart çeker, ek hamle aynı türle sınırlıdır ve sonraki kişiye geçilir',()=>{
    const g=fixture()
    g.hands.a=[card('A'),card('5'),card('A','clubs'),card('JOKER')]
    const n=play(g,'a','A')
    expect(n.turn).toBe('a');expect(n.hands.b.length).toBe(3)
    expect(viewGame(n,'a').legal.play).toEqual([g.hands.a[1].id])
    expect(play(n,'a','5').turn).toBe('c');expect(run(n,'a','pass').turn).toBe('c')
  })
  it('As ile ek 10 yön değiştirir; As hedefinin pası saklanır',()=>{
    const g=fixture()
    g.hands.a=[card('A'),card('10'),card('8')];g.stock=[]
    const n=play(play(g,'a','A'),'a','10')
    expect(n.turn).toBe('c');expect(n.skips.b).toBe(1);expect(n.forced.b).toBe(1)
    expect(play(n,'c','5').turn).toBe('a')
  })
  it('sekiz yedili ×8 rozet ve 24 kart oluşturur ve tahsilde sıfırlanır',()=>{
    let g=fixture(['a','b'])
    for(const id of g.ids) g.hands[id]=[...Array.from({length:4},()=>card('7')),card('3')]
    for(let i=1;i<=8;i++){
      g=play(g,g.turn,'7')
      const v=viewGame(g,g.turn);expect(v.sevenStreak).toBe(i);expect(v.pendingDraw).toBe(3*i)
      expect(viewGame(JSON.parse(JSON.stringify(g)),g.turn).sevenStreak).toBe(i)
    }
    expect(()=>play(g,g.turn,'3')).toThrow()
    const n=run(g,g.turn,'draw');expect(n.hands.a).toHaveLength(25)
    expect(n.pending).toBeNull();expect(viewGame(n,'a').sevenStreak).toBe(0)
  })
  it.each([[1,0,3],[1,1,2],[1,2,1],[1,3,0],[2,2,4],[3,0,9]])(
    '%i yedili / %i mevcut kart = %i sonraki kişisel pas',(series,remaining,debt)=>{
      const g=fixture()
      g.pending={rank:'7',count:series,amount:series*3,source:'c'}
      g.stock=Array.from({length:remaining},()=>card('2'));g.discard.push(card('7'))
      const n=run(g,'a','draw')
      expect(n.skips.a).toBe(debt);expect(n.hands.a).toHaveLength(2+remaining)
      expect(n.stock).toHaveLength(0);expect(n.discard).toEqual(g.discard);expect(n.phase).toBe('playing')
      expect(n.turn).toBe('b');expect(viewGame(n,'a').refills).toBe(0)
    })
  it('Joker eksik kartları eski paslara ekler ve yalnız kişisel sırada azaltır',()=>{
    const g=fixture();g.hands.a.unshift(card('JOKER'));g.stock=[card('2'),card('2'),card('2')]
    g.skips.b=2
    const n=play(g,'a','JOKER')
    expect(n.turn).toBe('c');expect(n.skips.b).toBe(9);expect(n.hands.b.length).toBe(5)
    expect(n.penalties[0]).toMatchObject({requested:10,drawn:3,misses:7})
    expect(viewGame(JSON.parse(JSON.stringify(n)),'b').players[1].skips).toBe(9)
    const m=play(n,'c','5');expect(m.skips.b).toBe(9)
    expect(play(m,'a','6').skips.b).toBe(8)
  })
  it('boş desteyle oynanamayan tur pas geçer; tam kilitlenmede hesaplama yapılmaz',()=>{
    let g=fixture();g.stock=[]
    for(const id of g.ids) g.hands[id]=[card('9','clubs')]
    for(const id of g.ids) g=run(g,id,'pass')
    expect(g.phase).toBe('blocked');expect(g.result).toBeNull();expect(g.discard.length).toBe(1)
    expect(()=>run(g,'a','settle')).toThrow()
  })
})

describe('Bitişler, zincir ve HÖH!!',()=>{
  it.each([1,2,3,4,5,6,7,8])('%i yedilide doğrusal bitiş çarpanı kullanır',n=>{
    const g=fixture();g.hands.a=[card('7')]
    if(n>1)g.pending={rank:'7',count:n-1,amount:(n-1)*3,source:'c'}
    const end=score(play(g,'a','7'))
    expect(end.result?.streak).toBe(n);expect(end.result?.multiplier).toBe(n*3)
    expect(end.totals.b).toBe(11*n*3);expect(end.hands.b.length).toBe(2)
  })
  it.each([['5',1],['A',1],['10',1],['J',1],['JOKER',10]] as const)('%s bitişi ×%i', (rank,multiplier)=>{
    const g=fixture();g.hands.a=[card(rank)]
    const n=score(play(g,'a',rank))
    expect(n.result?.multiplier).toBe(multiplier);expect(n.totals.a).toBe(0)
    expect(n.totals.b).toBe(11*multiplier);expect(n.winners).toEqual(['a'])
  })
  it('örnek 23 + 52 = 75 puan, ×6 ile 450; her fiziksel kart bir kez işlenir',()=>{
    const g=fixture(['a','b'])
    g.hands.a=[card('7')];g.pending={rank:'7',count:1,amount:3,source:'b'}
    g.hands.b=[card('A'),card('7'),card('5')]
    g.stock=(['3','K','7','9','2','A','6','4'] as Rank[]).map(r=>card(r)).reverse()
    const end=score(play(g,'a','7'))
    expect(end.result?.players[1]).toEqual({id:'b',initialPoints:23,drawCount:8,drawPoints:52,points:450,jokerDrawCount:0})
    const triggers=end.result!.chainEvents.map(ev=>ev.cardId)
    expect(new Set(triggers).size).toBe(4);expect(triggers.length).toBe(4)
    expect(()=>run(end,'b','settle')).toThrow()
  })
  it.each([true,false])('çekilen Joker 500 puan, zincir açıkken on yeni kart (%s)',chain=>{
    const g=fixture(['a','b'],{chain});g.hands.a=[card('4')];g.hands.b=[card('A')]
    g.stock=[...Array.from({length:10},()=>card('2')),card('JOKER')]
    const n=score(play(g,'a','4'))
    expect(n.result?.players[1].drawCount).toBe(chain?11:1)
    expect(n.result?.players[1].jokerDrawCount).toBe(1)
    expect(n.totals.b).toBe(chain?531:511)
  })
  it('yenilemede bitiş kartını ve eli korur, önce açık desteyi sonra 106 kartı kullanır',()=>{
    const g=fixture(['a','b'],{chain:false});g.stock=[];g.hands.a=[card('4')]
    const held=card('JOKER');g.hands.b=[held]
    const before=play(g,'a','4'), n=score(before)
    expect(n.result?.refillEvents).toEqual([{player:'b',kind:'discard',count:1},{player:'b',kind:'fresh',count:106}])
    expect(n.hands.b[0]).toEqual(held);expect(n.hands.b).toHaveLength(11);expect(n.skips.b).toBe(0)
    expect(n.discard).toEqual(before.discard.slice(-1));expect(n.result?.finish).toEqual(n.discard[0])
    expect(n.lastEvent).toContain('HÖH!!')
    for(const id of n.ids) expect(viewGame(n,id).refills).toBe(2)
    const fresh=[...n.hands.b.slice(2),...n.stock]
    expect(fresh).toHaveLength(106);expect(new Set(fresh.map(c=>c.id)).size).toBe(106)
    expect(fresh.filter(c=>c.rank==='JOKER')).toHaveLength(2)
  })
  it('sınırlı 64 kartlık adımla kayıt üzerinden devam eder ve yalnız bir kez puanlar',()=>{
    const g=fixture(['a','b'],{chain:false,cards:{'5':{endDraw:30}}});g.hands.a=[card('4')]
    g.hands.b=Array.from({length:9},()=>card('5'));g.stock=[]
    let n=run(play(g,'a','4'),'b','settle')
    expect(n.phase).toBe('scoring');expect(n.scoring?.pending.b).toBe(206)
    expect(n.totals.b).toBe(0);expect(n.result).toBeNull()
    n=score(n);expect(n.result?.players[1].drawCount).toBe(270);expect(n.result?.refills).toBe(4)
    expect(n.totals.b).toBe(n.result!.players[1].points);expect(n.history).toHaveLength(1)
  })
  it('kazananı izleyen oyuncudan mevcut yönde hesaplar',()=>{
    const g=fixture(['a','b','c']);g.direction=-1;g.hands.a=[card('4')]
    g.hands.b=[card('A')];g.hands.c=[card('A')];g.stock=[card('2'),card('9')]
    const n=score(play(g,'a','4'));expect(n.totals.c).toBe(20);expect(n.totals.b).toBe(13)
  })
})

describe('Kural profili ve maç geçişleri',()=>{
  it('sabitleri ve sonlanmayan özel zincirleri reddeder',()=>{
    for(const input of [{cards:{unknown:{draw:1}}},{cards:{'8':{draw:-1}}},{cards:{'8':{points:NaN}}},
      {chain:'false'},{cards:{'8':{endDraw:30}}},{decks:1},{jokers:4},{cards:{'8':{skip:1.5}}},
      {lastPenalty:100},{jackMode:'other'},{rounds:0,pointLimit:0}])
      expect(()=>validateRules(input)).toThrow()
    expect(validateRules({chain:false,cards:{'8':{endDraw:30}}}).cards['8'].endDraw).toBe(30)
    expect(validateRules({cards:{'8':{draw:2,endDraw:0,points:17}}}).cards['8'].points).toBe(17)
    expect(defaultRules.cards['8'].points).toBe(8);expect(defaultRules.cards.JOKER.points).toBe(500)
  })
  it('özel deste çekme, sıra atlama, tür ve puan kurallarını uygular',()=>{
    const g=fixture(['a','b','c'],{cards:{'8':{chooseSuit:true,reverse:true,draw:2,skip:1,drawEndsTurn:false,points:99}}})
    g.hands.a.unshift(card('8'));g.hands.b.push(card('2','diamonds'))
    const n=play(g,'a','8','diamonds')
    expect(n.turn).toBe('b');expect(n.activeSuit).toBe('diamonds');expect(n.hands.c).toHaveLength(4)
    expect(n.direction).toBe(-1);expect(n.penalties[0]).toMatchObject({from:'a',to:'c',drawn:2})
  })
  it('kişisel paslar çözüm sırasından sonraya ertelenebilir',()=>{
    const g=fixture(['a','b','c'],{cards:{JOKER:{drawEndsTurn:false}}})
    g.hands.a.unshift(card('JOKER'));g.stock=[]
    const n=play(g,'a','JOKER')
    expect(n.turn).toBe('b');expect(viewGame(n,'b').legal.play.length).toBe(2)
    const m=play(n,'b','5')
    expect(m.skips.b).toBe(10);expect(m.turn).toBe('c')
  })
  it('seri borcu kaynaklarına göre gerçek kartı ve çevrilen pası kaydeder',()=>{
    let g=fixture()
    g.hands.a.unshift(card('7'));g.hands.b.unshift(card('7'));g.stock=[card('2'),card('2'),card('2'),card('2')]
    g=run(play(play(g,'a','7'),'b','7'),'c','draw')
    expect(g.penalties).toEqual([
      {from:'a',to:'c',rank:'7',requested:3,drawn:3,misses:0},
      {from:'b',to:'c',rank:'7',requested:3,drawn:1,misses:2}])
    expect(g.longestSevenByPlayer).toEqual({a:1,b:2,c:0})
  })
  it('vale ve Joker eşleştirme profillerine uyar',()=>{
    const g=fixture(['a','b'],{jackMode:'match',jokerMode:'match'})
    g.hands.a=[card('J','clubs'),card('JOKER')];g.stock=[]
    expect(viewGame(g,'a').legal.play).toHaveLength(0)
    g.discard=[card('10')]
    expect(viewGame(g,'a').legal.play).toEqual([g.hands.a[1].id])
  })
  it('özel bitiş etkisiyle hedefe ek ceza yazar',()=>{
    const g=fixture(['a','b'],{finishEffect:true});g.hands.a=[card('JOKER')]
    expect(score(play(g,'a','JOKER')).result?.players[1].drawCount).toBe(10)
  })
  it('son kart bildirimi yapılmışsa eksik bildirim cezasını kaldırır',()=>{
    const g=fixture(undefined,{lastPenalty:2})
    const told=run(g,'a','last')
    expect(()=>run(told,'a','last')).toThrow()
    expect(play(told,'a','5').hands.a).toHaveLength(1)
    expect(play(g,'a','5').hands.a).toHaveLength(3)
  })
  it('eksik türdeki As ek hamlesini otomatik olarak bırakır',()=>{
    const g=fixture();g.hands.a=[card('A'),card('5','clubs')]
    const n=play(g,'a','A')
    expect(n.extra).toBeNull();expect(n.turn).toBe('c')
  })
  it('tek el ve toplam puan sınırıyla çok elli maçı sonuçlandırır',()=>{
    const g=fixture(['a','b'],{rounds:2});g.hands.a=[card('4')]
    const first=score(play(g,'a','4'))
    expect(first.phase).toBe('roundEnd');expect(first.totals.b).toBe(11)
    const next=seededDeal(134,()=>run(first,'a','nextRound'))
    expect(next.round).toBe(2);expect(next.turn).toBe('b');expect(next.totals.b).toBe(11)
    expect(next.hands.a).toHaveLength(7);expect(next.hands.b).toHaveLength(8);expect(next.history).toHaveLength(1)
    next.hands.b=[card('4')];next.hands.a=[card('5'),card('6')];next.activeSuit='hearts'
    const complete=score(play(next,'b','4'))
    expect(complete.phase).toBe('matchEnd');expect(complete.winners).toEqual(['a','b'])
    expect(complete.history).toHaveLength(2);expect(()=>run(complete,'b','nextRound')).toThrow()
    const points=fixture(['a','b'],{rounds:0,pointLimit:10});points.hands.a=[card('4')]
    expect(score(play(points,'a','4')).phase).toBe('matchEnd')
  })
  it('sunucu zamanına göre süre aşımı, ceza tahsili ve zaman yenilemesi',()=>{
    vi.useFakeTimers()
    try {
      const g=fixture(undefined,{turnSeconds:10})
      g.pending={source:'c',rank:'7',count:1,amount:3}
      expect(()=>run(g,'b','timeout')).toThrow()
      vi.advanceTimersByTime(10001)
      expect(()=>run(g,'a','draw')).toThrow()
      const n=run(g,'b','timeout')
      expect(n.turn).toBe('b');expect(n.hands.a).toHaveLength(5);expect(n.deadline!).toBeGreaterThan(Date.now())
    } finally {vi.useRealTimers()}
  })
})


