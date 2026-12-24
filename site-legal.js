/* Owner-supplied disclosures for published static sites. No AI-generated legal facts. */
(function(root){
 const fields={
  legalName:'שם משפטי / Legal business name',registration:'מספר עוסק או תאגיד, אם נדרש / Registration number, if required',address:'כתובת העסק / Business address',contact:'טלפון ודוא״ל לפניות / Contact details',
  jurisdiction:'מדינות ותחומי שיפוט שבהם העסק פועל / Jurisdiction(s)',recipients:'למי מועבר מידע (כולל ספקי אחסון, טפסים ותקשורת) ומדוע / Data recipients and purpose',retention:'מדיניות שמירה ומחיקה בפועל / Actual retention and deletion policy',
  terms:'תנאי שירות, הזמנה, מחיר, אספקה, אחריות וביטול כפי שחלים בעסק / Applicable service, order, pricing, delivery, warranty and cancellation terms',
  access:'הסדרי נגישות בפועל, מגבלות מוכרות ודרך לפנות לרכז/איש קשר (אם נדרש) / Actual accessibility arrangements, known limitations, and contact'
 };
 const required=Object.keys(fields).filter(k=>k!=='registration');
 // Short on-screen labels: one language at a time. `fields` keeps the full bilingual meaning.
 const labels={
  he:{legalName:'שם משפטי של העסק',registration:'מספר עוסק / ח״פ (אם יש)',address:'כתובת העסק',contact:'טלפון ודוא״ל לפניות',jurisdiction:'המדינה שבה העסק פועל',recipients:'למי מועבר המידע ולמה',retention:'כמה זמן שומרים פניות ומתי מוחקים',terms:'תנאי שירות, מחיר, אספקה, אחריות וביטולים',access:'הסדרי נגישות ואיש קשר לנושא'},
  en:{legalName:'Legal business name',registration:'Registration number (if any)',address:'Business address',contact:'Phone and email for enquiries',jurisdiction:'Country where the business operates',recipients:'Who receives the data and why',retention:'How long enquiries are kept and when they are deleted',terms:'Service, price, delivery, warranty and cancellation terms',access:'Accessibility arrangements and contact person'}
 };
 // Fills only what is already known: saved owner text, profile facts and how this platform handles the form.
 // Address, retention, terms and accessibility are never guessed; the owner must write them.
 function prefill(saved,profile,siteAddress,he=true){
  const s=normalize(saved),p=profile||{},phone=String(p.public_phone||p.whatsapp_phone||'').trim();
  const known={legalName:p.business_name,address:siteAddress,contact:phone,jurisdiction:/^(0|\+?972)/.test(phone.replace(/[\s-]/g,''))?(he?'ישראל':'Israel'):'',
   recipients:he?'פרטי הפנייה מהטופס מועברים לבעל העסק לצורך מענה. הם נשמרים במערכת שבה נבנה האתר, אצל ספקי אחסון ומסד נתונים (Cloudflare ו-Supabase).':'Form details go to the business so it can reply. They are stored in the system this site was built with, at hosting and database providers (Cloudflare and Supabase).'};
  return Object.fromEntries(Object.keys(fields).map(k=>[k,s[k]||String(known[k]||'').trim()]));
 }
 // Conservative, generic STARTER DRAFTS for the three fields the owner must write themselves.
 // Never specific facts (no numbers, certifications or claims unique to a business); each draft is a
 // starting point the owner reviews and edits, and the publish gate still requires an explicit "I verified" check.
 function starters(profile,he=true){
  return he?{
   retention:'פניות שמגיעות מהטופס נשמרות כל עוד נדרש כדי לטפל בהן, ולכל היותר עד 24 חודשים, ואז נמחקות. ניתן לבקש עיון או מחיקה בכל עת בדרכי הקשר של העסק.',
   terms:'המחירים כוללים מע״מ אלא אם צוין אחרת. זמני אספקה וטיפול מתואמים מול הלקוח. ביטול עסקה והחזרות בהתאם לחוק הגנת הצרכן. אחריות לפי המפורט מול הלקוח. התאימו סעיף זה לתנאים המדויקים של העסק לפני פרסום.',
   access:'האתר נבנה מתוך מאמץ להנגשה, אך לא בוצעה בדיקת נגישות מלאה. אם נתקלתם בקושי בשימוש, פנו אלינו בדרכי הקשר ונשתדל לסייע ולתקן.'
  }:{
   retention:'Enquiries submitted through the form are kept only as long as needed to handle them, and at most 24 months, after which they are deleted. You can request access or deletion at any time via the business contact details.',
   terms:'Prices include VAT unless stated otherwise. Delivery and handling times are arranged with the customer. Cancellations and returns follow applicable consumer-protection law. Warranty is as agreed with the customer. Adapt this section to your exact business terms before publishing.',
   access:'This site was built with accessibility in mind, but a full accessibility audit was not performed. If you experience any difficulty using it, contact us and we will do our best to help and fix it.'
  };
 }
 function normalize(raw){raw=raw||{};return Object.fromEntries(Object.keys(fields).map(k=>[k,String(raw[k]||'').trim().slice(0,4000)]));}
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
 root.NovaSiteLegal={fields,labels,prefill,starters,normalize,missing,render,attach};
})(typeof window==='object'?window:globalThis);
