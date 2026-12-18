// A separate draft for the global ledger and for each open trip.
const drafts=new Map()
const quickDefaults=entryDefaults('tripbook.quick.defaults.v1')
function compose(){
 const {tab,trip:tripID}=ui
 $('#quick')?.closePicker(false)
 const dock=$('#dock')
 dock.hidden=tab===2||tab===1&&!tripID
 dock.innerHTML=''
 if(dock.hidden){document.body.style.setProperty('--dock','0px');return}
 const scope=tripID||'global'
 if(!drafts.has(scope))drafts.set(scope,{raw:'',edit:{},file:null,more:false})
 const d=drafts.get(scope)
 dock.innerHTML=`<form id="quick">
 <div class="review-line">
 ${fields({trip:'',type:'支出',mode:'待判断',payer:payers[0],cat:'其他',day:day()},!!tripID)}
 <button type="button" class="more-btn" aria-label="更多选项" data-op="expand" aria-expanded="false">${ico('more')}</button>
 <button type="button" class="link" data-op="forgetDefaults" hidden>清除记账偏好</button>
 <div class="amount-row">
 <label class="subject"><span>事项</span><input name="name" aria-label="事项" maxlength="120" placeholder="填写事项" autocomplete="off"></label>
 <label class="price"><span>金额（元）</span><input name="value" aria-label="金额" inputmode="decimal" placeholder="0.00" autocomplete="off"></label>
 </div>
 <div class="extras" id="fileLabel"></div>
 <div class="problem" role="status"></div></div>
 <div class="composer"><input aria-label="记账内容" id="line" maxlength="120" enterkeyhint="done" autocomplete="off" placeholder="${tripID?'本行程，如打车 27块6':'如苏州打车 27块6'}" value="${h(d.raw)}">${btn('clearDraft',ico('close'),'link clear-input','清空草稿')}${btn('attach',ico('clip'),'link','添加凭证')}<button id="submitQuick" class="primary" aria-label="确认记账">记账</button></div></form>`
 const form=$('#quick'),line=$('#line'),controls=form.elements
 form.querySelector('.spend-fields span').textContent='记到'
 bindChoices(form,choices())
 let checkDuplicate='',composing=false,busy=false
 const get=k=>controls.namedItem(k)
 function refresh(){
  const started=!!(d.raw||d.file||Object.keys(d.edit).length||d.forced)
  const show=started||d.more
  form.classList.toggle('idle',!show)
  form.querySelector('.clear-input').hidden=!show
  const defaults=quickDefaults.read(book.trips)
  if(!started)delete d.defaults
  else if(!d.defaults)d.defaults=defaults
  const parsed=parseLine(d.raw,book.trips,day(),tripID,d.defaults||defaults)
  if(!show)parsed.type='支出'
  form.querySelector('[data-op=forgetDefaults]').hidden=!d.more||!Object.keys(defaults).length
  if(parsed.ambiguous&&!tripID)parsed.trip='?'
  if(tripID)parsed.type='支出'
  if(!tripID&&d.edit.trip&&!book.trips.some(t=>t.id===d.edit.trip))delete d.edit.trip
  for(const k of ['value','name','day','trip','cat','payer','type','mode']){
   if(!get(k))continue
   const v=d.edit[k]??parsed[k]
   if(get(k).value!==v)get(k).value=v
  }
  const isSpend=!!tripID||get('type').value==='支出'
  form.querySelector('.extra-fields').hidden=!d.more&&isSpend&&get('day').value===day()
  form.querySelector('.spend-fields').hidden=!isSpend
  form.syncChoices()
  const more=form.querySelector('[data-op=expand]')
  more.setAttribute('aria-expanded',String(d.more))
  more.setAttribute('aria-label',d.more?'收起选项':'更多选项')
  more.innerHTML=ico(d.more?'close':'more')
  get('value').classList.toggle('long',get('value').value.length>8)
  $('#fileLabel').innerHTML=d.file?btn('clearFile','<span class="cut">'+h(d.file.name)+'</span> ×','link wide'):''
  const problem=!get('value').value?(parsed.issue||'请填写金额'):!get('name').value.trim()?'补充事项即可记账':isSpend&&get('trip')&&['?',null].includes(get('trip').value)?'有多个可能的行程，请选一个或选择日常。':''
  $('.problem').textContent=busy?'正在读取凭证…':started?problem:''
 }
 line.onfocus=()=>form.closePicker(false)
 line.oncompositionstart=()=>composing=true
 line.oncompositionend=()=>{composing=false;refresh()}
 form.oninput=e=>{
  $('#notice').hidden=true
  checkDuplicate=''
  if(e.target===line){
   d.raw=line.value
   if(!d.raw&&!d.file){d.edit={};d.more=d.forced=false}
  }else if(e.target.name)d.edit[e.target.name]=e.target.value
  refresh()
 }
 form.onchange=e=>{
  if(e.target===line||!e.target.name)return
  const {name,value}=e.target
  d.edit[name]=value
  if(e.target.type==='hidden'){
   quickDefaults.pick(name,value,book.trips)
   if(name==='trip'&&!d.raw&&!d.file&&quickDefaults.read(book.trips).trip===value)delete d.edit.trip
  }
  checkDuplicate='';refresh()
 }
 actions.forgetDefaults=()=>{
  quickDefaults.clear()
  for(const draft of drafts.values())delete draft.defaults
  for(const k of ['trip','mode','cat','payer','type'])delete d.edit[k]
  checkDuplicate='';refresh();notice('记账偏好已清除')
 }
 actions.expand=()=>{form.closePicker(false);d.more=!d.more;refresh()}
 actions.clearDraft=()=>{drafts.delete(scope);compose();$('#line').focus()}
 actions.clearFile=()=>{d.file=null;refresh()}
 actions.attach=()=>pick(false,async f=>{
  busy=true;d.forced=true;refresh()
  try{d.file=await readFile(f)}finally{busy=false;refresh()}
 })
 form.onsubmit=e=>{
  e.preventDefault()
  if(composing||busy||form.closePicker())return
  d.forced=true;refresh()
  try{
   const item=Object.fromEntries(new FormData(form))
   if(tripID)item.type='支出'
   item.value=amount(item.value);item.name=item.name.trim()
   if(!item.name)throw Error('请在上方补充事项。')
   if(!item.day)throw Error('请选择日期。')
   if(!spend(item))Object.assign(item,{mode:'不报销',payer:payers[0],trip:'',cat:'其他'})
   else if(tripID)item.trip=tripID
   if(item.trip==='?'||item.trip==null)throw Error('请选择行程或日常。')
   const signature=JSON.stringify(item)
   if(checkDuplicate!==signature){
    const duplicate=book.items.some(a=>a.day===item.day&&a.value===item.value&&a.type===item.type&&a.name===item.name&&a.trip===item.trip)
    if(duplicate||item.mode==='已收回'){
     checkDuplicate=signature
     $('.problem').textContent=duplicate?'当天已有同名同额记录。确为另一笔，再点一次记账。':'确认已收到这笔款项后，再点一次记账。'
     return
    }
   }
   const next={...book,items:[{...item,id:id(),file:d.file},...book.items]}
   const dest=book.trips.find(t=>t.id===item.trip)?.name
   const feedback=matchesStage(item,ui.stage)?'已记 '+money(item.value)+' · '+(dest||item.type==='支出'&&item.payer||item.type):'已记入「全部」'
   commit(next,feedback,()=>{
    if(tripID)quickDefaults.pick('trip',tripID,book.trips)
    drafts.delete(scope)
   })
  }catch(err){$('.problem').textContent=err.message}
 }
 refresh()
}
async function readFile(f){
 if(f.size>4*1024*1024||!['image/png','image/jpeg','image/webp','application/pdf'].includes(f.type))throw Error('请选择 4 MB 以内的 JPG、PNG、WebP 或 PDF。')
 const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取文件'));r.readAsDataURL(f)})
 return {name:f.name.slice(-120),url}
}
