/* Composable site and storefront visual recipes. All styles are allow-listed and CSP-safe. */
(function(root){
 const palettes={
  midnight:['#102332','#b9925c','#f4f3ef'], atelier:['#25241f','#98744f','#f2eee7'], blueprint:['#102a45','#2b689b','#f3f7fb'], forest:['#1d3127','#637d68','#f1f3ed'], graphite:['#20282d','#697f8d','#f2f2f1'],
  bronze:['#3a2a20','#a47c5a','#f8f4ee'], blush:['#3a2327','#a74862','#fbf3f1'], coral:['#48251e','#b9432c','#fff0e8'], ocean:['#123548','#277783','#edf9fb'], plum:['#321c41','#8151a4','#fff5ff'],
  sand:['#382c22','#aa7140','#fff4dc'], cobalt:['#132e63','#3566d1','#edf3ff'], mint:['#14372b','#12856c','#e8f9f1'], cherry:['#3f1d26','#a83e54','#fff0f2'], amber:['#422e0f','#a96a13','#fff7de'],
  lavender:['#211d35','#7257b6','#f7f3ff'], slate:['#263541','#465f80','#edf1f5'], onyx:['#161616','#79756d','#f9f8f6'], lime:['#25301a','#527531','#f7fce9'], azure:['#12345b','#126caa','#ecfaff']
 };
 const fonts=[
 ['Frank Ruhl Libre','Assistant','Cormorant Garamond','Inter'],['Heebo','Assistant','Manrope','Inter'],['Rubik','Heebo','DM Sans','Inter'],['David Libre','Heebo','Playfair Display','DM Sans'],
 ['Noto Serif Hebrew','Noto Sans Hebrew','Libre Baskerville','Inter'],['Secular One','Assistant','Oswald','Inter'],['Alef','Heebo','Lora','DM Sans'],['Suez One','Assistant','Fraunces','Inter'],
 ['Noto Sans Hebrew','Assistant','Space Grotesk','Inter'],['Assistant','Rubik','Montserrat','DM Sans'],['Frank Ruhl Libre','Rubik','Bodoni Moda','Inter'],['Rubik','Noto Sans Hebrew','Outfit','DM Sans']
 ];
 const heroes=['editorial','split','centered','fullbleed','compact','diagonal','stacked','offset','wide-type','portrait','minimal','panoramic'];
 const orders=[
 ['services','marquee','about','gallery','why','reviews','process','cta','faq'],
 ['about','services','gallery','process','why','reviews','faq','cta','marquee'],
 ['services','process','why','about','faq','reviews','gallery','cta','marquee'],
 ['gallery','about','services','why','reviews','cta','process','faq','marquee'],
 ['services','about','faq','why','gallery','process','reviews','cta','marquee']
 ];
 const sectionNames=['hero','services','about','gallery','why','reviews','process','cta','faq','contact'];
 const configs={luxury:[3,0,10,0,0,0],editorial:[1,1,0,1,1,1],minimal:[10,4,2,1,2,0],corporate:[4,2,8,2,2,1],architectural:[11,3,5,3,1,2]};
 const clamp=(v, n, fallback=0)=>Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<n?Number(v):fallback;
 const validHex=v=>/^#[0-9a-f]{6}$/i.test(String(v||''));
 const luminance = v => { const c=v.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
 const contrast=(a,b)=>{ const x=luminance(a),y=luminance(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
 const fg=(bg)=>contrast(bg,'#ffffff')>=4.5?'#ffffff':'#000000';
 function customColors(v) { if(!v||!['dark','accent','paper'].every(k=>validHex(v[k])))return null; return [contrast(v.dark,'#ffffff')>=4.5?v.dark:'#111111',v.accent,v.paper]; }
 function normalize(raw={}, style='editorial'){
  const base=configs[style]||configs.editorial;
  const pal=Object.keys(palettes); const recipe={
   hero:clamp(raw.hero,heroes.length,base[0]), palette:pal.includes(raw.palette)?raw.palette:pal[base[1]], font:clamp(raw.font,12,base[2]),
   order:clamp(raw.order,orders.length,base[3]), nav:clamp(raw.nav,3,base[4]), cards:clamp(raw.cards,3,base[5]), motion:clamp(raw.motion,3,1),
   sections:Object.fromEntries(sectionNames.map((key,i)=>[key,clamp(raw.sections?.[key],3,(base[3]+i)%3)]))
  };
  const custom=customColors(raw.customPalette); if(custom) recipe.customPalette={dark:custom[0],accent:custom[1],paper:custom[2]};
  return recipe;
 }
 const key=r=>JSON.stringify(r);
 function history(account){try{return JSON.parse(localStorage.getItem('nb-design-history:'+account)||'[]')}catch{return []}}
 function remember(account,r){
  if(!account)return;try{const h=history(account).filter(x=>x!==key(r));localStorage.setItem('nb-design-history:'+account,JSON.stringify([key(r),...h].slice(0,30)))}catch{}
  const client=root.NovaBuildAuth?.getClient?.(); if(client&&root.NovaBuildAuth?.getCurrentUser?.()?.id===account){
   // Individual records avoid replacing history on another device.
   Promise.resolve(client.from('visual_recipe_history').upsert({user_id:account,recipe:key(r),used_at:new Date().toISOString()},{onConflict:'user_id,recipe'})).catch(()=>{});
  }
 }
 async function hydrate(account){
  const client=root.NovaBuildAuth?.getClient?.();if(!account||!client||root.NovaBuildAuth?.getCurrentUser?.()?.id!==account)return;
  try{const {data,error}=await client.from('visual_recipe_history').select('recipe').eq('user_id',account).order('used_at',{ascending:false}).limit(30);
   if(error||root.NovaBuildAuth?.getCurrentUser?.()?.id!==account)return;
   const merged=[...new Set([...history(account),...(data||[]).map(x=>x.recipe)])].slice(0,30);localStorage.setItem('nb-design-history:'+account,JSON.stringify(merged));
  }catch{}
 }
 root.addEventListener?.('novabuild:auth-state',()=>hydrate(root.NovaBuildAuth?.getCurrentUser?.()?.id));
 function pick({style,account='',exclude=[]}={}) {const used=new Set([...history(account),...exclude.map(key)]);let r;for(let i=0;i<80;i++){const rnd=n=>Math.floor(Math.random()*n);r=normalize({hero:rnd(12),palette:Object.keys(palettes)[rnd(20)],font:rnd(12),order:rnd(5),nav:rnd(3),cards:rnd(3),motion:rnd(3), sections:Object.fromEntries(sectionNames.map(k=>[k,rnd(3)]))},style);if(!used.has(key(r)))return r;} return r;}
 function colors(r){const [dark,accent,paper]=customColors(r.customPalette)||palettes[r.palette];return {dark,accent,paper,surface:paper,ink:fg(paper),muted:fg(paper),soft:paper};}
 function fontSet(r,he){const f=fonts[r.font];return {display:f[he?0:2],body:f[he?1:3],link:'https://fonts.googleapis.com/css2?family='+encodeURIComponent(f[he?0:2]).replaceAll('%20','+')+'&family='+encodeURIComponent(f[he?1:3]).replaceAll('%20','+')+'&display=swap'};}
 function css(r,he){const c=colors(r),f=fontSet(r,he),hero=heroes[r.hero];const n=(r.nav===0?'position:fixed;':r.nav===1?'position:sticky;top:0;':'position:relative;');
  const h=[
  'justify-content:flex-end;min-height:92svh','display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;min-height:86svh','justify-content:center;text-align:center;align-items:center;min-height:78svh','justify-content:flex-end;min-height:100svh','justify-content:center;min-height:55svh;padding-block:110px 55px','justify-content:center;min-height:90svh;padding-inline:9vw','justify-content:center;align-items:center;text-align:center;min-height:68svh','justify-content:center;min-height:84svh;padding-inline-start:14vw','justify-content:flex-end;min-height:82svh','justify-content:center;min-height:95svh;padding-inline-start:9vw','justify-content:center;min-height:55svh;align-items:center;text-align:center','justify-content:flex-end;min-height:71svh'
  ][r.hero];
  // All recipes share semantic markup; their composition is intentionally distinct.
  const compositions=[
   '.hero{align-items:flex-start;justify-content:flex-end}.hero-inner{max-width:64%;padding:4vw 0}.recipe-visual{position:absolute;inset:0;z-index:-1;background-image:linear-gradient(90deg,#0009,#0002),var(--recipe-photo);background-size:cover;background-position:center}',
   '.hero{grid-template-areas:"copy photo";gap:4vw}.hero-inner{grid-area:copy}.recipe-visual{grid-area:photo;min-height:60vh;background:var(--recipe-photo) center/cover}.hero-badges{grid-column:1/-1}',
   '.hero{align-items:center;text-align:center}.hero-inner{max-width:720px}.recipe-visual{position:absolute;inset:0;z-index:-1;background:linear-gradient(#0008,#000a),var(--recipe-photo) center/cover}.actions{justify-content:center}',
   '.hero{justify-content:flex-end;padding-bottom:7vw}.hero-inner{max-width:70%;background:#0009;padding:3vw}.recipe-visual{position:absolute;inset:0;z-index:-1;background:var(--recipe-photo) center/cover}',
   '.hero{min-height:52svh;display:grid;grid-template-columns:2fr 1fr;gap:4vw}.recipe-visual{min-height:240px;background:var(--recipe-photo) center/cover}.hero h1{font-size:clamp(32px,4.7vw,68px)}',
   '.hero{display:grid;grid-template-columns:1.2fr .8fr;gap:1vw}.recipe-visual{min-height:65vh;clip-path:polygon(24% 0,100% 0,100% 100%,0 100%);background:var(--recipe-photo) center/cover}',
   '.hero{display:flex;flex-direction:column;align-items:center}.hero-inner{max-width:760px}.recipe-visual{width:100%;min-height:36vh;order:2;background:var(--recipe-photo) center/cover}.hero-badges{order:3}.actions{justify-content:center}',
   '.hero{display:grid;grid-template-columns:1fr 1fr;align-items:center}.recipe-visual{min-height:55vh;background:var(--recipe-photo) center/cover;grid-column:2;grid-row:1}.hero-inner{background:var(--dark);grid-column:1;grid-row:1;margin-inline-end:-10%;z-index:1;padding:4vw;border:1px solid #fff4}',
   '.hero{justify-content:space-between}.hero-inner{max-width:100%}.recipe-visual{height:30vh;width:100%;background:var(--recipe-photo) center/cover}.hero h1{font-size:clamp(46px,9vw,130px)}',
   '.hero{display:grid;grid-template-columns:1fr 40%;gap:7vw;align-items:center}.recipe-visual{min-height:70vh;background:var(--recipe-photo) center/cover;border-radius:50% 50% 0 0}',
   '.hero{align-items:center;text-align:center;min-height:55svh}.hero-inner{max-width:680px}.actions{justify-content:center}.recipe-visual{width:42%;min-height:140px;aspect-ratio:3/1;background:var(--recipe-photo) center/cover;margin-top:2rem}',
   '.hero{display:grid;grid-template-columns:1fr 1fr;align-items:end;gap:18px}.recipe-visual{grid-column:1/-1;grid-row:1;min-height:38vh;background:var(--recipe-photo) center/cover}.hero-inner{max-width:100%;grid-column:1/-1}'
  ][r.hero].replace(/(^|[}])([^{}]+)\{/g,(_,a,b)=>a+b.split(',').map(x=>'body.design-modular '+x.trim()).join(',')+'{');
  const sectionVariants={
   hero:['.hero-inner{max-width:880px}','.hero-inner{border-inline-start:3px solid var(--accent);padding-inline-start:24px}','.hero .kicker:before{display:none}'],
   services:['.cards{grid-template-columns:repeat(3,minmax(0,1fr))}','.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.card:first-child{grid-column:1/-1}','.cards{grid-template-columns:minmax(0,1fr)}.card{min-height:220px}'],
   about:['.about-grid{grid-template-columns:1fr 1fr}','.about-grid{grid-template-columns:1fr}.about-copy{max-width:750px;margin:auto;text-align:center}','.about-grid{grid-template-columns:2fr 1fr}.about-copy{grid-column:1;grid-row:1}'],
   gallery:['.gallery-grid{grid-template-columns:repeat(3,minmax(0,1fr))}','.gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.gallery-grid figure:first-child{grid-column:1/-1}','.gallery-grid{grid-template-columns:repeat(4,minmax(0,1fr))}'],
   why:['.why-grid{grid-template-columns:1fr 1fr}','.why-grid{grid-template-columns:1fr}.why-head{text-align:center}','.why-grid{grid-template-columns:1fr 2fr}'],
   reviews:['.reviews .head{text-align:center}','.reviews .head{text-align:start;margin-inline:0}','.reviews .head{text-align:end;margin-inline-start:auto}'],
   process:['.steps{grid-template-columns:repeat(3,minmax(0,1fr))}','.steps{grid-template-columns:1fr}.steps li{border-bottom:1px solid var(--accent)}','.steps{grid-template-columns:repeat(2,minmax(0,1fr))}'],
   cta:['.cta-photo{text-align:center}','.cta-photo{text-align:start}.cta-photo .wrap{max-width:840px}','.cta-photo{text-align:end}'],
   faq:['.faq-grid{grid-template-columns:1fr 1fr}','.faq-grid{grid-template-columns:1fr}','.faq-grid{grid-template-columns:1fr 2fr}'],
   contact:['.contact-grid{grid-template-columns:1fr 1fr}','.contact-grid{grid-template-columns:1fr;text-align:center}','.contact-grid{grid-template-columns:1fr 2fr}']
  };
  const structure=Object.keys(sectionVariants).map(k=>sectionVariants[k][r.sections[k]].replace(/(^|[}])([^{}]+)\{/g,(_,a,b)=>a+b.split(',').map(x=>'body.design-modular '+x.trim()).join(',')+'{')).join('');
  const card=['border-radius:0;gap:18px;','border-radius:26px;gap:14px;','border:0;border-bottom:1px solid currentColor;box-shadow:none;gap:8px;'][r.cards];
  const variants=sectionNames.map((k)=>{const s=r.sections[k], sel=k==='hero'?'.hero':k==='cta'?'.cta-photo':'.'+k;return s===0?sel+'{--recipe-space:clamp(42px,7vw,96px)}':s===1?sel+'{--recipe-space:clamp(74px,11vw,150px)}':sel+'{--recipe-space:clamp(28px,5vw,70px)}';}).join('');
  return ':root{--paper:'+c.paper+';--dark:'+c.dark+';--surface:'+c.surface+';--ink:'+c.ink+';--accent:'+c.accent+';--display:"'+f.display+'",system-ui,sans-serif;--body:"'+f.body+'",system-ui,sans-serif}'+
    'body.design-modular h1,body.design-modular h2,body.design-modular h3{font-family:var(--display);letter-spacing:normal}body.design-modular .nav{'+n+'background:'+c.dark+';color:'+fg(c.dark)+'}'+
    'body.design-modular .hero{'+h+';background-color:'+c.dark+';color:#fff}body.design-modular .hero h1{font-size:clamp(38px,'+(r.hero===8?'9vw':'6vw')+',94px);overflow-wrap:anywhere}'+
    (hero==='diagonal'?'body.design-modular .hero:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(135deg,transparent 55%,#0006 55%)}':'')+
    'body.design-modular .card:not(.has-img),body.design-modular .product-card{'+card+'}body.design-modular .card.has-img{'+card+';background-size:cover}body.design-modular .btn:not(.btn-ghost):not(.btn-light){background:'+c.accent+';color:'+fg(c.accent)+'}'+
    variants+'body.design-modular :is(.services,.about,.gallery,.why,.reviews,.process,.faq,.contact,.cta-photo){padding-block:var(--recipe-space)}'+
    (r.sections.services===1?'@media(min-width:900px){body.design-modular .cards{grid-template-columns:repeat(2,minmax(0,1fr))}}':r.sections.services===2?'body.design-modular .cards{grid-template-columns:minmax(0,1fr)}':'')+
    (r.sections.gallery===2?'body.design-modular .gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr))}':'')+
    (r.motion===0?'body.design-modular *,body.design-modular *:before,body.design-modular *:after{animation:none!important;transition:none!important}':r.motion===2?'body.design-modular .track{animation-duration:24s}':'')+
    compositions+structure+'body.design-modular .hero:not(.has-photo) .recipe-visual{display:none}'+
    '@media(max-width:700px){body.design-modular .hero{display:flex;padding-inline:22px;min-height:66svh}body.design-modular .hero-inner{max-width:100%;margin:0;padding:12px}.design-modular .recipe-visual{min-height:180px;width:100%;clip-path:none}.design-modular .hero .recipe-visual:not(:first-child){grid-column:auto}.design-modular :is(.about-grid,.why-grid,.contact-grid,.faq-grid,.steps,.cards){grid-template-columns:1fr}.design-modular .about-copy{grid-column:auto;grid-row:auto}body.design-modular .nav{gap:12px}.design-modular .card{min-width:0}}';
 }
 const descriptors=Object.keys(palettes).map((p,i)=>normalize({hero:i%12,palette:p,font:i%12,order:i%5,nav:i%3,cards:(i+1)%3,motion:i%3},'editorial'));
 root.NovaBuildDesignSystem={palettes,fonts,heroes,orders,sectionNames,normalize,pick,remember,hydrate,history,key,colors,fontSet,css,contrast,fg,descriptors};
})(typeof window==='object'?window:globalThis);
