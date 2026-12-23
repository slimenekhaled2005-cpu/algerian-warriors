// Sandboxed Meta bridge. Acknowledgement means local SDK acceptance, not Meta receipt.
const pixel=document.currentScript.dataset.pixel;
const origin=new URL(location.href).origin;
const allowed=new Set(['PageView','ViewContent','InitiateCheckout','OrderPlaced']);
const pending=new Map(),accepted=new Set();
let loading=false,ready=false;
function reply(type,id){parent.postMessage({awMeta:type,id},origin)}
function flush(){
  if(!ready||typeof window.fbq?.callMethod!=='function')return;
  for(const [id,data] of pending){
    try{window.fbq(data.name==='OrderPlaced'?'trackCustom':'track',data.name,data.params,{eventID:id});}
    catch{continue;}
    pending.delete(id);accepted.add(id);reply('accepted',id);
  }
}
addEventListener('message',({source,origin:sender,data})=>{
  if(source!==parent||sender!==origin||!allowed.has(data?.name)||typeof data.id!=='string'||data.id.length>128)return;
  if(accepted.has(data.id)){reply('accepted',data.id);return;}
  if(pending.size>=32&&!pending.has(data.id))return;
  pending.set(data.id,data);
  if(!loading){
    loading=true;
    const fbq=window.fbq=function(){fbq.callMethod?fbq.callMethod.apply(fbq,arguments):fbq.queue.push(arguments);};
    window._fbq=fbq;fbq.push=fbq;fbq.loaded=true;fbq.version='2.0';fbq.queue=[];
    fbq('set','autoConfig',false,pixel);fbq('init',pixel);
    const script=document.createElement('script');script.async=true;
    script.onload=()=>{ready=true;flush();};
    script.onerror=()=>{pending.clear();reply('unavailable');};
    script.src='https://connect.facebook.net/en_US/fbevents.js';document.head.append(script);
  }
  flush();
});
reply('ready');
