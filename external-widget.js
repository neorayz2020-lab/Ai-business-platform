(()=>{'use strict';
 const script=document.currentScript;if(!script)return;
 const base=new URL(script.src),id=base.searchParams.get('id');
 if(!/^[a-f0-9-]{36}$/.test(id)||document.querySelector('[data-nova-widget]'))return;
 const api=(route)=>base.origin+'/api/external-widget-'+route+'?id='+encodeURIComponent(id);
 const post=async payload=>{const r=await fetch(api('event'),{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:true,signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('לא נשלח');};
 const start=async()=>{
 try{
 const r=await fetch(api('config'),{credentials:'omit',signal:AbortSignal.timeout(5000)});if(!r.ok)return;
 const cfg=await r.json();const host=document.createElement('div');host.dataset.novaWidget='';const root=host.attachShadow({mode:'closed'});
 const style=document.createElement('style');style.textContent=':host{all:initial;position:fixed;bottom:16px;left:16px;z-index:100000;width:min(290px,calc(100vw - 32px));font:14px system-ui;color:#17232b;direction:rtl} section{background:#fff;color:#17232b;box-shadow:0 3px 20px #0003;border-radius:12px;padding:10px;max-height:75vh;overflow:auto} button,a,input,textarea{font:inherit;box-sizing:border-box} button,a{display:inline-block;margin:3px;padding:8px;border:0;border-radius:6px;background:#17232b;color:#fff;cursor:pointer;text-decoration:none} input:not([type=checkbox]),textarea{display:block;width:100%;margin:6px 0;padding:6px;border:1px solid #666;border-radius:4px} label{display:block;margin:6px 0} p{margin:6px 0;overflow-wrap:anywhere}';root.append(style);
 const panel=document.createElement('section');root.append(panel);const add=(tag,text,parent=panel)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const link=(text,url,parent=panel)=>{const e=add('a',text,parent);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;};
 if(cfg.banner)add('p',cfg.banner);
 const wa=cfg.whatsapp&&/^[1-9]\d{7,14}$/.test(cfg.whatsapp)?link('וואטסאפ','https://wa.me/'+cfg.whatsapp):null;
 if(wa)wa.dataset.novaAction='whatsapp';
 if(cfg.instagram&&/^[\w.]{1,30}$/.test(cfg.instagram))link('אינסטגרם','https://www.instagram.com/'+cfg.instagram+'/');
 let privacy='';try{const p=new URL(cfg.privacyURL);if(p.protocol==='https:')privacy=p.href;}catch{}
 if(cfg.leads&&privacy){
  const details=add('details','');add('summary','השאירו פרטים',details);const form=add('form','',details);
  const field=(label,max)=>{const l=add('label',label,form),f=add('input','',l);f.required=true;f.maxLength=max;return f;};const name=field('שם',160),contact=field('טלפון או אימייל',200);
  const l=add('label','',form),consent=add('input','',l);consent.type='checkbox';consent.required=true;l.append(' אני מסכים להעברת פרטי הפנייה לעסק באמצעות NovaBlink. ');link('מדיניות הפרטיות',privacy,l);
  const send=add('button','שלח פנייה',form);send.type='submit';send.dataset.novaAction='lead-submit';const status=add('p','',form);status.setAttribute('role','status');
  form.addEventListener('submit',async e=>{e.preventDefault();if(!consent.checked)return;send.disabled=true;try{await post({kind:'lead',consent:true,name:name.value,contact:contact.value});status.textContent='הפנייה נשלחה';form.reset();}catch{status.textContent='לא הצלחנו לשלוח. אפשר לנסות שוב.';}finally{send.disabled=false;}});
 }
 if(cfg.analytics&&privacy){const box=add('div','');add('p','לאפשר מדידת כניסה אנונימית? אין עוגיות או מזהה מבקר.',box);link('מדיניות הפרטיות',privacy,box);const yes=add('button','אפשר',box),no=add('button','לא עכשיו',box);yes.type=no.type='button';yes.dataset.novaAction='analytics-accept';no.dataset.novaAction='analytics-decline';let sent=false,session='',heartbeat=null,enabled=false;
 yes.onclick=async()=>{if(sent)return;sent=true;session=crypto.randomUUID();try{
  await post({kind:'entry',session,consent:true});enabled=true;box.replaceChildren();const stop=add('button','בטל הסכמת מדידה',box);stop.type='button';stop.dataset.novaAction='analytics-revoke';
  const event=(kind,extra={})=>enabled?post({kind,session,consent:true,...extra}).catch(()=>{}):Promise.resolve();
  heartbeat=setInterval(()=>{if(!document.hidden)event('heartbeat');},30000);
  const visibility=()=>event(document.hidden?'exit':'heartbeat'),leave=()=>event('exit');
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);
  const cart=e=>{const d=e.detail||{};if(cfg.commerce&&['product_view','add','remove','cart_summary','checkout','whatsapp_click'].includes(d.kind)){event(d.kind,{product:d.product,quantity:d.quantity,amountMinor:d.amountMinor,currency:d.currency});}};
  window.addEventListener('novablink:commerce',cart);
  const clickedWA=()=>{if(cfg.commerce)event('whatsapp_click');};wa?.addEventListener('click',clickedWA);
  stop.onclick=()=>{event('exit');enabled=false;clearInterval(heartbeat);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',leave);window.removeEventListener('novablink:commerce',cart);wa?.removeEventListener('click',clickedWA);box.remove();};
 }catch{sent=false;}};no.onclick=()=>box.remove();}
 if(!panel.children.length)return;
 document.body.append(host);
 }catch{/* External website stays functional when the service fails. */}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
