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
