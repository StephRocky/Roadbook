import { localOrigin } from '../packages/gifts/contract'
import { signal, pending, refresh, token } from './account'
if(__RB__ && parent!==window){
  const target=localOrigin(__RB__.main)
  parent.postMessage('ready',target)
  function deliver(){
    const raw=localStorage.getItem(signal)
    if(raw)parent.postMessage({type:'roadbook.authorization',...JSON.parse(raw)},target)
  }
  async function check(){
    deliver()
    const key=localStorage.getItem(pending)
    if(key&&token()){
      try{await refresh('/query',key,false,true);deliver()}catch{/* retry on next visit */}
    }
  }
  addEventListener('storage',e=>{if(e.key===signal)deliver()})
  addEventListener('message',e=>{if(e.origin===target&&e.source===parent&&e.data==='check')void check()})
  void check()
}
