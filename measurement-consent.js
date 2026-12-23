/* Versioned, per-store optional analytics. Storage failure is fail closed. */
(function(root){
 const version=2; // 2: the notice also covers cart contents, so earlier choices are asked again
 function create(scope,storage,onChange){
   const key='nb_measurement:'+scope;
   let allowed=false;
   let decided=false;
   try{const p=JSON.parse(storage.getItem(key)||'null');if(p?.version===version&&typeof p.allowed==='boolean'){allowed=p.allowed;decided=true;}}catch(_){}
   return {
     allowed:()=>allowed,decided:()=>decided,
     choose(value){
       let saved=false;
       try{storage.setItem(key,JSON.stringify({version,allowed:value===true}));saved=true;}catch(_){}
       allowed=saved&&value===true;decided=true;onChange?.(allowed);return allowed;
     }
   };
 }
 function mount(parent,scope,onChange,settingsParent=parent){
   let storage;try{storage=root.localStorage}catch(_){}
   const consent=create(scope,storage,onChange);
   const doc=parent.ownerDocument;
   const panel=doc.createElement('section');panel.className='nb-consent';panel.setAttribute('aria-label','בחירת מדידה אופציונלית');
   const text=doc.createElement('p');text.textContent='אפשר לאפשר מדידת כניסות, זמן גלישה ותוכן הסל כדי לשפר את החנות. אם תאשרו, יישמר מזהה מקומי ויישלחו נתוני ביקור, המוצרים שבסל, מקור הגעה וסוג מכשיר לשירות המדידה, בלי שם או טלפון. אפשר לסרב בלי לפגוע בקנייה.';
   const accept=doc.createElement('button'), reject=doc.createElement('button'),change=doc.createElement('button');
   [accept,reject,change].forEach(b=>{b.type='button';b.className='sf-button';});
   accept.textContent='אפשר מדידה';reject.textContent='לא, תודה';change.textContent='העדפות מדידה';change.setAttribute('aria-expanded','false');
   const setOpen=open=>{panel.hidden=!open;change.setAttribute('aria-expanded',String(open));};
   for(const [button,value] of [[accept,true],[reject,false]])button.addEventListener('click',()=>{consent.choose(value);setOpen(false);change.focus();});
   change.addEventListener('click',()=>{setOpen(panel.hidden);if(!panel.hidden)reject.focus();});
   panel.append(text,accept,reject);settingsParent.append(change);parent.append(panel);
   setOpen(!consent.decided());
   return consent;
 }
 root.NovaMeasurementConsent={create,mount,version};
})(typeof window==='object'?window:globalThis);
