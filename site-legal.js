/* Owner-supplied disclosures for published static sites. No AI-generated legal facts. */
(function(root){
 const fields={
  legalName:'שם משפטי / Legal business name',registration:'מספר עוסק או תאגיד, אם נדרש / Registration number, if required',address:'כתובת העסק / Business address',contact:'טלפון ודוא״ל לפניות / Contact details',
  jurisdiction:'מדינות ותחומי שיפוט שבהם העסק פועל / Jurisdiction(s)',recipients:'למי מועבר מידע (כולל ספקי אחסון, טפסים ותקשורת) ומדוע / Data recipients and purpose',retention:'מדיניות שמירה ומחיקה בפועל / Actual retention and deletion policy',
  terms:'תנאי שירות, הזמנה, מחיר, אספקה, אחריות וביטול כפי שחלים בעסק / Applicable service, order, pricing, delivery, warranty and cancellation terms',
  access:'הסדרי נגישות בפועל, מגבלות מוכרות ודרך לפנות לרכז/איש קשר (אם נדרש) / Actual accessibility arrangements, known limitations, and contact'
 };
 const required=Object.keys(fields).filter(k=>k!=='registration');
 function normalize(raw={}){return Object.fromEntries(Object.keys(fields).map(k=>[k,String(raw[k]||'').trim().slice(0,4000)]));}
 function missing(raw){const p=normalize(raw);return required.filter(k=>!p[k]);}
 const esc=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 function render(raw,he=true,analytics=false){
  const p=normalize(raw);if(missing(p).length)throw Error('Missing owner disclosures');
  const t=(h,e)=>he?h:e, item=(h,e,v)=>'<p><strong>'+t(h,e)+':</strong> '+esc(v)+'</p>';
  return '<section id="nb-legal" aria-label="'+t('מידע משפטי','Business disclosures')+'" style="padding:32px max(22px,5vw);background:#fff;color:#191919;line-height:1.8;overflow-wrap:anywhere"><h2>'+t('מידע על העסק','Business information')+'</h2>'+
  item('שם העסק','Business',p.legalName)+(p.registration?item('מספר רישום','Registration',p.registration):'')+item('כתובת','Address',p.address)+item('יצירת קשר','Contact',p.contact)+item('תחומי פעילות','Jurisdictions',p.jurisdiction)+
  '<h2 id="nb-privacy">'+t('פרטיות','Privacy')+'</h2><p>'+t('מסירת שם, פרטי קשר והודעה בטופס היא מרצון לצורך טיפול בפנייה. בלי הפרטים הנדרשים לא נוכל לחזור אליכם דרך הטופס; ניתן לפנות בדרכי הקשר של העסק. האתר אינו מוסיף כלי פרסום משלו. התמונות והגופנים עשויים להיטען מספקים חיצוניים; בקשות לרשת עשויות לכלול כתובת IP ופרטי דפדפן. קישורים חיצוניים כפופים למדיניות השירות שאליו עוברים.','Submitting your name, contact details and message is voluntary and enables the business to respond. Without required details we cannot respond through the form; use the business contact channels instead. This website adds no advertising tracker of its own. Images and fonts may load from outside providers; network requests may include IP and browser details. External links are subject to the destination services’ policies.')+'</p>'+
  (analytics?'<p>'+t('מדידה אופציונלית מופעלת רק לאחר בחירה. נשלחים מזהה אקראי זמני ונתוני ביקור ויציאה משוערים. אין עוגייה או מזהה קבוע. ניתן לסרב או להפסיק למדוד בכל רגע באמצעות העדפות מדידה; אין בכך מחיקה אוטומטית של נתונים קודמים.','Optional measurement starts only after consent. A temporary random ID and approximate entry/exit data are sent. No cookie or persistent identifier is used. You can refuse or withdraw using measurement preferences; this does not automatically delete previously collected data.')+'</p>':'')+item('מטרות ונמענים','Recipients and purposes',p.recipients)+item('שמירה ומחיקה','Retention and deletion',p.retention)+
  '<p>'+t('ניתן לפנות לבעל העסק בבקשה לעיין במידע האישי ולתקנו או למחוק מידע שאינו נכון בהתאם לדין החל.','Contact the business to request access to, correction of or deletion of inaccurate personal information in accordance with applicable law.')+'</p>'+
  '<h2 id="nb-terms">'+t('תנאים','Terms')+'</h2><p>'+esc(p.terms)+'</p><p>'+t('אין בתנאים אלה כדי לגרוע מזכויות שאינן ניתנות לוויתור על פי הדין החל.','These terms do not waive rights that cannot be waived under applicable law.')+'</p>'+
  '<h2 id="nb-accessibility">'+t('מידע על נגישות','Accessibility information')+'</h2><p>'+esc(p.access)+'</p><p>'+t('לא בוצעה במסגרת יצירת הדף בדיקת נגישות מלאה. ניתן לפנות לעסק בנוגע לקושי בשימוש.','A full accessibility audit was not performed as part of page generation. Please contact the business about difficulties using the site.')+'</p></section>';
 }
 function attach(html,p,analytics=false){
   const he=!/<html[^>]*lang=["']en/i.test(html),section=render(p,he,analytics);
   const links='<nav aria-label="'+(he?'מידע משפטי':'Legal information')+'" style="display:flex;flex-wrap:wrap;gap:16px"><a href="#nb-privacy">'+(he?'פרטיות':'Privacy')+'</a><a href="#nb-terms">'+(he?'תנאים':'Terms')+'</a><a href="#nb-accessibility">'+(he?'נגישות':'Accessibility')+'</a></nav>';
   const withSection=/<\/main>/i.test(html)?html.replace(/<\/main>/i,()=>section+'</main>'):html.replace(/<\/body>/i,()=>section+'</body>');
   return /<\/footer>/i.test(withSection)?withSection.replace(/<\/footer>/i,links+'</footer>'):withSection.replace(/<\/body>/i,links+'</body>');
 }
 root.NovaSiteLegal={fields,normalize,missing,render,attach};
})(typeof window==='object'?window:globalThis);
