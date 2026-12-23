(()=>{const node=(tag,text,parent)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const input=(label,parent,type='text')=>{const l=node('label',label,parent),i=node('input','',l);i.type=type;return i;};
 const button=(parent,label,fn)=>{const b=node('button',label,parent);b.className='secondary';b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){node('p',e.message||'הפעולה נכשלה',parent);}finally{b.disabled=false;}};return b;};
 window.NovaWordPressPanel=(site,call,parent)=>{
  const section=node('details','',parent);node('summary','WordPress · חיבור רשמי (בדיקת פיתוח בלבד)',section);
  const output=node('div','',section);
  const request=(action,extra={})=>call({action,id:site.id,...extra});
  const show=async()=>{output.replaceChildren();const s=await request('wp_status');if(!s.connected){
   node('p','יש ליצור Application Password בחשבון WordPress > משתמשים > פרופיל. אין להזין את סיסמת הכניסה הראשית. חיבור אינו מפרסם דבר.',output);
   const username=input('שם משתמש',output),password=input('סיסמת אפליקציה',output,'password');password.autocomplete='off';username.autocomplete='off';
   button(output,'אמת הרשאות וחבר',async()=>{if(!confirm('לאשר חיבור רשמי לקריאה ועריכה לאחר אישור פרטני?'))return;const payload={username:username.value,password:password.value,confirmed:true};password.value='';await request('wp_connect',payload);await show();});
   return;
  }
  node('p','חיבור רשמי נבדק. ההרשאות נבדקות מחדש לפני כל פעולה. Elementor ובוני עמודים לא נתמכים.',output);
  node('p','עדכון כותרת מחייב מזהה עמוד/פוסט (בכתובת מסך העריכה post=…). יצירה מוגבלת לטיוטה, אין פרסום חדש או מחיקה.',output);
  const field=(label,type)=>input(label,output,type);
  const kind=node('select','',output);[['title','שינוי כותרת'],['draft','פוסט בטיוטה'],['media','העלאת תמונה']].forEach(([v,t])=>{const o=node('option',t,kind);o.value=v;});
  const type=node('select','',output);[['pages','עמוד'],['posts','פוסט']].forEach(([v,t])=>{const o=node('option',t,type);o.value=v;});
  const id=field('מזהה עמוד/פוסט','number'),title=field('כותרת','text'),content=field('תוכן הטיוטה (טקסט פשוט בלבד)','text'),file=field('תמונה עד 1MB (PNG/JPG/WebP)','file');file.accept='image/png,image/jpeg,image/webp';
  const reviewBox=node('div','',output);
  button(output,'הכן תצוגה ואישור',async()=>{let payload={kind:kind.value,type:type.value,id:Number(id.value),title:title.value,content:content.value};
   if(kind.value==='media'){const f=file.files[0];if(!f||f.size>1024*1024)throw Error('בחרו תמונה עד 1MB');const bytes=new Uint8Array(await f.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));payload={kind:'media',filename:f.name,mime:f.type,data:btoa(binary)};}
   const res=await request('wp_prepare',{payload});reviewBox.replaceChildren();node('h4','לפני ואחרי · לא בוצע שינוי',reviewBox);node('pre',JSON.stringify({before:res.review.review.before,after:res.review.review.after},null,2),reviewBox).style.whiteSpace='pre-wrap';
   button(reviewBox,'אשר ובצע באתר החיצוני',async()=>{if(!confirm('לבצע את השינוי המדויק המוצג?'))return;const r=await request('wp_apply',{reviewID:res.review.id,confirmed:true,payload:payload.kind==='media'?payload:undefined});reviewBox.replaceChildren();node('p','התוצאה אומתה: '+r.review.status,reviewBox);await log();});
  });
  const journal=node('div','',output);
  const log=async()=>{const r=await request('wp_list');journal.replaceChildren();node('h4','יומן פעולות',journal);for(const row of r.reviews){node('p',row.created_at+' · '+row.review.kind+' · '+row.status,journal);
    if(row.status==='applied'&&row.review.kind==='title')button(journal,'בטל שינוי כותרת',async()=>{if(!confirm('לחזור לכותרת הקודמת רק אם הגרסה באתר לא השתנתה?'))return;await request('wp_undo',{reviewID:row.id,confirmed:true});await log();});
    if(row.status==='uncertain')node('p','יש לבדוק באתר עצמו. אין ניסיון חוזר אוטומטי.',journal);
  }};
  button(output,'הצג יומן',log);
  button(output,'נתק WordPress',async()=>{if(!confirm('למחוק את הגישה השמורה בנובה? לאחר מכן הסירו את סיסמת האפליקציה ב-WordPress.'))return;await request('wp_disconnect');await show();});
  };
  button(section,'בדוק זמינות חיבור',show);
 };
})();
