(()=>{
 const by=id=>document.getElementById(id),auth=()=>window.NovaBuildAuth;
 const box=by('externalSitePanel');if(!box)return;
 const status=by('externalSiteStatus'),report=by('externalSiteReport'),controls=by('externalSiteControls'),saved=by('externalSiteSaved');let audit=null,site=null,account='';
 const set=t=>status.textContent=t;
 const call=async(payload)=>{
  const a=auth(),u=a?.getCurrentUser?.();if(!u)throw Error('יש להתחבר לחשבון.');
  const {data}=await a.getClient().auth.getSession();const token=data?.session?.access_token;if(!token)throw Error('יש להתחבר לחשבון.');
  const r=await fetch('/api/external-sites',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});const v=await r.json();
  if(auth().getCurrentUser()?.id!==u.id)throw Error('החשבון השתנה');
  if(!r.ok)throw Error(v.error||'הפעולה נכשלה');return v;
 };
 const text=(tag,value,parent)=>{const a=document.createElement(tag);a.textContent=value;parent.append(a);return a;};
 const button=(label,cb,parent)=>{const b=text('button',label,parent);b.type='button';b.className='secondary';b.onclick=()=>run(b,cb);return b;};
 const run=async(b,fn)=>{b.disabled=true;try{await fn();}catch(e){set(e.message||'הפעולה נכשלה');}finally{b.disabled=false;}};
 function displayAudit(a){
  report.replaceChildren();text('h3',a.name||'אתר ציבורי',report);text('p','פלטפורמה מזוהה: '+a.platform+(a.elementor?' · זוהה בונה עמודים, אין עריכה ישירה':'')+'. זיהוי משוער לפי קוד האתר.',report);
  if(a.partial)text('p','סריקה חלקית בלבד: העמוד גדול מ-512KB או הגיע למגבלה. נסרקה תחילת העמוד בלבד, לא נבדקו קישורים, וייתכן שחסרים ממצאים. אין להסיק שרכיב שלא נמצא אכן חסר.',report);
  const list=text('ul','',report);
  for(const v of ['SEO: '+(a.hasTitle?'כותרת נמצאה':a.partial?'כותרת לא נמצאה בחלק שנסרק':'חסרה כותרת')+' · '+(a.hasDescription?'תיאור נמצא':a.partial?'תיאור לא נמצא בחלק שנסרק':'חסר תיאור חיפוש'),'נייד: '+(a.hasViewport?'הוגדרה תגית viewport':(a.partial?'לא נמצאה תגית viewport בחלק שנסרק':'לא נמצאה תגית viewport'))+'; תצוגה בפועל לא נבדקה',(a.partial?'קישורים: לא נבדקו (סריקה חלקית)':'קישורים: '+a.checkedLinks+' קישורים פנימיים נבדקו ב-HEAD, '+a.brokenLinks.length+' שגיאות 404/410, '+a.unknownLinks+' לא הוכרעו'),'טעינת HTML ובדיקת קישורים: '+a.htmlFetchMs+' מילישניות (לא ציון מהירות או Core Web Vitals)','פניות: '+(a.hasCTA?'נמצאו טופס או קישור תקשורת':(a.partial?'לא זוהה טופס או קישור בחלק שנסרק':'לא זוהה טופס או קישור תקשורת'))])text('li',v,list);
  text('p','הסריקה לא שינתה את האתר. חיבור WordPress זמין רק בסביבת בדיקה מאובטחת. Shopify: חיבור OAuth בסביבת בדיקה בלבד. Wix: עריכה ישירה עדיין אינה זמינה. אפשר להוסיף רכיבים אם האתר מאפשר קוד.',report);
  const entries={business_name:a.name||'',description:a.description||'',services:a.services||'',public_phone:a.phone||'',website_url:a.url||''};
  const form=text('div','',report),fields={};for(const [key,label] of Object.entries({business_name:'שם העסק',description:'תיאור',services:'שירותים',public_phone:'טלפון',website_url:'כתובת'})){
   text('label',label,form);const input=document.createElement('input');input.value=entries[key];input.maxLength=key==='description'||key==='services'?1000:500;input.setAttribute('aria-label',label);form.append(input);fields[key]=input;
  }
  const data=()=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));
  text('p','נמצאו '+a.images.length+' תמונות; לא הועתקו. צבעים משוערים: '+a.colors.join(', ')+'. אין להעביר מדיה או תוכן ללא זכויות.',report);
  button('שמור בפרופיל העסק לאחר בדיקה',async()=>{if(!confirm('אישור החלפת פרטי העסק המוצגים בפרופיל?'))return;await auth().saveBusinessProfile(data());set('הפרטים נשמרו');},report);
  button('בנה לי גרסה משודרגת – טיוטה נפרדת',async()=>{
   if(!confirm('פתיחת טיוטה חדשה בלבד, ללא שינוי לאתר המקורי?'))return;
   const p=data();if(typeof window.NovaExternalDraft!=='function')throw Error('בונה הטיוטות לא זמין');
   window.NovaExternalDraft({name:p.business_name,description:p.description,services:p.services,phone:p.public_phone});set('נפתחה טיוטה מקומית חדשה; בדקו ושמרו לפני פרסום.');
  },report);
  button('התחל חיבור רכיבים',async()=>{site=(await call({action:'create',url:new URL(a.url).origin,platform:a.platform})).site;renderSite(site);set('האתר עדיין אינו מאומת. העתיקו את הקוד והתקינו באתר שלכם.');await list();},report);
 }
 function renderSite(s){
  controls.replaceChildren();if(!s)return;
  text('h3',s.origin,controls);if(s.platform==='WordPress')window.NovaWordPressPanel?.(s,call,controls);if(['Shopify','Other'].includes(s.platform))window.NovaShopifyPanel?.(s,call,controls);text('p',s.verified_at?'קוד אימות נמצא בבדיקה האחרונה':'לא מאומת · אין שליטה',controls);
  const code='<script async src="'+location.origin+'/api/external-widget.js?id='+s.id+'"><'+'/script>';
  const field=text('textarea',code,controls);field.readOnly=true;field.rows=3;field.setAttribute('aria-label','קוד התקנה');
  button('העתק קוד',async()=>{await navigator.clipboard.writeText(code);set('הקוד הועתק');},controls);
  const instruction=s.platform==='WordPress'?'WordPress: הוסיפו קוד HTML דרך אזור קוד או תוסף המאפשר סקריפטים בעמוד הבית.':s.platform==='Shopify'?'Shopify: בהגדרות ערכת עיצוב ערכו קוד/Custom Liquid, אם מותר.':s.platform==='Wix'?'Wix: אזור Custom Code, אם החבילה מאפשרת זאת.':'הוסיפו את הקוד לפני תג הסיום body בעמוד הבית.';
  text('p',instruction+' ודאו שהקוד מופיע ב-HTML הציבורי של עמוד הבית עצמו. המזהה אינו סוד.',controls);
  button('בדוק חיבור',async()=>{const r=await call({action:'verify',id:s.id});site=r.site;renderSite(site);set(r.verified?'הקוד נמצא ב-HTML הציבורי. בדקו גם בדפדפן.' :'לא נמצא קוד בעמוד הבית. אין שליטה.');},controls);
  if(s.verified_at){
   const f={};for(const [key,label] of Object.entries({whatsapp:'מספר וואטסאפ',instagram:'שם משתמש אינסטגרם',banner:'באנר מבצע',privacyURL:'קישור למדיניות הפרטיות',leads:'הפעל טופס לידים (בהסכמה)',analytics:'מדידת כניסות ויציאות משוערות (בהסכמה)',commerce:'החנות שלי: נתוני סל מאירועים שהאתר שולח'})){
    const l=text('label',label,controls);const i=document.createElement('input');if(['leads','analytics','commerce'].includes(key)){i.type='checkbox';i.checked=s.settings?.[key]===true;}else{i.value=s.settings?.[key]||'';i.maxLength=key==='privacyURL'?500:180;}l.append(i);f[key]=i;
   }
   button('שמור רכיבים',async()=>{const settings=Object.fromEntries(Object.entries(f).map(([k,e])=>[k,e.type==='checkbox'?e.checked:e.value]));if(!confirm('לפני: '+JSON.stringify(s.settings)+'\nאחרי: '+JSON.stringify(settings)+'\nלאשר?'))return;site=(await call({action:'settings',id:s.id,settings,confirmed:true})).site;renderSite(site);set('הגדרות נשמרו. בדקו באתר עצמו.');},controls);
   button('יומן שינויים / ביטול',async()=>{const r=await call({action:'revisions',id:s.id});const latest=r.revisions[0];if(!latest){set('אין שינויים קודמים.');return;}if(!confirm('שינוי אחרון: '+latest.created_at+'\nהגדרה קודמת: '+JSON.stringify(latest.before_settings)+'\nלחזור אליה?'))return;site=(await call({action:'rollback',id:s.id,confirmed:true})).site;renderSite(site);set('גרסה קודמת נשמרה מחדש.');},controls);
   text('p','לחנות קיימת: מדידת סל דורשת שליחת אירועים מקוד החנות, ללא פרטי לקוחות. אין חיבור סל אוטומטי לפלטפורמות חיצוניות.',controls);
   button('נתוני 30 ימים',async()=>{const v=await call({action:'stats',id:s.id});const p=text('p','עד 100 כניסות אחרונות בהסכמה: '+v.sessions.length+' · יציאות משוערות: '+v.sessions.filter(x=>x.exited_at||Date.now()-Date.parse(x.last_seen)>90000).length+' · לידים ב-30 ימים: '+v.days.reduce((n,d)=>n+d.leads,0),controls);p.setAttribute('role','status');text('p','נתוני סל מופיעים רק אם החנות שולחת אירועים לאחר הסכמה; לא ניתן להסיק רכישה או יציאה בוודאות.',controls);if(v.funnel){text('p','ביקורים עם סל: '+v.funnel.cart_sessions+' · ביקורים שהסתיימו או לא פעילים, עם סל וללא מעבר מתועד לתשלום או וואטסאפ: '+v.funnel.inactive_cart_no_handoff+' · לחיצה לתשלום: '+v.funnel.checkout_click_sessions+' · לחיצה לוואטסאפ: '+v.funnel.whatsapp_click_sessions+' · הזמנות שאושרו: אין נתון',controls);}for(const e of v.events.slice(0,20))text('p',e.kind+' · '+e.product_id+' · כמות '+e.quantity+' · '+(e.amount_minor/100).toFixed(2)+' '+e.currency,controls);},controls);
  }
  button('נתק אתר',async()=>{if(!confirm('לנתק את האתר ולהפסיק את הרכיבים?'))return;await call({action:'disconnect',id:s.id});site=null;renderSite(null);await list();set('החיבור נמחק. הסירו גם את הסקריפט מהאתר.');},controls);
 }
 async function list(){const v=await call({action:'list'});saved.replaceChildren();for(const s of v.sites)button(s.origin+(s.verified_at?' · אומת':' · לא אומת'),()=>renderSite(s),saved);}
 function show(){document.querySelector('.nav-item[data-view="builder"]')?.click();box.open=true;box.scrollIntoView({block:'start'});list().catch(e=>set(e.message));}
 window.NovaExternalOpen=(message='')=>{show();if(message)set(message);};by('connectExistingStore')?.addEventListener('click',()=>window.NovaExternalOpen('חנות קיימת: חיבור רכיבים ונתוני סל באמצעות קוד באתר לאחר אימות והסכמה.'));by('connectExistingOnboarding')?.addEventListener('click',show);by('externalScan').onclick=e=>run(e.currentTarget,async()=>{audit=null;report.replaceChildren();set('סורק עמוד ציבורי בלבד…');audit=await call({action:'scan',url:by('externalURL').value});displayAudit(audit);set('הסריקה הסתיימה');});
 by('externalSiteList').onclick=e=>run(e.currentTarget,list);
 function clearAccount(){const u=auth()?.getCurrentUser?.()?.id||'';if(u!==account){account=u;audit=site=null;report.replaceChildren();controls.replaceChildren();saved.replaceChildren();by('externalURL').value='';set('');}}
 window.addEventListener('novabuild:business-profile',clearAccount);window.addEventListener('novabuild:auth-state',clearAccount);
})();
