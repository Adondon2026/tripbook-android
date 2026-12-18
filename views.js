// Shared presentation for both entry points. Only actions change state.
const head=(name,action='')=>`<div class="row between head"><h2>${name}</h2>${action}</div>`
const blank=(name,s,k='file')=>`<div class="empty"><span class="tile">${ico(k)}</span><b>${name}</b><p>${s}</p></div>`
const badge=n=>n>99?'99+':n
const iconFor=cat=>({'交通':'car','餐饮':'cup','住宿':'case','软件服务':'tiles','设备耗材':'box'})[cat]||'file'
const shortDay=s=>s.slice(5).replace('-','/')
const dateName=(s,today)=>s===today?'今天':Date.parse(today)-Date.parse(s)===86400000?'昨天':s.slice(0,4)===today.slice(0,4)?shortDay(s):s.replaceAll('-','/')
function segments(counts,stage){
 return `<div class="segments" role="radiogroup" aria-label="按报销状态筛选">${stages.map((s,i)=>
  `<label><input type="radio" name="stage" value="${s}" aria-label="${s}，${counts[i]} 笔" ${stage===s?'checked':''}>
  <span>${s}<small class="${i===1&&counts[i]?'needs':''}">${badge(counts[i])}</small></span></label>`
 ).join('')}</div>`
}
function itemRow(x,byID,trip,expanded){
 const income=!spend(x),status=income?x.type:x.mode
 const context=byID.get(x.trip)?.name||'日常'
 const summary=income?x.type==='其他收入'?'不计入经费':'计入经费':[trip?x.cat:context,x.payer].join(' · ')
 const state=check(x)?'warn':income||x.mode==='已收回'?'ok':''
 const facts=income?[x.day,status]:[x.day,context,x.cat,x.payer]
 return `<article class="entry">
 <button class="item" data-op="item:${x.id}" aria-expanded="${expanded}" aria-controls="info-${x.id}">
  <span class="tile">${ico(income?'pay':iconFor(x.cat))}</span>
  <span class="grow"><b class="cut">${h(x.name)}</b><small class="cut">${h(summary)}${x.file?' · 有凭证':''}</small></span>
  <span class="right"><b>${income?'+':'−'}${money(x.value)}</b><small class="${state}">${status}</small></span>
 </button>
 <div id="info-${x.id}" class="facts" ${expanded?'':'hidden'}>
  <b>${h(x.name)}</b><p>${h(facts.join(' · '))}</p>
  <div class="row between"><span class="cut">${x.file?h(x.file.name):''}</span>${btn('edit:'+x.id,'编辑记录','link')}</div>
 </div></article>`
}
function groups(list,view,today){
 const {stage,trip}=view
 if(!list.entries.length){
  const title=stage==='全部'?'还没有记录':({待判断:'没有待判断的支出',待报销:'没有待报销的支出',等回款:'没有等待回款的支出'})[stage]
  return blank(title,stage==='全部'?(trip?'本趟没有消费也可以单独计补贴':'在底栏输入事项和金额即可记账'):'选择「全部」查看其他记录')
 }
 let last='',html=''
 for(const x of list.entries){
  if(x.day!==last){
   if(last)html+='</div>'
   html+=`<h2 class="date">${dateName(x.day,today)}</h2><div class="card entries">`
   last=x.day
  }
  html+=itemRow(x,list.byID,trip,view.current.open.has(x.id))
 }
 return html+'</div>'
}
function balance(label,amount,left,right){
 return `<section class="balance">
  <h2>${label}</h2>
  ${amount===null?btn('opening','设置初始经费 '+ico('next'),'primary start'):`<div class="big ${amount.length>11?'smaller':''}">${amount}</div>`}
  <div class="cols">${[left,right].map(([key,value])=>`<div><small>${key}</small><b>${value}</b></div>`).join('')}</div>
 </section>`
}
function ledgerPage(data,view,today){
 const list=ledgerList(data,view.trip,view.stage)
 const t=list.byID.get(view.trip)
 let top
 if(t){
  const range=shortDay(t.start)+(t.start===t.end?'':' – '+shortDay(t.end))
  top=balance('本趟支出 · '+list.counts[0]+' 笔',money(list.total),['行程日期',range],['预计补贴 · '+duration(t)+' 天',money(calc(t))])
 }else{
  const a=balances(data)
  top=balance('经费可用余额',data.opening!==null||a.fund>0?money(a.available):null,['待回补经费',money(a.out)],['个人待收回',money(a.mine)])
 }
 return top+segments(list.counts,view.stage)+`<section id="records" aria-label="流水">${groups(list,view,today)}</section>`
}
function tripPage(data,preferred,today){
 const all=tripSummaries(data)
 if(!all.length)return blank('还没有行程','点右上角「新行程」，记录一次出差。','case')
 const sections=[['进行中',t=>t.start<=today&&today<=t.end],['即将出发',t=>t.start>today],['已结束',t=>t.end<today]]
 return sections.map(([name,test])=>{
  const rows=all.filter(test)
  if(name==='即将出发')rows.reverse()
  return rows.length?head(name)+'<div class="card entries">'+rows.map(t=>
   btn('trip:'+t.id,`<span class="tile">${ico('case')}</span><span class="grow"><b class="cut">${h(t.name)}</b>
   <small>${t.start} · ${duration(t)} 天</small></span>
   <span class="right"><b>${money(t.spent)}</b><small class="${preferred===t.id?'active-trip':''}">${preferred===t.id?'默认行程':t.count+' 笔支出'}</small></span>${ico('next')}`,'item')).join('')+'</div>':''
 }).join('')+`<details class="explain"><summary>补贴怎么算</summary><p>首尾都计入。一天 500 元，两天合计 600 元，三天起每天 250 元。预计补贴不自动计入经费。</p></details>`
}
function statsPage(data){
 const s=balances(data)
 const line=(label,n)=>`<div class="breakdown"><span>${label}</span><b>${money(n)}</b></div>`
 const bars=s.categories.sort((a,b)=>b.value-a.value).map(c=>`<div class="metric">
  <div class="breakdown"><span>${ico(iconFor(c.name))}${c.name}</span><b>${money(c.value)}</b></div>
  <div class="track"><i style="width:${s.gross?100*c.value/s.gross:0}%"></i></div></div>`).join('')
 return balance('经费净支出',money(s.paid),['初始经费与拨入',money(s.fund)],['可用余额',money(s.available)])+
 head('经费净支出明细',btn('opening','调整初始经费'))+'<div class="card">'+line('不报销',s.nonclaim)+line('待判断',s.uncertain)+line('待报销与等回款',s.out)+'</div>'+
 head('累计消费',money(s.gross))+'<p class="caption">含个人垫付和已收回的支出</p><div class="card">'+bars+'</div>'+head('其他收入')+'<div class="card">'+line('不计入经费',s.income)+'</div>'
}
function topBar(data,view){
 const t=data.trips.find(t=>t.id===view.trip)
 const title=t?h(t.name):['差旅记账本','行程','统计'][view.tab]
 const lead=t?btn('trip',ico('next'),'icon back','全部行程'):`<span class="mark">${ico(['case','case','chart'][view.tab])}</span>`
 const action=view.tab===1?(t?btn('tripEdit:'+t.id,'编辑行程'):btn('tripEdit','＋ 新行程','soft')):button('settings','settings','设置与备份')
 return `<div class="row grow">${lead}<div class="grow"><div role="status" id="notice" hidden></div><h1 class="cut">${title}</h1></div></div>
 <div class="row actions"><button data-op="undo" id="undoLast" class="link" hidden>撤销</button><button class="soft" data-op="install" id="updateNotice" hidden></button>${view.tab===0||t?btn('batch','批量','link batch-start'):''}${action}</div>`
}
