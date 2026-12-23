/* Six original, editable SVG identity concepts; wordmark is always real text (including RTL). */
(function(root){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const colors={'dark blue and violet':['#191c48','#7669d7'],'black and gold':['#202021','#af8745'],'white and charcoal':['#22252a','#707783'],'emerald and cream':['#144e3b','#5e9279'],'warm earth tones':['#633722','#ba7957'],'vivid colorful':['#352451','#d94479']};
 const styles=['סמל','אותיות','מונוגרמה','חותם','מינימלי','יוקרתי'];
 const initials=n=>String(n).trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]||'').join('').toUpperCase();
 function logo(name,palette,index,dark=false,seed=0) {
  const n=esc(String(name||'').slice(0,90)),rtl=/[\u0590-\u05ff]/.test(name),ini=esc(initials(name)),[ink,accent]=colors[palette]||colors['black and gold'],main=dark?'#f7f3e8':ink;
  const stroke='fill="none" stroke="'+accent+'" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"';
  let mark=[
   '<path '+stroke+' d="M320 250 L400 125 480 250 400 375Z"/><path '+stroke+' d="M352 248 400 178 448 248 400 318Z"/>',
   '<text x="400" y="285" font-size="180" fill="'+main+'" font-weight="800" text-anchor="middle">'+ini+'</text><path '+stroke+' d="M280 330h240"/>',
   '<circle cx="400" cy="235" r="116" '+stroke+'/><text x="400" y="278" font-size="105" fill="'+main+'" text-anchor="middle">'+ini+'</text>',
   '<circle cx="400" cy="235" r="126" '+stroke+' stroke-dasharray="4 14"/><circle cx="400" cy="235" r="100" '+stroke+'/><path '+stroke+' d="M355 235h90m-45-45v90"/><circle cx="400" cy="235" r="35" '+stroke+'/>',
   '<path '+stroke+' d="M330 290q70-150 140 0M360 250h80"/><circle cx="400" cy="145" r="9" fill="'+accent+'"/>',
   '<path '+stroke+' d="M400 112l33 86 89 37-89 37-33 87-33-87-89-37 89-37z"/><circle cx="400" cy="235" r="24" fill="'+main+'"/>'
  ][index%6];
  if(seed%3===1) {
   const alternate=[
    '<path '+stroke+' d="M290 230 400 125 510 230 400 335Z"/><circle cx="400" cy="230" r="42" '+stroke+'/>',
    '<path '+stroke+' d="M280 150h240M280 320h240"/><text x="400" y="282" fill="'+main+'" font-size="145" font-weight="600" text-anchor="middle">'+ini+'</text>',
    '<rect x="300" y="135" width="200" height="200" rx="28" '+stroke+' transform="rotate(45 400 235)"/><text x="400" y="272" fill="'+main+'" font-size="105" text-anchor="middle">'+ini+'</text>',
    '<path '+stroke+' d="M400 105 515 170v130L400 365 285 300V170Z"/><circle cx="400" cy="235" r="76" '+stroke+'/><text x="400" y="260" font-size="68" text-anchor="middle" fill="'+main+'">'+ini+'</text>',
    '<path '+stroke+' d="M310 285Q400 70 490 285M345 260h110"/><path '+stroke+' d="M375 300h50"/>',
    '<path '+stroke+' d="M400 125l95 110-95 110-95-110zM400 172l54 63-54 63-54-63z"/>'
   ][index%6];mark=alternate;
  }else if(seed%3===2){
    mark='<g transform="translate(120 70) scale(.7)">'+mark+'</g><path '+stroke+' d="M292 338h216"/><circle cx="400" cy="338" r="11" fill="'+accent+'"/>';
  }
  const size=Math.min(58,Math.floor(680/(Math.max(6,String(name).length)*.61))),y=490;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 580" width="800" height="580" role="img" aria-label="'+n+'"><title>'+n+'</title><g font-family="'+(index===5||index===2?'Georgia, David, serif':'Arial, sans-serif')+'" direction="'+(rtl?'rtl':'ltr')+'">'+mark+'<text x="400" y="'+y+'" font-size="'+size+'" fill="'+main+'" text-anchor="middle" font-weight="'+(index%2?500:700)+'">'+n+'</text></g></svg>';
 }
 function setup(){
  const form=document.getElementById('creativeForm');if(!form)return;const by=id=>document.getElementById(id);let run=0,panel;
  function show(name,palette){
   const status=by('creativeStatus');if(!name){status.textContent='הוסיפו שם עסק.';return;}if(!panel){panel=document.createElement('section');panel.id='vectorLogoGallery';panel.className='panel';form.after(panel);}panel.replaceChildren();const title=document.createElement('h3');title.textContent='6 רעיונות וקטוריים מקוריים';panel.append(title);let dark=false;const grid=document.createElement('div');grid.style='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px';
   const button=(t,fn)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=t;b.onclick=fn;return b;};
   const save=(blob,name)=>{const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
   const png=svg=>new Promise((resolve,reject)=>{const i=new Image(),u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));i.onload=()=>{const c=document.createElement('canvas');c.width=1600;c.height=1160;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(blob=>blob?resolve(blob):reject(Error('לא נוצר PNG')),'image/png');};i.onerror=()=>{URL.revokeObjectURL(u);reject(Error('המרה נכשלה'));};i.src=u;});
   const draw=()=>grid.replaceChildren(...styles.map((style,i)=>{const s=logo(name,palette,i,dark,run),card=document.createElement('article'),img=document.createElement('img'),h=document.createElement('strong');card.style='display:grid;gap:7px;padding:10px;border:1px solid #767676;border-radius:12px';h.textContent=style;img.alt=name+' · '+style;img.style='width:100%;background:'+(dark?'#18191a':'#faf9f7')+';border-radius:8px';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);card.append(h,img,button('SVG',()=>save(new Blob([s],{type:'image/svg+xml'}),'logo.svg')),button('PNG שקוף',async()=>{try{save(await png(s),'logo.png')}catch(e){status.textContent=e.message;}}),button('שמור כלוגו העסק',async e=>{const b=e.currentTarget;b.disabled=true;try{const auth=root.NovaBuildAuth,u=auth?.getCurrentUser?.(),c=auth?.getClient?.();if(!u||!c)throw Error('כדי לשמור לוגו יש להתחבר.');const business=await auth.getGenerationProfile();if(!business?.business_name||business.business_name.trim()!==name.trim())throw Error('כדי לשמור לוגו בפרופיל, בחרו לוגו עם שם העסק השמור. אפשר תמיד להוריד את הלוגו.');const path=u.id+'/logo-'+crypto.randomUUID()+'.png',file=await png(s);const {error}=await c.storage.from('media').upload(path,file,{contentType:'image/png',upsert:false});if(error)throw error;const url=c.storage.from('media').getPublicUrl(path).data.publicUrl;await auth.saveBusinessProfile({logo_url:url,onboarding_skipped:false});status.textContent='הלוגו נשמר בפרופיל העסק. היצירות הבאות יכולות להשתמש בו.';}catch(err){status.textContent=err.message||'שמירת הלוגו נכשלה';}finally{b.disabled=false;}}));return card;}));
   panel.append(button('גרסה בהירה / כהה',()=>{dark=!dark;draw()}),button('עוד כמו זה',()=>{run++;draw()}),grid);draw();status.textContent='ההצעות הן גרפיקה וקטורית, ללא תמונת AI או טקסט מזויף.';panel.scrollIntoView({block:'nearest'});
  }
  form.addEventListener('submit',e=>{if(by('creativeMode')?.value!=='logo'){if(panel)panel.hidden=true;return;}e.preventDefault();e.stopImmediatePropagation();const p=root.NovaBuildAuth?.getGenerationProfileCached?.();const name=by('creativeBusiness').value.trim()||p?.business_name;if(panel)panel.hidden=false;show(name,by('creativePalette').value)},true);
 }
 root.NovaBuildVectorLogos={logo,styles};if(typeof document!=='undefined')setup();
})(typeof window==='object'?window:globalThis);
