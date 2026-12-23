(()=>{'use strict';
 const script=document.currentScript;if(!script)return;
 const base=new URL(script.src),id=base.searchParams.get('id');
 if(!/^[a-f0-9-]{36}$/.test(id)||document.querySelector('[data-nova-widget]'))return;
 // Remembers the visitor's answer and a random visit number for this tab only, so moving between pages is one visit and one question.
 const memory={get(){try{return sessionStorage.getItem('nova-visit-'+id)||'';}catch{return '';}},set(v){try{sessionStorage.setItem('nova-visit-'+id,v);}catch{}},hadCart(){try{return sessionStorage.getItem('nova-cart-'+id)==='1';}catch{return false;}},markCart(v){try{sessionStorage.setItem('nova-cart-'+id,v?'1':'');}catch{}}};
 // Reads the shopper's own cart from the shop's public cart address. Product facts only.
 const shopCart=async()=>{
  const read=async url=>{const r=await fetch(url,{credentials:'same-origin',headers:{Accept:'application/json'},signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('No cart');return r.json();};
  const whole=v=>Math.max(0,Math.round(Number(v)||0));
  if(window.Shopify){
   const c=await read((window.Shopify.routes?.root||'/')+'cart.js');
   return {items:(c.items||[]).slice(0,30).map(i=>({name:String(i.product_title||i.title||''),variant:i.variant_title&&i.variant_title!=='Default Title'?String(i.variant_title):'',qty:whole(i.quantity),price:whole(i.final_price??i.price)})),totalMinor:whole(c.total_price),currency:String(c.currency||'')};
  }
  if(document.body.matches('[class*="woocommerce"]')||window.wc_add_to_cart_params||window.wc_cart_fragments_params||document.querySelector('[class*="wc-block"],[id^="woocommerce-"],[id^="wc-"]')){
   const root=document.querySelector('link[rel="https://api.w.org/"]')?.href,base=root&&new URL(root).origin===location.origin?root:location.origin+'/wp-json/';
   const c=await read(base+'wc/store/v1/cart'),unit=c.totals?.currency_minor_unit??2,cents=v=>whole((Number(v)||0)*10**(2-unit));
   return {items:(c.items||[]).slice(0,30).map(i=>({name:new DOMParser().parseFromString(String(i.name||''),'text/html').body.textContent,variant:(i.variation||[]).map(v=>v.value).join(', '),qty:whole(i.quantity),price:cents(i.prices?.price)})),totalMinor:cents(c.totals?.total_price),currency:String(c.totals?.currency_code||'')};
  }
  // A store built with its own code can offer its cart: window.NovaBlinkCart = () => ({items:[{name,variant,qty,price}],totalMinor,currency}).
  if(typeof window.NovaBlinkCart==='function'){const c=await window.NovaBlinkCart();return {items:(c?.items||[]).slice(0,30).map(i=>({name:String(i.name||''),variant:String(i.variant||''),qty:whole(i.qty),price:whole(i.price)})),totalMinor:whole(c?.totalMinor),currency:String(c?.currency||'ILS')};}
  if(window.AveraPrices&&window.AveraBasketOffer)return averaCart();
  return null;
 };
 // LIAM AVERA keeps [product, shade, quantity, size] rows in the browser; prices and the 2+1 offer come from the store's own scripts.
 const averaCart=()=>{
  const prices=window.AveraPrices,sets=new Map((window.AveraSales?.sets||[]).map(x=>[x.id,x])),shades={silver:'כסוף',rose:'רוז גולד',yellow:'זהב צהוב'},sizes={small:'קטן',medium:'בינוני',large:'גדול'};
  let saved;try{saved=JSON.parse(localStorage.getItem('avera.owner-items.v1')||'[]');}catch{saved=[];}
  const listed=[...document.querySelectorAll('#checkoutPreviewList>li')],items=[],rows=[];
  for(const row of (Array.isArray(saved)?saved:[]).slice(0,30)){
   if(!Array.isArray(row))continue;const id=String(row[0]).startsWith('lumiere-')?'lumiere':String(row[0]),[,shade,qty,size]=row,set=sets.get(id),price=Object.hasOwn(prices,id)?prices[id]:null;
   if(!Number.isInteger(qty)||qty<1||(!set&&!price))continue;
   const unit=set?set.unit:(Object.hasOwn(sizes,size)&&price[size])||price.now;
   const card=document.getElementById(id)?.querySelector('.new-jewel-name'),line=listed[items.length]?.querySelector('.order-product-he,.order-set-name');
   const name=set?.name||(card||line)?.textContent.trim()||id.split('-').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
   items.push({name,variant:[shades[shade],sizes[size]||(size?'מידה '+size:'')].filter(Boolean).join(' · '),qty,price:Math.round(unit*100)});rows.push({count:qty,unit});
  }
  return {items,totalMinor:Math.round((window.AveraBasketOffer.quote(rows).total||0)*100),currency:'ILS'};
 };
 const api=(route)=>base.origin+'/api/external-widget-'+route+'?id='+encodeURIComponent(id);
 const post=async payload=>{const r=await fetch(api('event'),{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:true,signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('לא נשלח');};
 const start=async()=>{
 try{
 const r=await fetch(api('config'),{credentials:'omit',signal:AbortSignal.timeout(5000)});if(!r.ok)return;
 const cfg=await r.json();const host=document.createElement('div');host.dataset.novaWidget='';const root=host.attachShadow({mode:'closed'});
 const style=document.createElement('style');style.textContent=':host{all:initial;position:fixed;bottom:16px;left:16px;z-index:100000;width:min(290px,calc(100vw - 32px));font:14px system-ui;color:#17232b;direction:rtl} section{background:#fff;color:#17232b;box-shadow:0 3px 20px #0003;border-radius:12px;padding:10px;max-height:75vh;overflow:auto} button,a,input,textarea{font:inherit;box-sizing:border-box} button,a{display:inline-block;margin:3px;padding:8px;border:0;border-radius:6px;background:#17232b;color:#fff;cursor:pointer;text-decoration:none} input:not([type=checkbox]),textarea{display:block;width:100%;margin:6px 0;padding:6px;border:1px solid #666;border-radius:4px} label{display:block;margin:6px 0} p{margin:6px 0;overflow-wrap:anywhere} section:empty{display:none}';root.append(style);
 const panel=document.createElement('section');root.append(panel);const add=(tag,text,parent=panel)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const link=(text,url,parent=panel)=>{const e=add('a',text,parent);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;};
 if(cfg.banner)add('p',cfg.banner);
 const wa=cfg.whatsapp&&/^[1-9]\d{7,14}$/.test(cfg.whatsapp)?link('וואטסאפ','https://wa.me/'+cfg.whatsapp):null;
 if(wa)wa.dataset.novaAction='whatsapp';
 if(cfg.instagram&&/^[\w.]{1,30}$/.test(cfg.instagram))link('אינסטגרם','https://www.instagram.com/'+cfg.instagram+'/');
 let privacy='';try{const p=new URL(cfg.privacyURL);if(p.protocol==='https:')privacy=p.href;}catch{}
 if(cfg.leads&&privacy){
  const details=add('details','');add('summary','השאירו פרטים',details);const form=add('form','',details);
  const field=(label,max)=>{const l=add('label',label,form),f=add('input','',l);f.required=true;f.maxLength=max;return f;};const name=field('שם',160),contact=field('טלפון או אימייל',200);
  const l=add('label','',form),consent=add('input','',l);consent.type='checkbox';consent.required=true;l.append(' אני מסכים להעברת פרטי הפנייה לעסק באמצעות NovaBlink. ');link('מדיניות הפרטיות',privacy,l);
  const send=add('button','שלח פנייה',form);send.type='submit';send.dataset.novaAction='lead-submit';const status=add('p','',form);status.setAttribute('role','status');
  form.addEventListener('submit',async e=>{e.preventDefault();if(!consent.checked)return;send.disabled=true;try{await post({kind:'lead',consent:true,name:name.value,contact:contact.value});status.textContent='הפנייה נשלחה';form.reset();}catch{status.textContent='לא הצלחנו לשלוח. אפשר לנסות שוב.';}finally{send.disabled=false;}});
 }
 if(cfg.analytics&&privacy&&memory.get()!=='no'){const box=add('div','');add('p',cfg.commerce?'לאפשר לחנות למדוד את הביקור ואת המוצרים שבסל? בלי שם ובלי פרטי קשר. מזהה זמני נשמר עד סגירת הלשונית.':'לאפשר מדידת כניסה אנונימית? בלי עוגיות. מזהה זמני נשמר עד סגירת הלשונית.',box);link('מדיניות הפרטיות',privacy,box);const yes=add('button','אפשר',box),no=add('button','לא עכשיו',box);yes.type=no.type='button';yes.dataset.novaAction='analytics-accept';no.dataset.novaAction='analytics-decline';let sent=false,session='',heartbeat=null,enabled=false;
 yes.onclick=async()=>{if(sent)return;sent=true;const known=/^[a-f0-9-]{36}$/.test(memory.get());session=known?memory.get():crypto.randomUUID();try{
  await post({kind:'entry',session,consent:true});if(known)post({kind:'heartbeat',session,consent:true}).catch(()=>{});memory.set(session);enabled=true;box.replaceChildren();const stop=add('button','בטל הסכמת מדידה',box);stop.type='button';stop.dataset.novaAction='analytics-revoke';
  const event=(kind,extra={})=>enabled?post({kind,session,consent:true,...extra}).catch(()=>{}):Promise.resolve();
  heartbeat=setInterval(()=>{if(!document.hidden)event('heartbeat');},30000);
  const visibility=()=>event(document.hidden?'exit':'heartbeat'),leave=()=>event('exit');
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);
  const cart=e=>{const d=e.detail||{};if(cfg.commerce&&['product_view','add','remove','cart_summary','checkout','whatsapp_click'].includes(d.kind)){event(d.kind,{product:d.product,quantity:d.quantity,amountMinor:d.amountMinor,currency:d.currency});}};
  window.addEventListener('novablink:commerce',cart);
  let last='',timer=null,tries=0;
  const readCart=async()=>{
   if(!enabled||!cfg.commerce||tries>2)return;
   try{const c=await shopCart();if(!c){tries=3;return;}tries=0;const now=JSON.stringify(c);if(!enabled||now===last||(!last&&!c.items.length&&!memory.hadCart()))return;await post({kind:'cart',session,consent:true,...c});last=now;memory.markCart(c.items.length>0);}catch{tries++;}
  };
  // Shops update the cart in the background after a click, so look again shortly after one.
  const clicked=e=>{
   const link=e.target?.closest?.('a[href],button,input[type=submit]');if(!link||!cfg.commerce)return;
   if(link.matches('[name="checkout"],.checkout-button,.wc-block-cart__submit-button')||/\/checkout(s)?(\.html?)?(\/|$|\?)/.test(link.getAttribute('href')||''))event('checkout');
   if(link.matches('[data-novablink-order],#checkoutWhatsApp[href]'))event('whatsapp_click');
   clearTimeout(timer);timer=setTimeout(readCart,1500);
  };
  if(cfg.commerce){document.addEventListener('click',clicked,true);readCart();}
  const cartLoop=setInterval(()=>{if(!document.hidden)readCart();},20000);
  const clickedWA=()=>{if(cfg.commerce)event('whatsapp_click');};wa?.addEventListener('click',clickedWA);
  stop.onclick=()=>{event('exit');enabled=false;memory.set('no');clearInterval(heartbeat);clearInterval(cartLoop);clearTimeout(timer);document.removeEventListener('click',clicked,true);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',leave);window.removeEventListener('novablink:commerce',cart);wa?.removeEventListener('click',clickedWA);box.remove();};
 }catch{sent=false;}};no.onclick=()=>{memory.set('no');box.remove();};if(memory.get())yes.onclick();}
 if(!panel.children.length)return;
 document.body.append(host);
 }catch{/* External website stays functional when the service fails. */}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
