// A separate draft for the global ledger and for each open trip.
const drafts=new Map()
function compose(){
 const dock=$('#dock')
 dock.hidden=tab===2||tab===1&&!tripID
 dock.innerHTML=''
 if(dock.hidden){document.body.style.setProperty('--dock','0px');return}
 const scope=tripID||'global'
 if(!drafts.has(scope))drafts.set(scope,{raw:'',edit:{},file:null,more:false})
 const d=drafts.get(scope)
 const title=book.trips.find(t=>t.id===tripID)?.name
 const trips=[['','日常'],...book.trips.map(t=>[t.id,t.name+' · '+t.start])]
 dock.innerHTML=`<form id="quick">
 <div class="review-line" hidden>
 <div class="row between"><label class="price">¥<input name="value" aria-label="金额" inputmode="decimal" placeholder="金额" autocomplete="off"></label>
 <input name="name" aria-label="事项" maxlength="120" placeholder="事项" class="grow">
 ${btn('expand','更多','link')}</div>
 <div class="route-line">${tripID?'<span class="cut scope">'+h(title)+'</span>':select('行程','trip','',[['?','选择行程'],...trips])}${select('类别','cat','其他',cats)}${select('付款人','payer',payers[0],payers)}</div>
 <div id="moreFields" class="grid">${select('类型','type','支出',types)}${field('日期','day',day(),'date')}</div>
 <div class="row between extras">${select('报销','mode','待判断',modes)}<div id="fileLabel" class="grow"></div>${btn('clearDraft','清空','link')}</div>
 <div class="problem" role="status"></div></div>
 <div class="composer"><input aria-label="记账内容" id="line" maxlength="120" enterkeyhint="done" autocomplete="off" placeholder="${tripID?'本行程，如打车 27块6':'如苏州打车 27块6'}" value="${h(d.raw)}">${btn('attach',ico('clip'),'link','添加凭证')}<button id="submitQuick" class="primary" aria-label="确认记账">记账</button></div></form>`
 const form=$('#quick'),line=$('#line'),controls=form.elements
 let checkDuplicate='',composing=false,busy=false
 const get=k=>controls.namedItem(k)
 function refresh(){
  const parsed=parseLine(d.raw,book.trips,day(),tripID)
  const show=!!(d.raw||d.file||Object.keys(d.edit).length||d.more||d.forced)
  $('.review-line').hidden=!show
  if(!show)return
  if(parsed.ambiguous&&!tripID)parsed.trip='?'
  if(tripID)parsed.type='支出'
  for(const k of ['value','name','day','trip','cat','payer','type','mode']){
   if(!get(k))continue
   const v=d.edit[k]??parsed[k]
   if(get(k).value!==v)get(k).value=v
  }
  const isSpend=get('type').value==='支出'
  $('#moreFields').hidden=!d.more&&isSpend&&get('day').value===day()
  get('type').closest('label').hidden=!!tripID
  $('.route-line').hidden=!isSpend
  get('mode').closest('label').hidden=!isSpend
  $('[data-op=expand]').textContent=d.more?'收起':'更多'
  $('#fileLabel').innerHTML=d.file?btn('clearFile','<span class="cut">'+h(d.file.name)+'</span> ×','link wide'):''
  const problem=!get('value').value?(parsed.issue||'请填写金额'):!get('name').value.trim()?'补充事项即可记账':isSpend&&get('trip')&&['?',null].includes(get('trip').value)?'有多个可能的行程，请选一个或选择日常。':''
  $('.problem').textContent=busy?'正在读取凭证…':problem
 }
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
 form.onchange=e=>{if(e.target!==line&&e.target.name){d.edit[e.target.name]=e.target.value;checkDuplicate='';refresh()}}
 actions.expand=()=>{d.more=!d.more;refresh()}
 actions.clearDraft=()=>{drafts.delete(scope);compose();$('#line').focus()}
 actions.clearFile=()=>{d.file=null;refresh()}
 actions.attach=()=>pick(false,async f=>{
  busy=true;d.forced=true;refresh()
  try{d.file=await readFile(f)}finally{busy=false;refresh()}
 })
 form.onsubmit=e=>{
  e.preventDefault()
  if(composing||busy)return
  d.forced=true;refresh()
  try{
   const item=Object.fromEntries(new FormData(form))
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
   const prev=book
   save({...book,items:[{...item,id:id(),file:d.file},...book.items]})
   undo=prev;filter='';drafts.delete(scope)
   draw()
   const dest=book.trips.find(t=>t.id===item.trip)?.name
   notice('已记 '+money(item.value)+' · '+(dest||item.type==='支出'&&item.payer||item.type),true)
  }catch(err){$('.problem').textContent=err.message}
 }
 refresh()
}
new ResizeObserver(()=>document.body.style.setProperty('--dock',$('#dock').offsetHeight+'px')).observe(document.querySelector('#dock'))
async function readFile(f){
 if(f.size>4*1024*1024||!['image/png','image/jpeg','image/webp','application/pdf'].includes(f.type))throw Error('请选择 4 MB 以内的 JPG、PNG、WebP 或 PDF。')
 const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取文件'));r.readAsDataURL(f)})
 return {name:f.name.slice(-120),url}
}
