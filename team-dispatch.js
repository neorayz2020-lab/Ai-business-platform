/* Main business assistant. Calls real server agent contracts; no invented completion. */
(() => {
 // Distinguish the requested outcome from the channel mentioned in its description.
 // "Post for WhatsApp" is content; "reply to a WhatsApp lead" is sales/service.
 const intents=[
  [/קידום אורגני|\bseo\b|גוגל אורגני/i,'seo'],
  [/מתחר|מחקר שוק|competitor|market research/i,'research'],
  [/ביצועים|דוח|performance|report/i,'performance'],
  [/תגובה ללקוח|מענה ללקוח|הגב ללקוח|תענה ללקוח|lead reply|reply to (?:a |the )?(?:lead|customer)|customer support/i,'leads'],
  [/קמפיין|פרסום ממומן|מודעות ממומנות|\bcampaign\b|paid ads|advertising campaign/i,'ads'],
  [/לוגו|\blogo\b|מיתוג|branding/i,'logo'],
  [/פוסט|\bpost\b|תוכן|caption|social content/i,'posts'],
  [/פרסום|מודע|\bads?\b|advertis/i,'ads'],
  [/תמונה|\bimage\b|photograph/i,'image'],
  [/וואטסאפ|whatsapp|לידים|\bleads?\b|crm/i,'leads']
 ];
 const classify=t=>intents.find(([r])=>r.test(String(t)))?.[1]||'';
 const names={logo:['בוט מיתוג','Brand agent'],image:['בוט תמונות','Image agent'],posts:['בוט תוכן','Content agent'],ads:['בוט פרסום','Advertising agent'],leads:['בוט לידים','Lead agent'],seo:['בוט SEO','SEO agent'],research:['בוט מחקר','Research agent'],performance:['בוט ביצועים','Performance agent']};
 const en=()=>window.NovaBuildI18n?.getLanguage?.()==='en',t=(he,eng)=>en()?eng:he;
 const button=(text,onClick)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.onclick=onClick;return b;};
 const download=(blob,name)=>{const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 function svgPNG(svg){return new Promise((resolve,reject)=>{const img=new Image(),u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));img.onload=()=>{try{const c=document.createElement('canvas');c.width=1600;c.height=1160;c.getContext('2d').drawImage(img,0,0,c.width,c.height);c.toBlob(b=>b?resolve(b):reject(Error(t('ייצוא נכשל','Export failed'))),'image/png');}catch(e){reject(e);}finally{URL.revokeObjectURL(u);}};img.onerror=()=>{URL.revokeObjectURL(u);reject(Error(t('ייצוא נכשל','Export failed')));};img.src=u;});}
 let active=0;
 async function handle(task,kind=classify(task)){
  if(!kind||!names[kind])return false;
  const auth=window.NovaBuildAuth,status=document.getElementById('ssMsg'),form=document.getElementById('quickPrompt'),btn=form?.querySelector('button[type=submit]'),ownerId=auth?.getCurrentUser?.()?.id,run=++active;
  if(!ownerId){if(status)status.textContent=t('התחברו לחשבון כדי להפעיל את הבוט.','Sign in to use the agent.');return true;}
  if(!form)return false;
  let box=document.getElementById('nbTeamResult');if(!box){box=document.createElement('section');box.id='nbTeamResult';box.className='panel';form.after(box);}
  const current=()=>run===active&&ownerId===auth?.getCurrentUser?.()?.id;
  box.replaceChildren();const progress=document.createElement('p');progress.setAttribute('role','status');const name=names[kind][en()?1:0];progress.textContent=t('המנהל מפעיל '+name+'…','The manager is calling '+name+'…');box.append(progress);if(btn)btn.disabled=true;
  try{
   const c=auth.getClient(),token=(await c.auth.getSession()).data?.session?.access_token;if(!token)throw Error(t('צריך להתחבר','Sign-in required'));
   const profile=auth.getGenerationProfileCached?.(),inferred=task.match(/(?:בשם|called|named)\s+([^.!\n]{2,60})/i)?.[1]||'';
   const r=await fetch('/api/team-task',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({agent:kind,task,noBusiness:auth.isIndependentBuild?.()===true,name:profile?.business_name||inferred})});
   const data=await r.json();if(!current())return true;if(!r.ok)throw Error(data.error||t('הפעולה נכשלה','Action failed'));
   const result=data.result||{};progress.textContent=t(name+' הכין טיוטה לבדיקה · לא פורסם ולא שולם.',name+' prepared a draft · nothing published or charged.');
   if(kind==='leads')progress.textContent+=t(' אין שליחה אוטומטית לוואטסאפ.',' No automatic WhatsApp sending.');
   if(kind==='ads')progress.textContent+=t(' חיבור לרשת לא אומת; אפשר להוריד ולשתף בלבד.',' The network connection is not verified; download and share only.');
   if(result.imageBase64){
    if(!/^image\/(png|jpeg|webp)$/.test(result.mimeType||''))throw Error(t('לא התקבלה תמונה תקינה','No valid image returned'));
    const img=document.createElement('img');img.alt=t('תמונת המחשה','Illustrative image');img.style='width:100%;max-width:480px';img.src='data:'+result.mimeType+';base64,'+result.imageBase64;box.append(img);
    const save=button(t('הורד תמונה','Download image'),()=>{try{const file=new Blob([Uint8Array.from(atob(result.imageBase64),ch=>ch.charCodeAt(0))],{type:result.mimeType});download(file,'novablink-image.'+(result.mimeType==='image/jpeg'?'jpg':result.mimeType.split('/')[1]));}catch(e){progress.textContent=t('ייצוא נכשל','Export failed');}});box.append(save);
   }else if(Array.isArray(result.concepts)){
    const gallery=document.createElement('div');gallery.style='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:8px';box.append(gallery);
    for(const [i,item] of result.concepts.entries()){
     if(typeof item.svg!=='string')continue;
     const card=document.createElement('article');card.style='display:grid;gap:6px;min-width:0';const img=document.createElement('img');img.alt=item.style;img.style='background:#faf9f7;width:100%;height:auto';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.svg);
     card.append(img,button('SVG',()=>download(new Blob([item.svg],{type:'image/svg+xml'}),'logo-'+(i+1)+'.svg')),button(t('PNG שקוף','Transparent PNG'),async()=>{try{download(await svgPNG(item.svg),'logo-'+(i+1)+'.png');}catch(e){progress.textContent=e.message;}}));gallery.append(card);
    }
    box.append(button(t('פתח סטודיו לוגואים לעריכה ושמירה','Open logo studio to edit and save'),()=>{document.querySelector('.nav-item[data-view="creative"]')?.click();document.querySelector('[data-creative-mode="logo"]')?.click();const field=document.getElementById('creativeBusiness');if(field&&!field.value.trim())field.value=profile?.business_name||inferred;}));
   }else if(Array.isArray(result.campaigns)&&window.NovaBuildCampaignPosts){for(const cp of result.campaigns)box.append(window.NovaBuildCampaignPosts.mount(cp,cp.network||'Social',{lang:en()?'en':'he',businessName:profile?.business_name||inferred,logoUrl:profile?.logo_url||''}));}
   else{const pre=document.createElement('div');pre.style='white-space:pre-wrap;overflow-wrap:anywhere';pre.textContent=result.text||result.result||result.summary||JSON.stringify(result,null,2);box.append(pre,button(t('הורד את הטיוטה','Download draft'),()=>download(new Blob([pre.textContent],{type:'text/plain;charset=utf-8'}),'novablink-draft.txt')));}
  }catch(e){if(current())progress.textContent=e.message||t('הבוט אינו זמין כרגע.','The agent is unavailable.');}
  finally{if(run===active&&btn)btn.disabled=false;}return true;
 }
 window.addEventListener('novabuild:auth-state',e=>{if(e.detail?.signedIn===false){active++;document.getElementById('nbTeamResult')?.remove();const btn=document.querySelector('#quickPrompt button[type=submit]');if(btn)btn.disabled=false;}});
 window.NovaBuildTeam={classify,handle};
})();
