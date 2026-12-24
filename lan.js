// Desktop supplies trip names and dates only. Local entries remain authoritative.
let peer=null, sending=null, picked=null
function syncPreview(){
 const items=book.items.filter(x=>picked?.has(x.id))
 const ids=new Set(items.map(x=>x.trip))
 const trips=book.trips.filter(t=>ids.has(t.id))
 const line=(id,name,extra,checked)=>`<label class="lan-row"><input type="checkbox" value="${h(id)}" ${checked?'checked':''}><span>${h(name)}<small>${h(extra)}</small></span></label>`
 const offers=peer?.offers||[]
 const options=offers.map(t=>line(t.id,t.name,t.start+' 至 '+t.end,false)).join('')
 const out=picked?`<div class="note">发送 ${items.length} 笔流水 · ${trips.length} 个行程</div>`:
  `<div class="lan-list"><b>发送到电脑</b>${book.trips.map(t=>line(t.id,t.name,t.start+' · '+book.items.filter(x=>x.trip===t.id).length+' 笔',false)).join('')}
    ${book.items.some(x=>!x.trip)?line('','日常','含未归入行程的收支',false):''}</div>`
 show('电脑同步',`<div class="row between"><b>${peer?'已连接 '+h(peer.ip):'扫描差旅簿的配对码'}</b>${btn('scanPC',peer?'重新扫码':'扫码配对','soft')}</div>
 ${peer?out+(options?'<div class="lan-list receive-list"><b>接收电脑行程</b>'+options+'</div>':''):'<p>电脑打开「手机同步」，两端连接同一局域网。</p>'}
 <div id="lanResult" role="status"></div>`,peer?(_,form)=>{
   if(sending)return
   const take=selector=>new Set(Array.from(form.querySelectorAll(selector),el=>el.value))
   const dest=take('.lan-list:not(.receive-list) input:checked')
   const incoming=take('.receive-list input:checked')
   const rows=picked?items:book.items.filter(x=>dest.has(x.trip))
   const outgoing=picked?trips:book.trips.filter(t=>dest.has(t.id))
   const receive=offers.filter(t=>incoming.has(t.id))
   if(!rows.length&&!outgoing.length&&!receive.length)throw Error('请勾选要同步的内容。')
   const next=mergeOffers(book,receive)
   const data={
     trips:outgoing.map(t=>({id:t.id,name:t.name,start:t.start,end:t.end,
       desktop:offers.find(o=>o.id===(t.desktop||t.id))?.id||''})),
     items:rows.map(({id,name,day,type,cat,mode,payer,trip,value})=>({id,name,day,type,cat,mode,payer,trip,value}))
   }
   sending={before:book,next,received:receive.length}
   $('#lanResult').textContent='正在同步…'
   for(const b of dlg.querySelectorAll('button,input'))b.disabled=true
   native.sendLan(JSON.stringify(data))
 }:null,'同步所选')
}
function mergeOffers(data,offers){
 const trips=[...data.trips]
 for(const t of offers){
  if(typeof t.id!=='string'||!/^[a-f0-9]{1,32}$/.test(t.id))throw Error('电脑行程编号无效。')
  let i=trips.findIndex(a=>a.desktop===t.id||a.id===t.id)
  if(i<0){
   const same=trips.filter(a=>!a.desktop&&a.name===t.name&&a.start===t.start&&a.end===t.end)
   if(same.length>1)throw Error('有多个同名同日期行程，请先改名区分。')
   if(same.length)i=trips.indexOf(same[0])
  }
  const local=i>=0?trips[i]:null
  const next={id:local?.id||t.id,name:t.name,start:t.start,end:t.end,desktop:t.id}
  if(local){
   if((local.name!==t.name||local.start!==t.start||local.end!==t.end)&&!confirm('用电脑上的「'+t.name+'」及日期更新「'+local.name+'」？'))throw Error('已取消同步')
   trips[i]=next
  }else trips.unshift(next)
 }
 return validate({...data,trips})
}
window.lanReply=reply=>{
 const job=sending
 sending=null
 if(reply.error){
  peer=null
  if(dlg.open&&$('#lanResult')){syncPreview();fail(Error(reply.error))}
  else notice(reply.error)
  return
 }
 if(reply.offers){
  peer=reply
  syncPreview()
  return
 }
 if(!job)return
 try{
  const result='电脑新增 '+reply.added+'、更新 '+reply.updated+' 条'+(job.received?'，接收 '+job.received+' 个行程':'')
  if(job.received){
   if(book!==job.before)throw Error('电脑已收到数据，手机账本有变化，请重新接收行程。')
   if(JSON.stringify(job.next.trips)!==JSON.stringify(book.trips))commit(job.next,'行程已同步')
  }
  if(batchState)leaveBatch()
  picked=null
  show('同步完成','<p>'+h(result)+'</p>'+btn('close','完成','primary'))
 }catch(err){if(!dlg.open)show('同步结果','');fail(err)}
}
const lanActions={
 computer:()=>{picked=null;syncPreview()},
 sendSelected:()=>{picked=new Set(batchState.ids);syncPreview()},
 scanPC:()=>native.scan()
}
