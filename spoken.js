// Interpret the input method's text, never audio. Compute in integer fen.
function chineseInteger(text){
 const s=text.replace(/[零〇一二两三四五六七八九]/g,c=>'001223456789'.charAt('零〇一二两三四五六七八九'.indexOf(c)))
 if(/^\d+$/.test(s))return Number(s)
 let total=0,group=0,digits='',last=10000
 for(const c of s){
  if(/\d/.test(c)){digits+=c;continue}
  if(c==='万'){
   if(total||(!group&&!digits))return NaN
   total=(group+Number(digits))*10000
   group=0;digits='';last=10000
   continue
  }
  const unit={十:10,百:100,千:1000}[c]
  if(!unit||unit>=last||(!digits&&unit!==10))return NaN
  group+=Number(digits||1)*unit;digits='';last=unit
 }
 // 一百二 and 一百零二 have different meanings.
 return total+group+Number(digits)*(digits.length===1&&last>=100?last/10:1)
}
function spokenAmount(text){
 const n='[0-9零〇一二两三四五六七八九十百千万]',d='[0-9零〇一二两三四五六七八九]'
 const s=text.normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g,'$1').replace(/(\d)\s*块钱?\s*(?=\d)/g,'$1块')
 const regex=new RegExp('('+n+'+(?:[.点]'+d+'+)?)(?:\\s*(块钱?|元钱?|人民币)(?:\\s*(半|'+d+'(?:\\s*[毛角]\\s*'+d+'分?|[毛角分]|'+d+'分?)?))?|\\s*([角毛分])(?:钱|('+d+')分?)?)?','g')
 const found=[]
 for(const m of s.matchAll(regex)){
  const [whole,number,unit,tail,minor,penny]=m
  const before=s.slice(0,m.index),after=s.slice(m.index+whole.length)
  if(!unit&&!minor&&(/^\s*(份|个(?!人垫|人付)|件|台|晚|次|天|张|月|日|号|年|人|瓶|点钟|楼|公里|杯|笔|包|盒|支|本|块硬盘|小时|分钟|路|趟|顿|米|折|套|家|箱|[TGMK]B)/i.test(after)||/^(?:一共|一起|一下|一点|一共计)/.test(whole+after)))continue
  if(unit&&/^(硬盘|电池|手表|屏幕|面包)/.test(after)&&!tail)continue
  if(minor==='分'&&after.startsWith('钟'))continue
  if(!unit&&!minor&&!/\d|[十百千万点]/.test(number)&&!/(花|花了|付|付了|共|共计|¥|是|收|价|费|钱|餐|车|饭| )$/.test(before))continue
  const [integer,fraction='']=number.split(/[.点]/)
  const v=chineseInteger(integer)
  let fen=v*100
  if(fraction)fen+=chineseInteger(fraction)*(fraction.length===1?10:1)
  if(minor)fen=v*(minor==='分'?1:10)+chineseInteger(penny||'0')
  if(tail==='半')fen+=50
  else if(tail){
   const a=tail.replace(/[毛角分\s]/g,'')
   fen+=chineseInteger(a)*(a.length===1&&!tail.endsWith('分')?10:1)
  }
  if(!Number.isSafeInteger(fen)||fen<1||fen>9999999999||fraction.length>2||fraction&&(minor||tail)||/[-负.]\s*$/.test(before)||minor==='分'&&penny||unit&&tail&&new RegExp('^'+d).test(after))fen=NaN
  found.push({value:fen,token:whole,start:m.index,explicit:!!(unit||minor||/¥\s*$/.test(before))})
 }
 const strong=found.filter(a=>a.explicit)
 const candidates=strong.length?strong:found
 if(candidates.length!==1||!candidates[0].value)return {name:s,value:'',issue:candidates.length>1?'出现多个金额，请填本笔总额':'请输入金额'}
 const item=candidates[0]
 return {name:(s.slice(0,item.start)+s.slice(item.start+item.token.length)).trim(),value:(item.value/100).toFixed(2)}
}
function matchTrip(text,trips,date,fixed){
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·，,。-]/g,'')
 const s=norm(text)
 const exact=trips.filter(t=>s.includes(norm(t.name)))
 const matches=exact.filter(t=>!exact.some(u=>norm(u.name)!==norm(t.name)&&norm(u.name).includes(norm(t.name))))
 const short=trips.filter(t=>{
  const city=norm(t.name.replace(/(?:出差|调研|项目|会议|参会|培训|海事展|考察|交流|测试|现场|调试|差旅|之行|工作|onsite).*$/i,'').split(/[ ·]/)[0])
  return city.length>=2&&s.includes(city)
 })
 const named=matches.length?matches:short
 if(fixed)return {trip:fixed}
 if(named.length>1)return {trip:'',ambiguous:true}
 if(named.length===1)return {trip:named[0].id}
 if(/日常|不归行程/.test(text))return {trip:''}
 const active=trips.filter(t=>t.start<=date&&date<=t.end)
 return {trip:active.length===1?active[0].id:'',ambiguous:active.length>1}
}
// Keep deliberate choices separate from transactions and from inferred values.
function entryDefaults(key){
 const allowed={cat:['设备耗材','软件服务','交通','住宿','餐饮','其他'],payer:['经费支付','个人垫付'],mode:['待判断','待报销','等回款','不报销'],type:['支出','经费拨入','其他收入']}
 let prefs={}
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  for(const k of Object.keys(allowed))if(allowed[k].includes(saved?.[k]))prefs[k]=saved[k]
  if(typeof saved?.trip==='string'&&/^\w{0,32}$/.test(saved.trip)&&typeof saved.until==='string'){
   prefs.trip=saved.trip;prefs.until=saved.until
  }
 }catch{}
 function persist(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
 function pick(k,value,trips=[],today=''){
  if(k==='trip'){
   const t=trips.find(t=>t.id===value)
   if(value&&!(t&&t.start<=today&&today<=t.end))return
   prefs.trip=value;prefs.until=t?.end||today
  }else if(allowed[k]?.includes(value))prefs[k]=value
  else if(k==='mode'&&value==='已收回')delete prefs.mode
  else return
  persist()
 }
 function read(trips=[],today=''){
  if(prefs.trip!==undefined){
   const t=trips.find(t=>t.id===prefs.trip)
   if(prefs.trip?!(t&&t.start<=today&&today<=t.end&&today<=prefs.until):today!==prefs.until){
    delete prefs.trip;delete prefs.until;persist()
   }
  }
  return {...prefs}
 }
 return {pick,read,clear(){prefs={};persist()}}
}
function parseLine(raw,trips,today,fixed='',defaults={}){
 const s=raw.normalize('NFKC').trim()
 const date=new Date(today+'T00:00:00Z')
 date.setUTCDate(date.getUTCDate()-(/前天/.test(s)?2:/昨天/.test(s)?1:0))
 const day=date.toISOString().slice(0,10)
 const link=matchTrip(s,trips,day,fixed)
 const title=trips.find(t=>t.id===link.trip)?.name
 const cleaned=(title?s.replace(title,' '):s).replace(/([角毛分])钱/g,'$1')
 const amount=spokenAmount(cleaned)
 const name=amount.name.replace(/今天|昨天|前天|刚刚|买了|我垫付|个人垫付|个人支付|经费支付|经费付|用经费|自己付|花了|支付了|[¥￥]|准备报销|不能报销|可以报销|不报销|待报销|待判断|等回款|[,。!！]/g,' ').replace(/\s+/g,' ').trim()
 const cat=[/硬盘|设备|耗材|打印|文具|纸|配件/,/订阅|会员|软件|充值|服务器|\bAI\b/i,/taxi|train|车|机票|交通|航班|地铁|滴滴|公交|高铁|打的|过路|停车|加油/i,/住宿|酒店|宾馆|房费/,/餐|饭|茶|咖啡|外卖|吃|早餐|夜宵/].findIndex(re=>re.test(name))
 const named=matchTrip(s,trips,'0000-00-00','')
 if(!fixed&&!named.trip&&!named.ambiguous&&!/日常|不归行程/.test(s)&&defaults.trip!==undefined){
  const t=trips.find(t=>t.id===defaults.trip)
  if(defaults.trip===''?today===defaults.until:t&&t.start<=day&&day<=t.end&&t.start<=today&&today<=t.end&&today<=defaults.until){
   link.trip=defaults.trip;link.ambiguous=false
  }
 }
 const payer=/垫付|自己付|个人付|个人支付/.test(s)?'个人垫付':/经费支付|经费付|用经费/.test(s)?'经费支付':''
 const mode=/待判断|待定/.test(s)?'待判断':/不.*报销|不能报|不报/.test(s)?'不报销':/等回款|待回款/.test(s)?'等回款':/待报销|可.*报销|准备报销|要报销/.test(s)?'待报销':''
 const expense=fixed||named.trip||named.ambiguous||cat>=0||payer||mode||/买|支出|花了|支付|消费|日常/.test(s)
 const type=/拨入|拨款|导师转入/.test(s)?'经费拨入':/劳务|收入|收款|到账/.test(s)?'其他收入':expense?'支出':defaults.type||'支出'
 return {day,trip:link.trip,ambiguous:link.ambiguous,cat:['设备耗材','软件服务','交通','住宿','餐饮','其他'][cat]||defaults.cat||'其他',name,type,mode:mode||defaults.mode||'待判断',payer:payer||defaults.payer||'经费支付',value:amount.value,issue:amount.issue}
}
if(typeof module!=='undefined')module.exports={spokenAmount,parseLine,matchTrip,entryDefaults}
