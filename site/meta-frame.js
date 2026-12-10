// This sandbox has an opaque origin and cannot access checkout fields or parent URLs.
const pixel=document.currentScript.dataset.pixel;
let active=false;
const allowed=new Set(['PageView','ViewContent','InitiateCheckout','OrderPlaced']);
addEventListener('message',({source,origin,data})=>{
  if(source!==parent || origin!==new URL(location.href).origin || !allowed.has(data?.name)) return;
  if(!active) {
    active=true;
    const fbq=window.fbq=function(){fbq.callMethod ? fbq.callMethod.apply(fbq,arguments) : fbq.queue.push(arguments);};
    window._fbq=fbq; fbq.push=fbq; fbq.loaded=true; fbq.version='2.0'; fbq.queue=[];
    fbq('set','autoConfig',false,pixel);
    fbq('init',pixel);
    const script=document.createElement('script');script.async=true;
    script.src='https://connect.facebook.net/en_US/fbevents.js'; document.head.append(script);
  }
  window.fbq(data.name==='OrderPlaced'?'trackCustom':'track',data.name,data.params,{eventID:data.id});
});
