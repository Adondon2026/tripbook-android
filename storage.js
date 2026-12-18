// One validated snapshot, keeping the existing Android and backup format.
function ledgerStore(bridge){
 const key='tripbook-pocket-v1'
 let readable=false
 return {
  load(){
   const raw=bridge?bridge.read():localStorage.getItem(key)
   const data=raw?validate(JSON.parse(raw)):empty()
   readable=true
   return data
  },
  write(next){
   if(!readable)throw Error('读取异常，已停止写入。请先检查原始数据。')
   const raw=JSON.stringify(validate(next))
   try{
    if(bridge){if(!bridge.save(raw))throw Error()}
    else localStorage.setItem(key,raw)
   }catch(e){throw Error('保存失败，请检查空间或减小附件。原记录和输入已保留。')}
   return next
  }
 }
}
