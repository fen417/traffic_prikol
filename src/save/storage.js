const DB='interchange-saves',STORE='slots';
function db(){return new Promise((resolve,reject)=>{let r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE)};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function access(mode,fn){let d=await db();return new Promise((resolve,reject)=>{let tx=d.transaction(STORE,mode),r=fn(tx.objectStore(STORE));tx.oncomplete=()=>{d.close();resolve(r.result)};tx.onerror=()=>{d.close();reject(tx.error)};tx.onabort=()=>{d.close();reject(tx.error)}})}
export const put=(slot,state)=>access('readwrite',s=>s.put({date:Date.now(),state},slot));
export const get=slot=>access('readonly',s=>s.get(slot));
export const del=slot=>access('readwrite',s=>s.delete(slot));
export function download(data,name){let url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
