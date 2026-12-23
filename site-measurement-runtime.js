/* This exact runtime is hash-authorized only in opted-in, explicitly reviewed public documents.
   The document retains opaque sandbox origin: no cookies, account storage or app credentials. */
function siteMeasurement(){
  const slug=location.pathname.match(/^\/s\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/)?.[1];
  if(!slug||navigator.webdriver)return;
  const he=document.documentElement.lang!=='en',t=(h,e)=>he?h:e,version=1;
  const footer=document.querySelector('footer')||document.body;
  const panel=document.createElement('section');panel.setAttribute('aria-label',t('הסכמה למדידה','Measurement preferences'));panel.style.cssText='background:#fff;color:#141414;padding:20px;line-height:1.6;border:2px solid #444;position:relative;z-index:2147483647';
  const text=document.createElement('p');text.textContent=t('אפשר למדוד ביקור וזמן משוער באתר. ללא שמירת עוגייה או פרטים אישיים. הבחירה תקפה לביקור הזה בלבד; סירוב לא ישפיע על השימוש באתר.','Optional measurement counts this visit and its approximate duration. No cookie or personal information is stored by the measurement feature. The choice applies only to this page visit; refusal does not affect use of the site.');
  const b=(label)=>{const x=document.createElement('button');x.type='button';x.textContent=label;x.style.cssText='font:inherit;min-height:44px;margin:6px;padding:8px 16px;color:#141414;background:white;border:2px solid #333;cursor:pointer';return x};
  const yes=b(t('אפשר מדידה','Allow measurement')),no=b(t('לא, תודה','No thanks')),settings=b(t('העדפות מדידה','Measurement preferences'));
  panel.append(text,yes,no);document.body.prepend(panel);footer.append(settings);settings.setAttribute('aria-expanded','true');
  let id='',began=0,active=false;
  function send(event){if(!active||!id)return;const body=JSON.stringify({slug,version,id,event,seconds:Math.min(7200,Math.max(0,Math.round((Date.now()-began)/1000)))});try{fetch(new URL('/api/site-measurement',location.href),{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'text/plain'},body,keepalive:true}).catch(()=>{});}catch(_){}}
  function display(open){panel.hidden=!open;panel.style.display=open?'block':'none';settings.setAttribute('aria-expanded',String(open));}
  yes.addEventListener('click',()=>{if(!active){try{const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");id=h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);}catch(_){return;}began=Date.now();active=true;send('start');}display(false);settings.focus();});
  no.addEventListener('click',()=>{active=false;id='';display(false);settings.focus();});
  settings.addEventListener('click',()=>{display(panel.hidden);if(!panel.hidden)no.focus();});
  window.addEventListener('pagehide',()=>send('exit'),{once:true});
}
export const SITE_MEASUREMENT_SCRIPT='('+siteMeasurement.toString()+')();';
export const SITE_MEASUREMENT_VERSION=1;
