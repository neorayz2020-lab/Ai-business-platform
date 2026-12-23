/* Main business assistant. Calls real server agent contracts; no invented completion. */
(() => {
 const intents=[[/קידום אורגני|seo|גוגל אורגני/i,'seo'],[/מתחר|מחקר שוק|competitor|market research/i,'research'],[/ביצועים|דוח|performance|report/i,'performance'],[/וואטסאפ|whatsapp|תגובה ללקוח|lead reply/i,'leads'],[/לוגו|logo|מיתוג|branding/i,'logo'],[/פוסט|post|תוכן/i,'posts'],[/פרסום|מודע|campaign|ads|advertis/i,'ads'],[/תמונה|image|photograph/i,'image']];
 const classify=t=>intents.find(([r])=>r.test(t))?.[1]||'';
 const names={logo:'בוט מיתוג',image:'בוט תמונות',posts:'בוט תוכן',ads:'בוט פרסום',leads:'בוט לידים',seo:'בוט SEO',research:'בוט מחקר',performance:'בוט ביצועים'};
 async function handle(task,kind=classify(task)){
  if(!kind)return false;const auth=window.NovaBuildAuth, status=document.getElementById('ssMsg'), form=document.getElementById('quickPrompt'),btn=form?.querySelector('button[type=submit]');
  if(!auth?.getCurrentUser?.()){status.textContent='התחברו לחשבון כדי להפעיל את הבוט.';return true;}
  let box=document.getElementById('nbTeamResult');if(!box){box=document.createElement('section');box.id='nbTeamResult';box.className='panel';form.after(box);}box.replaceChildren();const progress=document.createElement('p');progress.setAttribute('role','status');progress.textContent='המנהל מפעיל '+names[kind]+'…';box.append(progress);if(btn)btn.disabled=true;
  try{const c=auth.getClient(),token=(await c.auth.getSession()).data?.session?.access_token;if(!token)throw Error('צריך להתחבר');const profile=auth.getGenerationProfileCached?.();const inferred=task.match(/(?:בשם|called|named)\s+([^.!\n]{2,60})/i)?.[1]||'';
   const r=await fetch('/api/team-task',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({agent:kind,task,noBusiness:auth.isIndependentBuild?.()===true,name:profile?.business_name||inferred})});const data=await r.json();if(!r.ok)throw Error(data.error||'הפעולה נכשלה');
   const result=data.result||{};progress.textContent=names[kind]+' הכין טיוטה לבדיקה · לא פורסם ולא שולם.';if(kind==='leads')progress.textContent+=' אין שליחה אוטומטית לוואטסאפ.';if(kind==='ads')progress.textContent+=' חיבור לרשת לא אומת; אפשר להוריד ולשתף בלבד.';
   if(result.imageBase64){const img=document.createElement('img');img.alt='תמונת המחשה';img.style='width:100%;max-width:480px';img.src='data:'+result.mimeType+';base64,'+result.imageBase64;box.append(img);}
   else if(Array.isArray(result.concepts)){for(const item of result.concepts){const img=document.createElement('img');img.alt=item.style;img.style='background:white;width:min(44%,220px);margin:5px';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.svg);box.append(img);}const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='פתח סטודיו לוגואים לייצוא';b.onclick=()=>{document.querySelector('.nav-item[data-view="creative"]')?.click();document.querySelector('[data-creative-mode="logo"]')?.click()};box.append(b);}
   else if(Array.isArray(result.campaigns)&&window.NovaBuildCampaignPosts){for(const cp of result.campaigns)box.append(window.NovaBuildCampaignPosts.mount(cp,cp.network||'Social'));}
   else{const pre=document.createElement('div');pre.style='white-space:pre-wrap;overflow-wrap:anywhere';pre.textContent=result.text||result.result||result.summary||JSON.stringify(result,null,2);box.append(pre);}
  }catch(e){progress.textContent=e.message||'הבוט אינו זמין כרגע.';}finally{if(btn)btn.disabled=false;}return true;
 }
 window.NovaBuildTeam={classify,handle};
})();
