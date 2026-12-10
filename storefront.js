/* Public storefront: published products only; creates pending orders and never accepts payment credentials. */
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const slug = String(params.get('slug') || '').toLowerCase().slice(0, 60);
  const config = window.NOVABUILD_CONFIG || {};
  let client = null, store = null, products = [], cart = new Map(), busy = false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = value => mark(store?.currency) + Number(value || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const say = (id,text,error=false) => { const n=$(id); if(n){n.textContent=text||'';n.dataset.kind=error?'error':'info';n.classList.toggle('sf-success',id==='checkoutMessage'&&!error&&String(text||'').startsWith('ההזמנה נקלטה!'));} };
  function renderProducts() {
    $('productCount').textContent=products.length+' מוצרים';
    const grid=$('productGrid');
    if(!products.length){grid.innerHTML='<div class="sf-empty">החנות עדיין לא כוללת מוצרים זמינים.</div>';return;}
    grid.innerHTML=products.map(p=>{
      const img=/^https:\/\//i.test(String(p.image_url||''))?'<img src="'+esc(p.image_url)+'" alt="'+esc(p.name)+'" loading="lazy">':'<div class="sf-product-placeholder">◇</div>';
      return '<article class="sf-product">'+img+'<div class="sf-product-body">'+(p.is_featured?'<span class="sf-featured">מומלץ</span>':'')+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.description||'')+'</p><div class="sf-product-bottom"><strong>'+money(p.price)+'</strong><button class="sf-button sf-add" type="button" data-add="'+esc(p.id)+'" '+(Number(p.stock)<1?'disabled':'')+'>'+(Number(p.stock)<1?'אזל מהמלאי':'הוסף לסל')+'</button></div></div></article>';
    }).join('');
  }
  function renderCart() {
    const host=$('cartItems'), entries=[...cart.entries()].map(([id,qty])=>({product:products.find(p=>p.id===id),qty})).filter(x=>x.product);
    if(!entries.length) host.innerHTML='<p class="sf-muted">הסל ריק כרגע.</p>';
    else host.innerHTML=entries.map(({product:p,qty})=>'<div class="sf-cart-row"><div><strong>'+esc(p.name)+'</strong><small>'+money(p.price)+' ליחידה</small><div class="sf-qty"><button type="button" data-qty="'+esc(p.id)+'" data-step="-1" aria-label="הפחת כמות">−</button><span>'+qty+'</span><button type="button" data-qty="'+esc(p.id)+'" data-step="1" aria-label="הוסף כמות" '+(qty>=Number(p.stock)?'disabled':'')+'>＋</button></div></div><strong>'+money(Number(p.price)*qty)+'</strong></div>').join('');
    const subtotal=entries.reduce((sum,x)=>sum+Number(x.product.price)*x.qty,0);
    const threshold=Number(store?.free_shipping_threshold||0), fee=Number(store?.shipping_fee||0);
    const shipping=threshold>0&&subtotal>=threshold?0:fee;
    $('cartSubtotal').textContent=money(subtotal);
    $('cartShipping').textContent=money(shipping);
    $('cartTotal').textContent=money(subtotal+shipping);
    $('shippingInfo').textContent=threshold>0
      ? (subtotal>=threshold ? 'המשלוח חינם להזמנה זו.' : 'משלוח חינם ברכישה מעל '+money(threshold)+'.')
      : (fee>0 ? 'עלות המשלוח להזמנה זו: '+money(fee)+'.' : 'משלוח ללא עלות.');
    $('submitOrder').disabled=busy||entries.length===0;
  }
  async function load() {
    if(!slug || !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)){ $('storeName').textContent='קישור החנות אינו תקין'; say('storeMessage','בדוק את קישור החנות.',true); return; }
    if(!window.supabase?.createClient || !config.supabaseUrl || !config.supabaseAnonKey){ $('storeName').textContent='החנות אינה זמינה'; say('storeMessage','שירות החנות לא מוגדר כרגע.',true); return; }
    client=window.supabase.createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    try{
      const result=await client.from('ecommerce_stores').select('id,name,description,currency,slug,status,shipping_fee,free_shipping_threshold,return_policy').eq('slug',slug).eq('status','published').maybeSingle();
      if(result.error) throw result.error;
      if(!result.data){$('storeName').textContent='החנות לא נמצאה';say('storeMessage','החנות אינה מפורסמת או שהקישור שגוי.',true);return;}
      store=result.data; document.title=store.name+' | חנות אונליין';
      $('storeName').textContent=store.name; $('storeDescription').textContent=store.description||'';
      if (store.return_policy) { $('returnPolicy').textContent=store.return_policy; $('returnPolicySection').hidden=false; }
      const items=await client.from('ecommerce_products').select('id,name,description,category,price,currency,image_url,sku,stock,is_featured').eq('store_id',store.id).eq('is_active',true).order('is_featured',{ascending:false}).order('created_at',{ascending:false});
      if(items.error) throw items.error;
      products=items.data||[]; renderProducts(); renderCart();
      say('storeMessage','הזמנות נשלחות לעסק לאישור. אין תשלום מקוון בשלב זה.');
    }catch(error){$('storeName').textContent='לא הצלחנו לטעון את החנות';say('storeMessage',error?.message||'שגיאה בטעינת החנות.',true);}
  }
  $('productGrid').addEventListener('click',event=>{
    const button=event.target.closest('[data-add]'); if(!button||button.disabled)return;
    const p=products.find(x=>x.id===button.dataset.add);if(!p)return;
    const qty=cart.get(p.id)||0;
    if(qty>=Number(p.stock)){say('checkoutMessage','אין מספיק מלאי מהמוצר הזה.',true);return;}
    cart.set(p.id,qty+1);renderCart();say('checkoutMessage','המוצר נוסף לסל.');
  });
  $('cartItems').addEventListener('click',event=>{
    const button=event.target.closest('[data-qty]');if(!button||button.disabled)return;
    const id=button.dataset.qty,p=products.find(x=>x.id===id),qty=cart.get(id)||0;
    const next=qty+Number(button.dataset.step);
    if(next<=0)cart.delete(id);else if(p&&next<=Number(p.stock))cart.set(id,next);
    renderCart();
  });
  $('checkoutForm').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||!client||!store)return;
    const entries=[...cart.entries()].map(([product_id,quantity])=>({product_id,quantity}));
    if(!entries.length){say('checkoutMessage','הוסף לפחות מוצר אחד לסל.',true);return;}
    busy=true;$('submitOrder').disabled=true;$('submitOrder').textContent='שולח הזמנה…';
    try{
      const {data,error}=await client.rpc('create_public_store_order',{
        p_store_slug:store.slug,
        p_customer:{name:$('customerName').value.trim(),phone:$('customerPhone').value.trim(),email:$('customerEmail').value.trim(),address:{text:$('customerAddress').value.trim()}},
        p_items:entries,p_shipping:0,p_customer_note:'',p_coupon_code:$('couponCode').value.trim().toUpperCase()
      });
      if(error)throw error;
      cart.clear();renderCart();$('checkoutForm').reset();
      say('checkoutMessage','ההזמנה נקלטה! מספר הזמנה: '+data.order_number+'. '+(Number(data.discount)>0?'הנחה: '+money(data.discount)+'. ':'')+'סך הכול כולל משלוח: '+money(data.total)+'. ההזמנה ממתינה לאישור העסק; לא בוצע חיוב.');

    }catch(error){say('checkoutMessage',error?.message||'לא הצלחנו לשלוח את ההזמנה. בדוק מלאי ונסה שוב.',true);}
    finally{busy=false;$('submitOrder').disabled=cart.size===0;$('submitOrder').textContent='שליחת הזמנה';}
  });
  load();
})();
