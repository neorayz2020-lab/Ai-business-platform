/* Editable social creatives; no automatic publication or spend. Real PNG composition. */
(function(root){
 const formats=[[1080,1080],[1080,1350],[1080,1920]];
 const palettes=[['#171726','#d9b46d'],['#173c42','#cde6d6'],['#39304d','#eccbda']];
 const clean=(v,n)=>String(v??'').trim().slice(0,n);
 function variants(cp){
  const source=Array.isArray(cp.variants)?cp.variants.filter(v=>clean(v?.headline,100)&&clean(v?.primaryText,800)):[], seen=new Set();
  const rtl=/[\u0590-\u05ff]/.test(String(cp.headline||source[0]?.headline||'')+String(cp.primaryText||''));
  const base=source[0]||cp;
  const hooks=rtl?['','רוצים לדעת יותר?','גלו עוד:']:['','Want to know more?','Discover more:'];
  const out=[];
  function add(v,i,generated=false){
   const item={format:i,theme:i,headline:clean(v.headline,100),caption:clean(v.primaryText,800),cta:clean(v.cta||cp.cta,80),hashtags:(Array.isArray(v.hashtags)?v.hashtags:Array.isArray(cp.hashtags)?cp.hashtags:[]).map(x=>clean(x,44).replace(/^#+/,'').replace(/\s+/g,'')).filter(Boolean).slice(0,12).join(' '),imagePrompt:clean(v.imagePrompt||cp.imagePrompt,600),generated};
   if(!item.headline||!item.caption)return false;
   const key=(item.headline+'|'+item.caption+'|'+item.cta).toLowerCase().replace(/\s+/g,' ');if(seen.has(key))return false;seen.add(key);out.push(item);return true;
  }
  for(const v of source){if(out.length===3)break;add(v,out.length);}
  for(let i=0;out.length<3&&i<hooks.length;i++){
   const hook=hooks[i], h=clean(base.headline||cp.headline,80), t=clean(base.primaryText||cp.primaryText,700);
   add({...base,headline:hook?hook+' '+h:h,primaryText:hook?h+'\n'+t:t,cta:base.cta||cp.cta},out.length,true);
  }
  return out;

 }
 function lines(ctx,text,max){const result=[];for(const para of text.split('\n')){let row='';for(const word of para.split(/\s+/)){if(row&&ctx.measureText(row+' '+word).width>max){result.push(row);row='';}row+=(row?' ':'')+word;}if(row)result.push(row);}return result;}
 function compose(canvas,v,image) {
  const [w,h]=formats[v.format]||formats[0], c=canvas.getContext('2d');canvas.width=w;canvas.height=h;const [bg,accent]=palettes[v.theme%3];const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,bg);g.addColorStop(1,'#101116');c.fillStyle=g;c.fillRect(0,0,w,h);
  if(image&&image.naturalWidth){const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;c.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,'#0004');shade.addColorStop(1,'#000e');c.fillStyle=shade;c.fillRect(0,0,w,h);}
  else{c.strokeStyle=accent;c.lineWidth=2;for(let i=0;i<4;i++){c.beginPath();c.arc(w*.84,h*.20,w*(.09+i*.07),0,Math.PI*2);c.stroke();}}
  const rtl=/[\u0590-\u05ff]/.test(v.headline+v.caption); c.direction=rtl?'rtl':'ltr';c.textAlign=rtl?'right':'left';const x=v.theme===1?w*.5:(rtl?w*.93:w*.07);if(v.theme===1)c.textAlign='center';
  c.fillStyle=accent;c.fillRect(v.theme===1?w*.43:w*.07,h*(v.theme===2?.18:.52),w*.14,6);c.fillStyle='#fff';c.font='700 '+Math.floor(w*.072)+'px Arial';let y=h*(v.theme===2?.26:.60);for(const ln of lines(c,v.headline,w*.86).slice(0,4)){c.fillText(ln,x,y);y+=w*.088;}
  c.fillStyle=accent;c.font='600 '+Math.floor(w*.038)+'px Arial';for(const ln of lines(c,v.cta,w*.86).slice(0,2)){c.fillText(ln,x,Math.min(y+w*.05,h*.94));y+=w*.05;}
 }
 function mount(cp,n){
  const host=document.createElement('section');host.className='pr-post-variants';const label=document.createElement('h4');label.textContent='3 גרסאות לפוסט · טיוטה לעריכה';host.append(label);
  const designs=variants(cp);if(designs.length!==3){label.textContent='לא התקבלו שלוש טיוטות עם טקסט מלא. נסו שוב.';}designs.forEach((v,i)=>{const article=document.createElement('article'), canvas=document.createElement('canvas'), preview=document.createElement('div'), status=document.createElement('p');article.style='min-width:0;padding:12px;border:1px solid #666;border-radius:14px;display:grid;gap:8px';canvas.style='width:100%;height:auto;display:block';preview.style='border:1px solid #999;border-radius:12px;overflow:hidden';const socialCaption=document.createElement('div');socialCaption.style='padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5';preview.append(canvas,socialCaption);let photo=null;const redraw=()=>{compose(canvas,v,photo);socialCaption.textContent=[n,v.caption,v.cta,v.hashtags.split(/\s+/).filter(Boolean).map(x=>'#'+x.replace(/^#+/,'')).join(' ')].filter(Boolean).join('\n');};
   const heading=document.createElement('strong');heading.textContent=n+' · '+['פיד 1:1','פיד 4:5','סטורי / ריל 9:16 (תמונה סטטית)'][i];article.append(heading,preview);
   const field=(name,key,multi=false)=>{const l=document.createElement('label'),input=document.createElement(multi?'textarea':'input');l.textContent=name;input.value=v[key];input.maxLength=key==='caption'?800:120;input.addEventListener('input',()=>{v[key]=input.value;redraw()});l.append(input);article.append(l);};field('כותרת','headline');field('טקסט הפוסט','caption',true);field('קריאה לפעולה','cta');field('האשטגים (מופרדים ברווחים)','hashtags');
   const img=document.createElement('input');img.type='file';img.accept='image/jpeg,image/png,image/webp';img.setAttribute('aria-label','החלף תמונת פוסט');img.onchange=()=>{const f=img.files[0];if(!f)return;if(!/^(image\/(jpeg|png|webp))$/.test(f.type)||f.size>5*1024*1024){status.textContent='בחרו תמונת JPG, PNG או WebP עד 5MB.';return;}const u=URL.createObjectURL(f),p=new Image();p.onload=()=>{photo=p;redraw();URL.revokeObjectURL(u);status.textContent='תמונת בעל העסק שולבה.'};p.onerror=()=>{URL.revokeObjectURL(u);status.textContent='לא הצלחנו לטעון תמונה.'};p.src=u;};article.append(img);
   const action=(title,fn)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=title;b.onclick=fn;article.append(b);return b;};
   action('יצירת תמונת AI (אופציונלי)',async e=>{const b=e.currentTarget;b.disabled=true;try{if(!root.NovaBuildAuth?.imageViaWorker)throw Error('מנוע התמונות לא מחובר');const r=await root.NovaBuildAuth.imageViaWorker('Business-specific advertising photo, no text; '+v.imagePrompt);const p=new Image();p.onload=()=>{photo=p;redraw();status.textContent='תמונת המחשה באמצעות AI.'};p.src='data:'+r.mimeType+';base64,'+r.imageBase64;}catch(err){status.textContent=err.message||'יצירת תמונה נכשלה';}finally{b.disabled=false;}});
   action('הורד פוסט PNG',()=>{canvas.toBlob(blob=>{if(!blob)return;const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download='novablink-post-'+(i+1)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);},'image/png')});
   const caption=()=>v.caption+'\n'+v.cta+'\n'+v.hashtags.split(/\s+/).filter(Boolean).map(x=>'#'+x.replace(/^#+/,'')).join(' ');
   action('העתק כיתוב והאשטגים',async()=>{try{await navigator.clipboard.writeText(caption());status.textContent='הכיתוב הועתק.'}catch{status.textContent='יש להעתיק ידנית.'}});
   action('הורד ושתף',()=>{canvas.toBlob(async blob=>{if(!blob){status.textContent='הייצוא נכשל; נסו שוב.';return;}const file=new File([blob],'novablink-post.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],text:caption()})}catch(_){} }else status.textContent='שתפו ידנית לאחר הורדת PNG והעתקת הכיתוב. אין חיבור לפרסום אוטומטי.'},'image/png')});
   status.textContent=(v.generated?'גרסת עריכה שנוצרה מהטקסט המקורי. ':'')+'תבנית גרפית עד שמוסיפים תמונה. לא פורסם ולא בוצע חיוב.';status.setAttribute('role','status');article.append(status);host.append(article);redraw();
  });host.style='display:grid;gap:12px';return host;
 }
 root.NovaBuildCampaignPosts={variants,compose,mount};
})(typeof window==='object'?window:globalThis);
