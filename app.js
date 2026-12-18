'use strict'
const $=s=>document.querySelector(s),dlg=$('dialog'),native=window.Pocket
const paths={
 box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
 more:'M5 12h.2M12 12h.2M19 12h.2',
 tick:'M4 12l5 5L20 6',tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 home:'M4 4h16v16H4ZM8 2v4m8-4v4M8 11h8m-8 4h5',
 case:'M3 7h18v13H3zM9 7V4h6v3M3 12q9 5 18 0M12 13v3',
 chart:'M4 19v-7m8 7V5m8 14V9',
 file:'M5 3h10l4 4v14H5ZM9 11h6m-6 5h6',
 cup:'M4 7h14v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6ZM18 9h2a3 3 0 0 1 0 6h-2M8 2v2m5-2v2',
 up:'M12 20V4m-7 7 7-7 7 7',next:'m9 6 6 6-6 6',
 plus:'M12 5v14M5 12h14',close:'M6 6l12 12M18 6 6 18',clip:'M8 12l7-7a4 4 0 0 1 6 6L11 21a6 6 0 0 1-8-9L14 1M8 12a2 2 0 0 0 3 3l7-7',
 settings:'M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zm5 12h4v4h-4z',
 pay:'M3 5h18v14H3ZM3 10h18M7 15h4',car:'M3 16v-5l3-6h12l3 6v5H3ZM4 11h16M6 16v3m12-3v3'
}
const ico=k=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const yuan=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}),money=n=>'¥'+yuan(n)
const day=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const id=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(16)).join('')
const btn=(op,label,c='link',aria='')=>`<button type="button" data-op="${op}" class="${c}" ${aria?'aria-label="'+aria+'"':''}>${label}</button>`
const button=(op,k,name)=>btn(op,ico(k),'icon',name)
const store=ledgerStore(native),ui=createSession()
let book=empty(),undo=null,timer,undoTimer

function notice(message,canUndo=false){
 const n=$('#notice')
 if(!n)return
 clearTimeout(timer)
 n.textContent=message
 n.hidden=false
 timer=setTimeout(()=>{n.hidden=true},1500)
 if(canUndo){
  clearTimeout(undoTimer)
  $('#undoLast').hidden=false
  undoTimer=setTimeout(()=>{undo=null;$('#undoLast').hidden=true},8000)
 }
}
function rememberPosition(){
 const v=ui.current
 v.scroll.set(v.stage,$('main').scrollTop)
}
function restorePosition(){
 $('main').scrollTop=ui.current.scroll.get(ui.stage)||0
}
function commit(next,msg,afterSave){
 const prev=book
 book=store.write(next)
 undo=prev
 if(dlg.open)dlg.close()
 rememberPosition()
 afterSave?.()
 if(ui.lastTrip&&!book.trips.some(t=>t.id===ui.lastTrip)){
  drafts.delete(ui.lastTrip)
  if(ui.trip)ui.navigate(1)
  ui.lastTrip=''
 }
 draw()
 notice(msg,true)
}
function go(tab,trip=''){
 rememberPosition()
 ui.navigate(tab,trip)
 draw()
}
function backPage(){
 const form=dlg.open?dlg.querySelector('form'):$('#quick')
 if(form?.closePicker?.())return true
 if(dlg.open)dlg.close()
 else if($('#quick [data-op=expand][aria-expanded=true]'))actions.expand()
 else if(ui.trip)go(1)
 else if(ui.tab)go(0)
 else return false
 return true
}
function toggleEntry(id){
 const set=ui.current.open,button=$('[data-op="item:'+id+'"]')
 if(set.has(id))set.delete(id)
 else set.add(id)
 const region=$('#info-'+id)
 region.hidden=!set.has(id)
 button.setAttribute('aria-expanded',String(set.has(id)))
 if(!region.hidden)region.parentElement.scrollIntoView({block:'nearest'})
}
function draw(){
 const today=day(),preferred=quickDefaults.read(book.trips).trip
 $('header').innerHTML=topBar(book,ui)
 $('#undoLast').hidden=!undo
 $('main').innerHTML=ui.tab===2?statsPage(book):ui.tab===1&&!ui.trip?tripPage(book,preferred,today):ledgerPage(book,ui,today)
 $('nav').innerHTML=['账本','行程','统计'].map((label,i)=>`<button data-op="tab:${i}" ${ui.tab===i?'aria-current="page"':''}>${ico(['home','case','chart'][i])}${label}</button>`).join('')
 compose()
 showUpdate()
 restorePosition()
}
// A filter updates only the result list. Keep the active input, drafts and navigation intact.
$('main').addEventListener('change',e=>{
 if(!e.target.matches('input[name="stage"]'))return
 rememberPosition()
 ui.select(e.target.value)
 const list=ledgerList(book,ui.trip,ui.stage)
 $('#records').innerHTML=groups(list,ui,day())
 restorePosition()
})
function show(title,body,submit,label='保存'){
 $('#notice').hidden=true
 dlg.innerHTML=`<div class="row between"><h2>${title}</h2>${button('close','close','关闭')}</div><form class="stack">${body}<div class="error" role="alert"></div>${submit?`<button class="primary">${label}</button>`:''}</form>`
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
 $('dialog form').onsubmit=e=>{
  e.preventDefault()
  if(submit)try{submit(Object.fromEntries(new FormData(e.target)))}catch(err){fail(err)}
 }
}
function fail(err){
 if(dlg.open){$('.error').textContent=err.message;$('.error').scrollIntoView({block:'nearest'})}
 else{
  const problem=$('#quick .problem')
  if(problem)problem.textContent=err.message
  else{const error=document.createElement('p');error.className='error';error.textContent=err.message;$('header').after(error);error.scrollIntoView({block:'nearest'})}
 }
}
function field(title,key,value='',type='text',extra=''){
 return `<label>${title}<input required name="${key}" value="${h(value)}" type="${type}" maxlength="120" ${extra}></label>`
}
function choiceField(title,key,value,iconName){
 return `<div class="choice-field"><input type="hidden" name="${key}" value="${h(value)}"><button class="choice-row" type="button" data-pick="${key}" aria-expanded="false">${ico(iconName)}<span>${title}</span><b></b>${ico('next')}</button></div>`
}
function bindChoices(form,options){
 const panel=form.querySelector('.choices')
 const controls=form.elements
 const quick=form.id==='quick'
 let current=null
 function position(){
  if(!current||!quick)return
  const r=current.getBoundingClientRect(),list=panel.querySelector('.pick-scroll')
  const width=Math.min(innerWidth-24,current.dataset.pick==='trip'?340:214)
  const above=r.top-16,below=innerHeight-r.bottom-16
  const up=above>=104||above>=below
  panel.style.width=width+'px'
  panel.style.left=Math.max(12,Math.min(innerWidth-width-12,r.left+(r.width-width)/2))+'px'
  list.style.maxHeight=Math.min(300,Math.max(48,(up?above:below)-12))+'px'
  panel.style.top=(up?r.top-panel.offsetHeight-6:r.bottom+6)+'px'
 }
 function outside(e){
  if(current&&!panel.contains(e.target)&&!current.contains(e.target))close(false)
 }
 function sync(){
  for(const row of form.querySelectorAll('[data-pick]')){
   const key=row.dataset.pick,value=controls.namedItem(key).value
   const match=options[key].find(o=>o[0]===value)
   row.querySelector('b').textContent=match?.[1]||'选择行程'
   row.setAttribute('aria-label',row.querySelector('span').textContent+'，'+row.querySelector('b').textContent)
   row.classList.toggle('missing',!match)
  }
 }
 function close(focus=true){
  if(!current)return false
  const was=current
  current=null
  document.removeEventListener('pointerdown',outside,true)
  document.removeEventListener('focusin',outside)
  window.removeEventListener('resize',position)
  form.closest('#dock')?.removeEventListener('scroll',position)
  form.classList.remove('picking')
  panel.hidden=true;panel.innerHTML=''
  was.setAttribute('aria-expanded','false')
  if(focus)was.focus({preventScroll:true})
  return true
 }
 function open(row){
  if(current===row)return close()
  close(false)
  const key=row.dataset.pick,control=controls.namedItem(key)
  current=row
  row.setAttribute('aria-expanded','true')
  const list=options[key]
  const title=row.querySelector('span').textContent
  panel.innerHTML=`<div class="picker-header"><button type="button" aria-label="返回" class="picker-back">${ico('next')}</button><b>选择${title}</b></div>
  <div class="pick-scroll" role="group" aria-label="${title}">${list.map(([v,name,sub],index)=>
   `<button type="button" class="pick-item" data-index="${index}" aria-pressed="${control.value===v}"><span>${h(name)}${sub?`<small>${h(sub)}</small>`:''}</span>${control.value===v?ico('tick'):''}</button>`).join('')}</div>`
  panel.hidden=false
  if(quick){
   panel.querySelector('.picker-header').remove()
   document.addEventListener('pointerdown',outside,true)
   document.addEventListener('focusin',outside)
   window.addEventListener('resize',position)
   form.closest('#dock').addEventListener('scroll',position)
   position()
  }else{
   form.classList.add('picking')
   panel.querySelector('.picker-back').onclick=()=>close()
  }
  for(const b of panel.querySelectorAll('[data-index]'))b.onclick=()=>{
   control.value=list[Number(b.dataset.index)][0]
   close()
   control.dispatchEvent(new Event('change',{bubbles:true}))
   sync()
  }
  const active=panel.querySelector('[aria-pressed=true]')||panel.querySelector('[data-index]')
  active.focus({preventScroll:true})
  if(quick){
   const scroller=panel.querySelector('.pick-scroll')
   scroller.scrollTop=active.offsetTop-scroller.clientHeight/2+active.offsetHeight/2
  }else active.scrollIntoView({block:'nearest'})
 }
 for(const row of form.querySelectorAll('[data-pick]'))row.onclick=()=>open(row)
 form.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&close()){e.preventDefault();e.stopPropagation()}
  if(current&&['ArrowUp','ArrowDown'].includes(e.key)){
   const buttons=[...panel.querySelectorAll('.pick-item')]
   const i=buttons.indexOf(document.activeElement)
   e.preventDefault()
   buttons[(i+buttons.length+(e.key==='ArrowDown'?1:-1))%buttons.length].focus()
  }
 })
 form.closePicker=close
 form.syncChoices=sync
 sync()
}
function choices(){
 const plain=arr=>arr.map(v=>[v,v])
 const trips=[...book.trips].sort((a,b)=>b.start.localeCompare(a.start))
 return {cat:plain(cats),mode:plain(modes),type:plain(types),payer:plain(payers),
 trip:[['','日常'],...trips.map(t=>[t.id,t.name,t.start+(t.start===t.end?'':' 至 '+t.end)])]}
}
function fields(x,fixed=false){
 return `<div class="fields">
 <div class="fields-body"><div class="spend-fields">
 ${fixed?`<div class="choice-row locked">${ico('case')}<span>行程</span><b>${h(book.trips.find(t=>t.id===ui.trip)?.name)}</b></div>`:choiceField('行程','trip',x.trip,'case')}
 ${choiceField('分类','cat',x.cat,'tiles')}
 ${choiceField('付款人','payer',x.payer,'pay')}
 ${choiceField('报销','mode',x.mode,'file')}
 </div><div class="extra-fields">
 ${fixed?'':choiceField('类型','type',x.type,'chart')}
 ${field('日期','day',x.day,'date')}
 </div></div>
 <div class="choices" hidden></div></div>`
}
function amount(s,zero=false){
 if(!/^\d{1,8}(\.\d{1,2})?$/.test(s.trim())||(!zero&&Number(s)<=0))throw Error('请填写有效金额，最多两位小数。')
 return Math.round(Number(s)*100)
}
function opening(){
 show('初始经费','<p>填写开始记账前可用的经费。之后收到的拨款单独记为「经费拨入」。</p>'+field('期初可用金额（元）','opening',book.opening==null?'':book.opening/100,'text','inputmode="decimal"'),v=>commit({...book,opening:amount(v.opening,true)},'已更新初始经费'))
}
function tripEdit(t){
 show(t?'编辑行程':'新行程',field('目的地或事项','name',t?.name||'','text','placeholder="例如，苏州调研"')+'<div class="grid">'+field('出发','start',t?.start||day(),'date')+field('返回','end',t?.end||day(),'date')+'</div><p id="estimate"></p>'+(t?btn('removeTrip:'+t.id,'删除行程','link warn'):''),v=>{
  if(!v.name.trim()||v.end<v.start)throw Error('请填写行程名称，返回日期不能早于出发。')
  const tr={...v,name:v.name.trim(),id:t?.id||id()}
  commit({...book,trips:[tr,...book.trips.filter(a=>a.id!==tr.id)]},t?'行程已保存':'已记住 · '+tr.name,()=>{
   if(!t)quickDefaults.pick('trip',tr.id,book.trips)
  })
 })
 const start=$('[name=start]'),end=$('[name=end]')
 function update(){const val=calc({start:start.value,end:end.value});$('#estimate').textContent=val>0?'预计补贴 '+money(val):'请检查日期'}
 start.onchange=()=>{if(end.value<start.value)end.value=start.value;update()};end.onchange=update;update()
}
function entry(old){
 const x=old
 let file=x.file||null
 show('编辑记录',
 '<div class="grid">'+field('事项','name',x.name)+field('金额（元）','value',x.value/100,'text','inputmode="decimal"')+'</div>'+fields(x)+'<p id="impact" class="note"></p><div id="receipt"></div>'+btn('remove:'+x.id,'删除记录','link warn'),v=>{
   const item={...v,id:x.id,value:amount(v.value),name:v.name.trim(),file}
   if(!item.name)throw Error('请填入事项。')
   if(item.type!=='支出')Object.assign(item,{mode:'不报销',payer:payers[0],trip:'',cat:'其他'})
   const others=book.items.filter(a=>a.id!==x.id)
   if(others.some(a=>a.value===item.value&&a.type===item.type&&a.day===item.day&&a.name===item.name)&&!confirm('当天有同名同额记录。确定是另一笔吗？'))return
   if(spend(item)&&item.mode==='已收回'&&old.mode!=='已收回'&&!confirm('已核实银行到账并'+(personal(item)?'收回个人垫付':'将款项回补经费')+'？'))return

   commit({...book,items:[item,...others]},'修改已保存')

 },'保存修改')
 const form=$('dialog form')
 bindChoices(form,choices())
 function impact(){
  const a=Object.fromEntries(new FormData(form))
  form.querySelector('.spend-fields').hidden=!spend(a)
  $('#impact').textContent=!spend(a)?a.type==='经费拨入'?'计入经费。已报销回款请更新原支出，避免重复记账。':'收入单列，不计入经费。':personal(a)?'个人垫付，不扣经费。':a.mode==='已收回'?'已收回并回补经费，净支出为零。':'从经费扣除一次，补票时不重复扣款。'
 }
 function receipt(){
  $('#receipt').innerHTML=file?`${file.url.startsWith('data:image/')?'<img alt="凭证预览" src="'+file.url+'">':''}<div class="row"><small class="grow">${h(file.name)}</small>${btn('detach','移除凭证')}</div>`:btn('attachIn','附一张图片或 PDF','soft wide')
 }
 actions.detach=()=>{file=null;receipt()}
 actions.attachIn=()=>pick(false,async f=>{
  const result=await readFile(f)
  if(form.isConnected){file=result;receipt()}
 })
 form.onchange=impact;impact();receipt()

}
function pick(json,callback){
 const input=$('#pick')
 input.value='';input.accept=json?'.json,application/json':'image/jpeg,image/png,image/webp,application/pdf'
 input.onchange=async()=>{try{if(input.files[0])await callback(input.files[0])}catch(e){fail(e)}}
 input.click()
}
function restore(){pick(true,async f=>{
 if(f.size>22000000)throw Error('备份过大。')
 let b;try{b=JSON.parse(await f.text())}catch(e){throw Error('无法读取，请使用本应用导出的 JSON 备份。')}
 if(b?.format==='tripbook-changes-v1')throw Error('这是变更文件。恢复整本时请选择名称含 full 或完整的备份。')
 validate(b)
 if(confirm('恢复 '+b.items.length+' 条记录和 '+b.trips.length+' 趟行程，将替换本机当前账本。继续吗？')){
  commit(b,'备份已恢复',()=>{ui.reset();drafts.clear();quickDefaults.clear()})
 }
})}
const actions={
 ...sharingActions,
 close:()=>dlg.close(),opening,restore,
 releases:()=>native.releases(),
 tab:i=>{
  const next=Number(i)
  if(next===ui.tab&&ui.trip){go(1);return}
  go(next,next===1?ui.lastTrip:'')
 },
 settings,
 tripEdit:i=>tripEdit(book.trips.find(t=>t.id===i)),
 trip:i=>{if(i)quickDefaults.pick('trip',i,book.trips);go(1,i||'')},
 item:toggleEntry,
 edit:i=>entry(book.items.find(x=>x.id===i)),
 undo:()=>{
  if(!undo)return
  rememberPosition()
  book=store.write(undo)
  undo=null
  if(ui.lastTrip&&!book.trips.some(t=>t.id===ui.lastTrip)){
   if(ui.trip)ui.navigate(1)
   ui.lastTrip=''
  }
  draw();notice('已撤销')
 },
 remove:i=>{if(confirm('删除这笔记录和所附凭证？'))commit({...book,items:book.items.filter(x=>x.id!==i)},'记录已删除')},
 removeTrip:i=>{if(confirm('删除行程？已记支出将保留在日常。'))commit({...book,trips:book.trips.filter(t=>t.id!==i),items:book.items.map(x=>x.trip===i?{...x,trip:''}:x)},'行程已删除')}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-op]')
 if(!b)return
 const [action,k]=b.dataset.op.split(':')
 try{actions[action](k)}catch(err){fail(err)}
})
try{
 book=store.load()
 draw()
}catch(e){$('main').textContent='未能安全读取本地账本，已停止写入。请保留应用数据，检查存储权限。'}
