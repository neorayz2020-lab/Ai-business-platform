(()=>{const node=(tag,text,parent)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
const button=(parent,label,fn)=>{const b=node('button',label,parent);b.type='button';b.className='secondary';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){node('p',e.message||'הפעולה נכשלה',parent);}finally{b.disabled=false;}};return b;};
const input=(parent,label,type='text')=>{const l=node('label',label,parent),i=node('input','',l);i.type=type;return i;};
window.NovaShopifyPanel=(site,call,parent)=>{
 const panel=node('details','',parent);node('summary','Shopify · חיבור OAuth רשמי (סביבת בדיקה בלבד)',panel);const inner=node('div','',panel);
 const req=(action,args={})=>call({action,id:site.id,...args});
 async function show(){inner.replaceChildren();const s=await req('shopify_status');
 if(!s.connected){node('p','דורש אפליקציה מאושרת בחשבון מפתחים. הזינו כתובת myshopify.com קבועה בלבד, לא סיסמה.',inner);
 const shop=input(inner,'כתובת חנות myshopify.com');shop.placeholder='my-store.myshopify.com';shop.value=s.shop||'';
 button(inner,'אשר חיבור Shopify',async()=>{if(!confirm('לאשר מעבר למסך ההרשאות הרשמי של Shopify?'))return;const result=await req('shopify_start',{shop:shop.value,confirmed:true});const u=new URL(result.authorizeURL);if(u.protocol!=='https:'||!/^[a-z0-9-]+\.myshopify\.com$/.test(u.hostname)||u.pathname!=='/admin/oauth/authorize')throw Error('כתובת לא תקינה');location.assign(u.href);});
 if(s.status!=='unconnected')button(inner,'נתק ניסיון חיבור',async()=>{if(confirm('למחוק את החיבור המקומי?')){await req('shopify_disconnect',{confirmed:true});await show();}});
 return;}
 node('p','מחובר: '+s.shop+' · הרשאות: '+s.scopes.join(', ')+'. ניתן להכין שינוי כותרת או תיאור בלבד. אין שינוי מחיר, פרסום, מחיקה או העלאת תמונה בשלב זה.',inner);
 const kind=node('select','',inner);for(const [v,t] of [['product','מוצר'],['page','עמוד']]){const o=node('option',t,kind);o.value=v;}
 const id=input(inner,'מזהה מספרי של המוצר/העמוד (מכתובת הניהול)'),changeTitle=input(inner,'שנה כותרת','checkbox'),title=input(inner,'כותרת חדשה'),changeDescription=input(inner,'שנה תיאור','checkbox'),description=input(inner,'תיאור חדש (טקסט פשוט)');
 const reviewBox=node('div','',inner),journal=node('div','',inner);
 button(inner,'הכן תצוגה לפני/אחרי',async()=>{const res=await req('shopify_prepare',{payload:{kind:kind.value,id:id.value,editTitle:changeTitle.checked,title:title.value,editDescription:changeDescription.checked,description:description.value}});reviewBox.replaceChildren();node('h4','טיוטת שינוי: טרם בוצע שינוי',reviewBox);node('pre',JSON.stringify({before:res.review.review.before,after:res.review.review.after},null,2),reviewBox).style.whiteSpace='pre-wrap';
 button(reviewBox,'אשר ובצע שינוי זה',async()=>{if(!confirm('לאשר את השינוי המוצג באתר החנות?'))return;const r=await req('shopify_apply',{reviewID:res.review.id,confirmed:true});reviewBox.replaceChildren();node('p','תוצאת השינוי: '+r.review.status,reviewBox);});});
 button(inner,'יומן פעולות וביטול',async()=>{const r=await req('shopify_list');journal.replaceChildren();for(const row of r.reviews){node('p',row.created_at+' · '+row.review.kind+' · '+row.status,journal);if(row.status==='applied')button(journal,'בטל שינוי',async()=>{if(!confirm('לבטל רק אם הגרסה לא השתנתה?'))return;await req('shopify_undo',{reviewID:row.id,confirmed:true});node('p','שינוי קודם אומת מחדש',journal);});}});
 button(inner,'נתק חנות Shopify',async()=>{if(!confirm('למחוק את הגישה השמורה? לאחר מכן הסירו את האפליקציה ב-Shopify Admin כדי לבטל את ההתקנה.'))return;await req('shopify_disconnect',{confirmed:true});await show();});
 }
 button(panel,'בדוק אם החיבור זמין',show);
};
})();
