// Export history is local metadata, never part of a shared file.
const exportKey='tripbook.export.v1'
let staged=null
async function fingerprint(data){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}
async function diffSinceExport(current){
 let last=null
 try{last=JSON.parse(localStorage.getItem(exportKey))}catch(_){}
 const now={date:new Date().toISOString(),items:{},trips:{},opening:current.opening}
 const delta={format:'tripbook-changes-v1',since:last?.date||null,created:now.date,items:[],trips:[],deleted:{}}
 let count=0
 for(const table of ['items','trips']){
  for(const x of current[table]){
   const f=await fingerprint(x)
   now[table][x.id]=f
   if(last?.[table]?.[x.id]!==f){delta[table].push(x);count++}
  }
  delta.deleted[table]=Object.keys(last?.[table]||{}).filter(k=>!now[table][k])
  count+=delta.deleted[table].length
 }
 if((last?.opening??null)!==current.opening){delta.opening=current.opening;count++}
 delta.tripNames=Object.fromEntries(current.trips.filter(t=>delta.items.some(x=>x.trip===t.id)).map(t=>[t.id,t.name]))
 return {now,delta,count}
}
function showUpdate(){
 const icon=$('[data-op=settings]')
 if(!icon||!native?.updateStatus)return
 const status=JSON.parse(native.updateStatus())
 icon.classList.toggle('update',!!status.latest)
 icon.setAttribute('aria-label',status.latest?'有新版 '+status.latest+'，打开设置':'设置与备份')
 const banner=$('#updateNotice')
 if(banner){
  banner.hidden=!status.latest||status.busy
  banner.textContent=status.latest?'更新 '+status.latest:''
 }
 const label=$('#updateStatus')
 if(label){
  label.textContent=status.message
  const toggle=$('[data-op=configure]')
  toggle.textContent=status.auto?'已开启':'已关闭'
  toggle.setAttribute('role','switch')
  toggle.setAttribute('aria-label','自动检查更新')
  toggle.setAttribute('aria-checked',String(status.auto))
  const main=$('#updateMain')
  main.disabled=status.busy
  main.textContent=status.busy?'检查更新中…':status.latest?'安装 '+status.latest:'立即检查'
  main.dataset.op=status.latest?'install':'checkUpdate'
 }
}
function settings(){
 const option=(op,icon,title)=>btn(op,ico(icon)+'<span class="grow">'+title+'</span>'+ico('next'),'setting')
 show('设置与备份',
  '<section class="settings-group">'+(native?option('computer','case','电脑同步'):'')+option('opening','pay','初始经费')+option('shareMenu','up','导出与分享')+option('restore','file','从完整备份恢复')+'</section>'+
  '<p>账本保存在本机，换机或卸载前请先备份。</p>'+
  (native?`<section class="settings-group"><div class="row between"><b>自动检查更新</b>${btn('configure','已开启')}</div>
  <p id="updateStatus" role="status"></p>
  <div class="grid"><button type="button" class="primary" data-op="checkUpdate" id="updateMain">立即检查</button>${btn('releases','打开发布页','soft')}</div></section>`:'')+
  '<details><summary>使用提示</summary><p>直接输入「苏州调研打车27块6」。点记到可长期选择行程或日常。点流水展开后可编辑记录。点「批量」可以一起整理多笔支出。</p></details><p>差旅记账本 v__VERSION__</p>')
 showUpdate()
}
async function shareMenu(){
 show('导出与分享','<p>正在比对记录…</p>')
 const marker=$('dialog form')
 const {delta,now,count}=await diffSinceExport(book)
 if(!marker.isConnected||!dlg.open)return
 const summary=count?`${delta.items.length} 笔账目 · ${delta.trips.length} 趟行程${delta.deleted.items.length+delta.deleted.trips.length?' · 含删除记录':''}${Object.hasOwn(delta,'opening')?' · 初始经费有变':''}`:'暂无新改动'
 const options=(type,label)=>`<div class="grid">${native?btn('wechat:'+type,'分享给微信','primary'):''}${btn('saveFile:'+type,'保存'+label,'soft')}</div>`
 show('导出与分享',`<div><h2>只发变更</h2><p>${summary}</p><p>${delta.since?'上次确认于 '+new Date(delta.since).toLocaleDateString():'首次包含已有记录'} · 不用于整本恢复</p></div>
 ${count?options('changes','变更'):''}
 <div><h2>完整备份</h2><p>全部 ${book.items.length} 笔账目和 ${book.trips.length} 趟行程，可恢复整本。</p></div>
 ${options('full','备份')}
 <p class="warn">文件含明文记录和凭证。请选自己的文件传输助手，核对收件人。</p>
 <div id="sent"></div>${btn('settings','返回设置')}`)
 function prepare(mode,via){
  const full=mode==='full'
  staged={now,book}
  const data=JSON.stringify(full?book:delta)
  if(via==='wechat')native.share(data,full)
  else if(native){
   $('#sent').textContent='正在保存…'
   native.exportBook(data)
   return
  }
  else {
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
   a.download='差旅记账本-'+(full?'完整':'变更')+'-'+day()+'.json';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  $('#sent').innerHTML='<div class="note">确认文件已发送或保存后再标记。取消分享请直接关闭。'+btn('markSent','已发送，记住本次范围','primary wide')+'</div>'
  $('#sent').scrollIntoView({block:'nearest'})
 }
 actions.wechat=type=>prepare(type,'wechat')
 actions.saveFile=type=>prepare(type,'save')
}
function savedToDevice(){
 try{sharingActions.markSent()}catch(e){fail(e)}
}
function saveCancelled(){
 staged=null
 if($('#sent'))$('#sent').textContent='保存已取消，导出范围没有改变。'
}
function shareError(message){
 staged=null
 if($('#sent'))$('#sent').innerHTML=''
 fail(Error(message))
}
const sharingActions={
 shareMenu:()=>shareMenu().catch(fail),
 markSent:()=>{
  if(!staged||staged.book!==book)throw Error('记录已更新，请重新导出。')
  localStorage.setItem(exportKey,JSON.stringify(staged.now));staged=null
  dlg.close();notice('已记录导出范围，下次只发变更')
 },
 install:()=>{
  if([...drafts.values()].some(d=>d.raw||Object.keys(d.edit).length)){
   notice('请先保存或清空未完成的记账草稿')
   if(dlg.open)dlg.close()
   return
  }
  native.install()
 },
 checkUpdate:()=>native.checkUpdate(),configure:()=>native.configure()
}
