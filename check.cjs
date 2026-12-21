const assert=require('node:assert/strict')
const {spokenAmount,parseLine}=require('./spoken.js')
for(const [s,v] of Object.entries({
 '27块6':2760,'27块钱6毛':2760,'27块06':2706,'27块6分':2706,'二十七块六':2760,
 '二十七元六角五分':2765,'二十七点六':2760,'27块6毛5分':2765,'27.65元':2765,'三块五':350,
 '三元五角':350,'零点五元':50,'2个人吃饭27块6':2760,'一百零二元五分':10205,
 '两百三':23000,'30块半':3050,'5毛钱':50,'六角五分':65,'2块零五':205,'一千二百五十块':125000,
 '酒店 1,250.00 元':125000,'打车27块6，个人垫付':2760,'火车票36.5':3650,'打车 36.5 个人垫付':3650,'买了一块硬盘838元':83800,
 '咖啡２７块６':2760,'公交两元':200,'买了3本书共58块6':5860
}))assert.equal(spokenAmount(s).value,(v/100).toFixed(2),s)
for(const s of ['住宿100元 打车60元','打车 -36','打车1.235','无金额','花了 300 200','0元'])assert.equal(spokenAmount(s).value,'',s)
const trips=[{id:'a',name:'苏州调研',start:'2026-04-01',end:'2026-04-03'},{id:'b',name:'北京',start:'2026-06-01',end:'2026-06-03'}]
function read(s,fixed=''){return parseLine(s,trips,'2026-06-02',fixed)}
assert.equal(read('苏州调研 打车27块6').trip,'a')
assert.equal(read('苏州出差 午餐25').trip,'a')
assert.equal(read('打车20').trip,'b')
assert.equal(read('苏州打车20','b').trip,'b')
assert.equal(read('昨天地铁两块').day,'2026-06-01')
assert.equal(read('日常交通费13').trip,'')
trips.push({...trips[0],id:'c'})
assert.equal(read('苏州调研差旅费200').ambiguous,true)
assert.equal(read('北京打车 20 个人垫付').payer,'个人垫付')
console.log('Spoken amount and trip tests passed')
const {entryDefaults}=require('./spoken.js')
const prefs=entryDefaults('test.defaults')
const today='2026-06-02'
const parse=s=>parseLine(s,trips,today,'',prefs.read(trips,today))
prefs.pick('mode','等回款')
prefs.pick('payer','个人垫付')
prefs.pick('cat','餐饮')
prefs.pick('type','其他收入')
assert.equal(parse('零星 12').type,'其他收入')
assert.equal(parse('公交 12').type,'支出')
assert.equal(parse('公交 12').cat,'交通')
assert.equal(parse('样品 12').cat,'餐饮')
assert.equal(parse('公交 12').mode,'等回款')
assert.equal(parse('公交 12 待判断').mode,'待判断')
assert.equal(parse('公交 12 不报销').mode,'不报销')
assert.equal(parse('公交 12 经费支付').payer,'经费支付')
assert.equal(parse('公交 12').payer,'个人垫付')
prefs.pick('mode','已收回')
assert.equal(parse('公交 12').mode,'待判断')
prefs.pick('trip','',trips,today)
assert.equal(parse('打印 22').trip,'')
assert.equal(parse('北京 打印 22').trip,'b')
assert.equal(prefs.read(trips,'2026-06-03').trip,'')
prefs.pick('trip','a',trips)
assert.equal(parse('打印 22').trip,'a')
assert.equal(parse('北京 打印 22').trip,'b')
assert.equal(parse('日常 打印 22').trip,'')
assert.equal(parse('昨天 打车 22').trip,'a')
assert.equal(prefs.read(trips.filter(t=>t.id!=='a')).trip,undefined)
console.log('Manual defaults tests passed')

const {balances,calc,createSession,ledgerList,batchChange}=require('./ledger.js')
const sample={opening:500000,trips,items:['待判断','待报销','等回款','不报销','已收回'].map((mode,i)=>({
 mode,type:'支出',name:String(i),cat:'交通',trip:i<3?'a':'',day:'2025-01-01',
 value:[2700,14200,42000,39900,800][i],payer:i===1?'个人垫付':'经费支付'}))}
assert.deepEqual(ledgerList(sample,'','全部').counts,[5,1,1,1])
assert.deepEqual(ledgerList(sample,'a','待报销').counts,[3,1,1,1])
assert.equal(ledgerList(sample,'a','待报销').entries[0].value,14200)
assert.equal(ledgerList(sample,'a','等回款').total,58900)
const s=balances(sample)
assert.deepEqual([s.available,s.mine,s.out,s.paid,s.gross],[415400,14200,42000,84600,99600])
assert.equal(s.paid,s.out+s.nonclaim+s.uncertain)
for(const [days,amount] of [[1,50000],[2,60000],[3,75000],[4,100000]]){
 assert.equal(calc({start:'2026-01-01',end:'2026-01-0'+days}),amount)
}
const session=createSession()
session.select('等回款');session.navigate(1,'a');session.select('待判断');session.navigate(0)
assert.equal(session.stage,'等回款')
session.navigate(1,'a');assert.equal(session.stage,'待判断')
session.navigate(1,'b');assert.equal(session.stage,'全部')
console.log('Ledger domain and session tests passed')

const mixed={...sample,items:sample.items.map((x,i)=>({...x,id:String(i)}))}
mixed.items.push({...mixed.items[4],type:'其他收入',id:'5'})
const two=new Set(['0','1'])
const changed=batchChange(mixed,'a','全部',two,'mode','待报销')
assert.equal(changed.changed.length,1)
assert.equal(changed.next.items[0].mode,'待报销')
assert.equal(mixed.items[0].mode,'待判断')
assert.equal(changed.next.items[2],mixed.items[2])
assert.equal(batchChange(mixed,'a','全部',two,'trip','').next.items[0].trip,'')
assert.equal(batchChange(mixed,'a','全部',two,'delete').next.items.length,4)
assert.throws(()=>batchChange(mixed,'a','待判断',two,'delete'))
assert.throws(()=>batchChange(mixed,'a','全部',new Set(['3']),'delete'))
assert.throws(()=>batchChange(mixed,'','全部',two,'trip','nonexistent'))
assert.throws(()=>batchChange(mixed,'','全部',new Set(['5','1']),'payer','个人垫付'))
assert.throws(()=>batchChange(mixed,'','全部',two,'value',500))
assert.throws(()=>batchChange(mixed,'','全部',new Set(),'delete'))
console.log('Batch scope and field tests passed')

const {selectionTotals}=require('./ledger.js')
const cents=[...mixed.items,{type:'经费拨入',id:'6',value:2760},{type:'支出',id:'7',value:1}]
assert.deepEqual(selectionTotals(cents,new Set()),{expense:0,income:0})
assert.deepEqual(selectionTotals(cents,two),{expense:16900,income:0})
assert.deepEqual(selectionTotals(cents,new Set(['4','5','6','7'])),{expense:801,income:3560})
assert.deepEqual(selectionTotals(ledgerList(mixed,'a','待判断').entries,two),{expense:2700,income:0})
console.log('Selected amount tests passed')
