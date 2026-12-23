/* Editable social creatives; no automatic publication or spend. Real PNG composition. */
(function(root){
 const formats=[[1080,1080],[1080,1350],[1080,1920]];
 const palettes=[['#171726','#d9b46d'],['#173c42','#cde6d6'],['#39304d','#eccbda']];
 const drafts=new WeakMap();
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
 // Split even long unbroken tokens, without splitting surrogate pairs or stripping user text.
 function lines(ctx,text,max){
  const result=[];
  for(const para of String(text||'').split('\n')){
   let row='';
   for(const word of para.split(/\s+/)){
    if(!word)continue;
    if(row&&ctx.measureText(row+' '+word).width<=max){row+=' '+word;continue;}
    if(row){result.push(row);row='';}
    for(const ch of Array.from(word)){
     if(row&&ctx.measureText(row+ch).width>max){result.push(row);row='';}
     row+=ch;
    }
   }
   if(row)result.push(row);
  }
  return result;
 }
 function fit(ctx,text,width,height,desired,min,weight){
  for(let size=desired;size>=min;size-=2){
   ctx.font=weight+' '+size+'px Arial';
   const rows=lines(ctx,text,width), step=Math.ceil(size*1.23);
   if(rows.length*step<=height)return {rows,step,size};
  }
  // Keep every character rather than silently deleting the end of a headline.
  let size=Math.max(8,min-2);
  for(;size>=8;size-=2){ctx.font=weight+' '+size+'px Arial';const rows=lines(ctx,text,width),step=Math.ceil(size*1.23);if(rows.length*step<=height)return {rows,step,size};}
  return {rows:[],step:0,size:8};
 }
 function compose(canvas,v,image,logo) {
  const [w,h]=formats[v.format]||formats[0], c=canvas.getContext('2d');canvas.width=w;canvas.height=h;
  const theme=Number(v.theme)||0,[bg,accent]=palettes[theme%3],g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,bg);g.addColorStop(1,'#101116');c.fillStyle=g;c.fillRect(0,0,w,h);
  if(image&&image.naturalWidth){const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;c.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);const shade=c.createLinearGradient(0,0,0,h);shade.addColorStop(0,theme===2?'#000b':'#0003');shade.addColorStop(1,theme===2?'#0004':'#000e');c.fillStyle=shade;c.fillRect(0,0,w,h);}
  else{c.strokeStyle=accent;c.lineWidth=2;for(let i=0;i<4;i++){c.beginPath();c.arc(w*.84,h*.20,w*(.09+i*.07),0,Math.PI*2);c.stroke();}}
  const rtl=/[\u0590-\u05ff]/.test(v.headline+v.caption), x=theme===1?w*.5:(rtl?w*.93:w*.07);
  if(logo?.naturalWidth&&logo?.naturalHeight){
   // Keep the wordmark readable on any photo, not over the headline.
   const boxW=w*.20,boxH=w*.105,boxX=rtl?w*.93-boxW:w*.07,boxY=v.format===2?h*.075:h*.05,scale=Math.min((boxW-w*.024)/logo.naturalWidth,(boxH-w*.016)/logo.naturalHeight),lw=logo.naturalWidth*scale,lh=logo.naturalHeight*scale;
   c.fillStyle='#f8f7f4';c.fillRect(boxX,boxY,boxW,boxH);c.drawImage(logo,boxX+(boxW-lw)/2,boxY+(boxH-lh)/2,lw,lh);
  }
  c.direction=rtl?'rtl':'ltr';c.textAlign=theme===1?'center':rtl?'right':'left';c.textBaseline='top';
  const top=h*(theme===2?.16:.49), bottom=h*.91, content=bottom-top;
  // Story margins intentionally leave space for platform overlays at top and bottom.
  const ruleX=theme===1?w*.43:rtl?w*.79:w*.07;
  c.fillStyle=accent;c.fillRect(ruleX,top,w*.14,6);
  const textTop=top+w*.035, ctaBudget=v.cta?Math.min(content*.30,w*.14):0;
  const headline=fit(c,v.headline,w*.86,content-w*.07-ctaBudget,Math.floor(w*.072),28,'700');
  c.fillStyle='#fff';c.font='700 '+headline.size+'px Arial';let y=textTop;
  for(const ln of headline.rows){c.fillText(ln,x,y);y+=headline.step;}
  if(v.cta){const cta=fit(c,v.cta,w*.86,Math.max(w*.04,bottom-y-w*.015),Math.floor(w*.038),22,'600');
   c.fillStyle=accent;c.font='600 '+cta.size+'px Arial';y+=w*.015;for(const ln of cta.rows){c.fillText(ln,x,y);y+=cta.step;}}
 }
 function download(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }
 function mount(cp,n,options={}) {
  const en=options.lang==='en';
  const t=(he,english)=>en?english:he;
  const labels=[t('פיד 1:1','Feed 1:1'),t('פיד 4:5','Feed 4:5'),t('סטורי / ריל 9:16 (תמונה סטטית)','Story / Reel 9:16 (static image)')];
  const host=document.createElement('section');host.className='pr-post-variants';host.lang=en?'en':'he';host.dir=en?'ltr':'rtl';const label=document.createElement('h4');label.textContent=t('3 גרסאות לפוסט · טיוטה לעריכה','3 post drafts · edit before sharing');host.append(label);
  if(!drafts.has(cp))drafts.set(cp,variants(cp).map(v=>({...v,photo:null,imageRun:0})));
  const designs=drafts.get(cp);if(designs.length!==3)label.textContent=t('לא התקבלו שלוש טיוטות עם טקסט מלא. נסו שוב.','Three complete drafts were not returned. Please try again.');
  let businessLogo=null;const refreshLogo=[];
  const logoStatus=document.createElement('p');logoStatus.setAttribute('role','status');logoStatus.className='fine-print';logoStatus.hidden=true;host.append(logoStatus);
  if(/^https:\/\/[^\s'"<>]+$/i.test(options.logoUrl||'')){
   const img=new Image();img.crossOrigin='anonymous';img.onload=()=>{businessLogo=img;refreshLogo.forEach(fn=>fn());};img.onerror=()=>{logoStatus.hidden=false;logoStatus.textContent=t('הלוגו השמור לא ניתן לטעינה לייצוא; הפוסט ללא לוגו.','The saved logo could not load for export; the post has no logo.');};img.src=options.logoUrl;
  }
  designs.forEach((v,i)=>{
   const article=document.createElement('article'),canvas=document.createElement('canvas'),preview=document.createElement('div'),status=document.createElement('p');
   article.className='pr-post-variant';article.style='min-width:0;padding:12px;border:1px solid #666;border-radius:14px;display:grid;gap:10px';
   canvas.style='width:100%;height:auto;display:block';canvas.setAttribute('role','img');preview.style='border:1px solid #999;border-radius:12px;overflow:hidden';
   const socialCaption=document.createElement('div');socialCaption.style='padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5';
   const top=document.createElement('div');top.style='display:flex;align-items:center;gap:8px;padding:12px;overflow-wrap:anywhere';const avatar=document.createElement('span');avatar.textContent=Array.from(options.businessName||n)[0]||'•';avatar.style='background:#3f4858;color:white;flex:0 0 32px;height:32px;display:grid;place-items:center;border-radius:50%';const account=document.createElement('strong');account.textContent=options.businessName||n;top.append(avatar,account);
   preview.append(top,canvas,socialCaption);
   const hashtags=()=>v.hashtags.split(/\s+/).filter(Boolean).map(x=>'#'+x.replace(/^#+/,'')).join(' ');
   const caption=()=>[v.headline,v.caption,v.cta,hashtags()].filter(Boolean).join('\n');
   const redraw=()=>{compose(canvas,v,v.photo,businessLogo);canvas.setAttribute('aria-label',[v.headline,v.cta].filter(Boolean).join('. '));socialCaption.textContent=[v.caption,v.cta,hashtags()].filter(Boolean).join('\n');};
   refreshLogo.push(()=>{if(businessLogo){const img=document.createElement('img');img.src=businessLogo.src;img.alt=options.businessName||n;img.style='width:32px;height:32px;object-fit:contain;background:#f8f7f4;border-radius:6px';avatar.replaceChildren(img);}redraw();});
   const heading=document.createElement('strong');heading.textContent=t('גרסה ','Version ')+(i+1)+' · '+n;article.append(heading,preview);
   const formatLabel=document.createElement('label'),format=document.createElement('select');formatLabel.textContent=t('פורמט תמונה','Image format');labels.forEach((label,j)=>{const o=document.createElement('option');o.value=String(j);o.textContent=label;format.append(o)});format.value=String(v.format);format.onchange=()=>{v.format=Number(format.value);redraw();};formatLabel.append(format);article.append(formatLabel);
   const field=(name,key,multi=false)=>{const l=document.createElement('label'),input=document.createElement(multi?'textarea':'input');l.textContent=name;input.value=v[key];input.style='width:100%;min-width:0;box-sizing:border-box';input.maxLength=key==='caption'?800:key==='headline'?100:key==='cta'?80:528;input.addEventListener('input',()=>{v[key]=input.value;redraw()});l.append(input);article.append(l);};
   field(t('כותרת','Headline'),'headline');field(t('טקסט הפוסט','Post caption'),'caption',true);field(t('קריאה לפעולה','Call to action'),'cta');field(t('האשטגים (מופרדים ברווחים)','Hashtags (space-separated)'),'hashtags');
   const img=document.createElement('input');img.type='file';img.accept='image/jpeg,image/png,image/webp';img.setAttribute('aria-label',t('החלף תמונת פוסט','Replace post image'));img.style='width:100%;min-width:0;box-sizing:border-box';
   img.onchange=()=>{const f=img.files[0];img.value='';if(!f)return;const run=++v.imageRun;if(!/^(image\/(jpeg|png|webp))$/.test(f.type)||f.size>5*1024*1024){status.textContent=t('בחרו תמונת JPG, PNG או WebP עד 5MB.','Choose JPG, PNG or WebP up to 5 MB.');return;}const u=URL.createObjectURL(f),p=new Image();p.onload=()=>{if(run===v.imageRun){v.photo=p;redraw();status.textContent=t('תמונת בעל העסק שולבה.','Owner photo added.');}URL.revokeObjectURL(u);};p.onerror=()=>{URL.revokeObjectURL(u);if(run===v.imageRun)status.textContent=t('לא הצלחנו לטעון תמונה.','Unable to load the image.');};p.src=u;};article.append(img);
   const action=(title,fn)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=title;b.onclick=fn;article.append(b);return b;};
   action(t('יצירת תמונת AI (אופציונלי)','Create an AI image (optional)'),async e=>{const b=e.currentTarget;b.disabled=true;const run=++v.imageRun;try{if(!root.NovaBuildAuth?.imageViaWorker)throw Error(t('מנוע התמונות לא מחובר','Image engine is not connected'));const r=await root.NovaBuildAuth.imageViaWorker('Business-specific advertising photo, no text. '+v.imagePrompt+' '+v.headline+' '+v.caption.slice(0,300));if(run!==v.imageRun)return;
     if(!/^image\/(png|jpeg|webp)$/.test(r?.mimeType)||!r?.imageBase64)throw Error(t('לא הוחזרה תמונה תקינה','No valid image returned'));const p=new Image();p.onload=()=>{if(run===v.imageRun){v.photo=p;redraw();status.textContent=t('תמונת המחשה באמצעות AI.','AI-generated illustrative image.')}};p.onerror=()=>{if(run===v.imageRun)status.textContent=t('לא הצלחנו לטעון תמונה.','Unable to load the image.')};p.src='data:'+r.mimeType+';base64,'+r.imageBase64;
    }catch(err){if(run===v.imageRun)status.textContent=err.message||t('יצירת תמונה נכשלה','Image generation failed');}finally{b.disabled=false;}});
   const filename=()=>['square','portrait','story'][v.format]+'-novablink-post-'+(i+1)+'.png';
   const blobify=fn=>canvas.toBlob(blob=>{if(!blob){status.textContent=t('הייצוא נכשל; נסו שוב.','Export failed; please try again.');return;}fn(blob);},'image/png');
   const downloadPost=()=>blobify(blob=>{download(blob,filename());status.textContent=t('קובץ PNG הורד.','PNG download started.');});
   action(t('הורד פוסט PNG','Download post PNG'),downloadPost);
   action(t('העתק כיתוב והאשטגים','Copy caption and hashtags'),async()=>{try{await navigator.clipboard.writeText(caption());status.textContent=t('הכיתוב הועתק.','Caption copied.')}catch{status.textContent=t('יש להעתיק ידנית.','Please copy the caption manually.')}});
   action(t('הורד ושתף','Download and share'),()=>{
    // Synchronous conversion preserves iOS' click activation for navigator.share.
    // If the browser cannot share a file, start a real download instead of just describing it.
    try{
     const data=canvas.toDataURL('image/png').split(',')[1],bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)),file=new File([bytes],filename(),{type:'image/png'});
     if(navigator.canShare?.({files:[file]})&&navigator.share){
      status.textContent=t('בחרו יעד לשיתוף. לא מתבצע פרסום אוטומטי.','Choose a destination. Nothing is posted automatically.');
      navigator.share({files:[file],text:caption()}).then(()=>{status.textContent=t('בקשת השיתוף נשלחה למכשיר.','The share request reached your device.');}).catch(err=>{if(err?.name==='AbortError'){status.textContent=t('השיתוף בוטל.','Sharing was canceled.');return;}download(file,filename());status.textContent=t('השיתוף אינו נתמך; קובץ PNG הורד. העתיקו את הכיתוב בנפרד.','Sharing failed; the PNG download started. Copy the caption separately.');});
     }else{download(file,filename());status.textContent=t('קובץ PNG הורד. העתיקו את הכיתוב והעלו ידנית; אין פרסום אוטומטי.','PNG download started. Copy the caption and upload manually; nothing was posted.');}
    }catch(err){status.textContent=t('הייצוא נכשל; נסו שוב.','Export failed; please try again.');}
   });
   status.textContent=(v.generated?t('גרסת עריכה שנוצרה מהטקסט המקורי. ','Edit variant derived from the original text. '):'')+t('טיוטת עריכה מקומית. ניתן להוריד בכל עת. לא פורסם ולא בוצע חיוב.','Local editable draft. Download at any time. No post or charge.');status.setAttribute('role','status');article.append(status);host.append(article);redraw();
  });
  host.style='display:grid;gap:12px';return host;
 }
 root.NovaBuildCampaignPosts={variants,compose,mount};
})(typeof window==='object'?window:globalThis);
