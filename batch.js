// Keep the original list in place. A selection never spans two filters or trips.
let batchState=null
const batchFields={trip:['行程','case'],cat:['分类','tiles'],payer:['付款人','pay'],mode:['报销','file']}
function refreshBatchButton(){
 const start=$('.batch-start')
 if(start)start.hidden=!$('#records .entry')
}
function startBatch(){
 const entries=ledgerList(book,ui.trip,ui.stage).entries
 if(!entries.length)return
 $('#quick')?.closePicker(false)
 rememberPosition()
 const edge=$('.segments').getBoundingClientRect().bottom
 const firstVisible=[...document.querySelectorAll('#records .item')].find(row=>row.getBoundingClientRect().bottom>edge)
 const scope=book.trips.find(t=>t.id===ui.trip)?.name||'账本'
 batchState={entries,ids:new Set()}
 const heading=document.createElement('div')
 heading.className='batch-heading'
 heading.innerHTML=`<div class="row">${btn('cancelBatch','取消')}
  <div class="grow"><h2 id="selectedCount"></h2><small class="cut">${h(scope)} · ${ui.stage} ${entries.length} 笔</small></div>
  ${btn('allBatch','全选')}</div><div id="selectedTotals" role="status" aria-atomic="true"></div>`
 $('header').append(heading)
 const bar=$('#batchBar')
 bar.innerHTML='<div id="batchHint" role="status" hidden></div><div class="row">'+
  Object.entries(batchFields).map(([key,[name,icon]])=>btn('batchField:'+key,ico(icon)+name,'batch-field')).join('')+
  moreMenu('deleteBatch','删除记录')+'</div>'
 if(native)bar.querySelector('.more-menu').insertAdjacentHTML('afterbegin',btn('sendSelected','同步到电脑','soft send-selected'))
 bar.hidden=false
 for(const row of document.querySelectorAll('#records .item')){
  row.removeAttribute('aria-expanded')
  row.setAttribute('aria-pressed','false')
 }
 document.body.classList.add('selecting')
 if(firstVisible&&$('main').scrollTop)firstVisible.scrollIntoView({block:'start'})
 else $('main').scrollTop=0
 updateSelection()
}
function leaveBatch(redraw=true){
 batchState=null
 document.body.classList.remove('selecting')
 $('#batchBar').hidden=true
 $('#batchBar').innerHTML=''
 if(redraw)draw()
}
function updateSelection(){
 const {ids,entries}=batchState
 const {expense,income}=selectionTotals(entries,ids)
 $('#selectedCount').textContent='已选 '+ids.size+' 笔'
 const total=(label,value,cls='')=>`<span>${label} <b class="${cls}">${money(value)}</b></span>`
 const mixed=expense&&income
 const totals=$('#selectedTotals')
 totals.innerHTML=(expense||!income?total(!ids.size?'合计':mixed?'支出':'支出合计',expense):'')+
  (income?total(mixed?'收入':'收入合计',income,'ok'):'')
 totals.setAttribute('aria-label',[$('#selectedCount'),...totals.children].map(el=>el.textContent).join('，'))
 $('[data-op=allBatch]').textContent=ids.size===entries.length?'取消全选':'全选'
 for(const b of document.querySelectorAll('.batch-field'))b.disabled=!ids.size||!!income
 const hint=$('#batchHint')
 hint.hidden=!income
 hint.textContent=income?'仅支出可批量修改':''
 $('#batchBar .more-menu').inert=!ids.size
}
function selectRecord(id){
 const {ids,entries}=batchState
 const row=entries.find(x=>x.id===id)
 if(!row)return
 const add=!ids.has(id)
 if(add)ids.add(id)
 else ids.delete(id)
 $('[data-op="item:'+id+'"]').setAttribute('aria-pressed',String(add))
 updateSelection()
}
function selectAll(){
 const {entries,ids}=batchState
 const add=ids.size!==entries.length
 batchState.ids=new Set(add?entries.map(x=>x.id):[])
 for(const row of document.querySelectorAll('#records .item'))row.setAttribute('aria-pressed',String(add))
 updateSelection()
}
function editBatch(key){
 const {entries,ids}=batchState
 const options=choices()[key],target=entries.filter(x=>ids.has(x.id))
 if(!target.length||!target.every(spend))return
 const counts=new Map()
 for(const x of target)counts.set(x[key],(counts.get(x[key])||0)+1)
 const body=options.map(([v,name,sub],i)=>
  `<button class="pick-item" type="button" data-index="${i}" aria-pressed="${counts.get(v)===ids.size}">
   <span>${h(name)}${sub?`<small>${h(sub)}</small>`:''}</span>${ico('tick')}</button>`).join('')
 let choice
 show('修改'+batchFields[key][0]+' · '+ids.size+' 笔','<div class="pick-scroll">'+body+'</div>',()=>{
  if(!choice)return
  const {next,changed}=batchChange(book,ui.trip,ui.stage,ids,key,choice[0])
  if(!changed.length)return
  if(key==='mode'&&choice[0]==='已收回'&&!confirm('确认 '+changed.length+' 笔共 '+money(sumOf(changed,spend))+' 已到账？'))return
  commit(next,'已修改 '+changed.length+' 笔')
 },'保存修改')
 dlg.className='batch-edit'
 const save=$('dialog .primary')
 save.disabled=true
 const rows=dlg.querySelectorAll('[data-index]')
 for(const row of rows)row.onclick=()=>{
  choice=options[Number(row.dataset.index)]
  for(const b of rows)b.setAttribute('aria-pressed',String(b===row))
  const n=ids.size-(counts.get(choice[0])||0)
  save.disabled=!n
  save.textContent=n?'保存修改 · '+n+' 笔':'未作修改'
 }
}
function deleteRecords(ids){
 const {next,changed}=batchChange(book,ui.trip,ui.stage,ids,'delete')
 const files=changed.filter(x=>x.file).length
 const title=changed.length===1?'「'+changed[0].name+'」':changed.length+' 笔记录'
 if(confirm('删除'+title+(files?'和 '+files+' 份凭证':'')+'？'))commit(next,'已删除 '+changed.length+' 笔')
}
const batchActions={batch:startBatch,cancelBatch:()=>leaveBatch(),allBatch:selectAll,batchField:editBatch,deleteBatch:()=>deleteRecords(batchState.ids)}
