// Monetary amounts are integer fen. A trip is a scope, a stage is a filter.
const cats=['设备耗材','软件服务','交通','住宿','餐饮','其他']
const modes=['待判断','待报销','等回款','已收回','不报销']
const payers=['经费支付','个人垫付']
const types=['支出','经费拨入','其他收入']

const empty=()=>({version:1,opening:null,items:[],trips:[]})

function validate(b){
 const num=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999999
 const text=s=>typeof s==='string'&&!!s.trim()&&s.length<=120
 const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
 const ids=new Set(),unique=s=>typeof s==='string'&&/^[a-f0-9]{1,32}$/.test(s)&&!ids.has(s)&&ids.add(s)
 if(!b||b.version!==1||!(b.opening===null||num(b.opening))||!Array.isArray(b.trips)||!Array.isArray(b.items)||b.trips.length+b.items.length>30000||
 !b.trips.every(t=>t&&text(t.name)&&unique(t.id)&&date(t.start)&&date(t.end)&&t.end>=t.start)||
 !b.items.every(x=>x&&text(x.name)&&unique(x.id)&&num(x.value)&&x.value>0&&date(x.day)&&types.includes(x.type)&&cats.includes(x.cat)&&modes.includes(x.mode)&&payers.includes(x.payer)&&(x.trip===''||b.trips.some(t=>t.id===x.trip))&&(!x.file||(text(x.file.name)&&typeof x.file.url==='string'&&/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(x.file.url)))))throw Error('备份内容不完整，请选择差旅记账本导出的 JSON 文件。')
 return b
}
const spend=x=>x.type==='支出'
const personal=x=>x.payer==='个人垫付'
const pending=x=>spend(x)&&['待报销','等回款'].includes(x.mode)
const check=x=>spend(x)&&x.mode==='待判断'

const stages=['全部',...modes.slice(0,3)]
const sumOf=(items,test)=>items.reduce((n,x)=>n+(test(x)?x.value:0),0)
// Sum face values in fen, independent of who paid or whether a claim was settled.
function selectionTotals(entries,ids){
 let expense=0,income=0
 for(const row of entries){
  if(!ids.has(row.id))continue
  if(spend(row))expense+=row.value
  else income+=row.value
 }
 return {expense,income}
}
const matchesStage=(item,stage)=>stage==='全部'||(spend(item)&&item.mode===stage)
function ledgerList(data,trip,stage){
 const scoped=trip?data.items.filter(x=>x.trip===trip):data.items
 const counts=stages.map(s=>scoped.reduce((n,x)=>n+Number(matchesStage(x,s)),0))
 const entries=scoped.filter(x=>matchesStage(x,stage)).sort((a,b)=>b.day.localeCompare(a.day))
 return {counts,entries,total:sumOf(scoped,spend),byID:new Map(data.trips.map(t=>[t.id,t]))}
}
function balances(data){
 const total=predicate=>sumOf(data.items,predicate)
 const paid=total(x=>spend(x)&&!personal(x)&&x.mode!=='已收回')
 const fund=(data.opening??0)+total(x=>x.type==='经费拨入')
 return {fund,paid,available:fund-paid,out:total(x=>pending(x)&&!personal(x)),mine:total(x=>pending(x)&&personal(x)),
  nonclaim:total(x=>spend(x)&&!personal(x)&&x.mode==='不报销'),
  uncertain:total(x=>check(x)&&!personal(x)),income:total(x=>x.type==='其他收入'),
  gross:total(spend),categories:cats.map(name=>({name,value:total(x=>spend(x)&&x.cat===name)}))}
}
const duration=t=>1+(Date.parse(t.end)-Date.parse(t.start))/86400000
function calc(t){
 const days=duration(t)
 return days===1?50000:days===2?60000:days*25000
}
function tripSummaries(data){
 const totals=new Map(data.trips.map(t=>[t.id,{...t,spent:0,count:0}]))
 for(const x of data.items){
  const t=totals.get(x.trip)
  if(t&&spend(x)){t.count++;t.spent+=x.value}
 }
 return Array.from(totals.values()).sort((a,b)=>b.start.localeCompare(a.start))
}
// Navigation and filters live for this session only. Never include them in exports.
function createSession(){
 const scopes=new Map()
 const state={tab:0,trip:'',lastTrip:'',
  get id(){return this.trip||['global','trips','stats'][this.tab]},
  get current(){
   if(!scopes.has(this.id))scopes.set(this.id,{stage:'全部',open:new Set(),scroll:new Map()})
   return scopes.get(this.id)
  },
  get stage(){return this.current.stage},
  select(stage){if(stages.includes(stage))this.current.stage=stage},
  navigate(tab,trip=''){
   this.tab=tab
   this.trip=tab===1?trip:''
   if(tab===1)this.lastTrip=this.trip
  },
  reset(){scopes.clear();this.lastTrip='';this.navigate(0)}
 }
 return state
}
// Recheck the visible scope before making a single atomic snapshot for undo.
function batchChange(data,trip,stage,ids,key,value){
 const target=ledgerList(data,trip,stage).entries.filter(x=>ids.has(x.id))
 if(!target.length||target.length!==ids.size)throw Error('所选记录已变化，请重新选择。')
 if(key==='delete')return {next:{...data,items:data.items.filter(x=>!ids.has(x.id))},changed:target}
 const options={trip:['',...data.trips.map(t=>t.id)],mode:modes,payer:payers,cat:cats}
 if(!Object.hasOwn(options,key)||!options[key].includes(value))throw Error('请选择有效选项。')
 if(!target.every(spend))throw Error('仅支出可修改此项。')
 const changed=target.filter(x=>x[key]!==value)
 const items=data.items.map(x=>ids.has(x.id)&&x[key]!==value?{...x,[key]:value}:x)
 return {next:{...data,items},changed}
}
if(typeof module!=='undefined')module.exports={ledgerList,balances,createSession,calc,stages,validate,tripSummaries,batchChange,selectionTotals}
