/* Public storefront: published products only; creates pending orders and never accepts payment credentials. */
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  // A downloaded store file has its slug built in (NB_STORE_SLUG); the hosted page reads it from /shop/<slug> (or the older ?slug=).
  const slug = String(window.NB_STORE_SLUG || (location.pathname.match(/^\/shop\/([a-z0-9-]+)\/?$/) || [])[1] || params.get('slug') || '').toLowerCase().slice(0, 60);
  const config = window.NOVABUILD_CONFIG || {};
  // cart: key "productId|variant" -> { id, variant, qty }
  let client = null, store = null, products = [], cart = new Map(), busy = false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = value => mark(store?.currency) + Number(value || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const say = (id,text,error=false,success=false) => { const n=$(id); if(n){n.textContent=text||'';n.dataset.kind=error?'error':'info';n.classList.toggle('sf-success',success);} };
  const variantsOf = p => (Array.isArray(p?.variants) ? p.variants : []).map(v => typeof v === 'string' ? v : (v?.name || '')).map(v => String(v).trim()).filter(Boolean).slice(0, 30);
  const qtyInCart = id => [...cart.values()].filter(l => l.id === id).reduce((s, l) => s + l.qty, 0);

  // Server errors arrive in English; show the customer a clear Hebrew message.
  function hebrewError(error) {
    const m = String(error?.message || error || '');
    const name = (m.match(/product: (.+)$/) || [])[1];
    const rules = [
      [/Insufficient stock/i, name ? 'אין מספיק מלאי מהמוצר „' + name + '”. עדכן את הכמות ונסה שוב.' : 'אין מספיק מלאי מאחד המוצרים.'],
      [/valid option|Invalid option/i, name ? 'בחר אפשרות (מידה/צבע) עבור „' + name + '”.' : 'בחר אפשרות לכל מוצר בסל.'],
      [/Product unavailable|Invalid product/i, 'אחד המוצרים בסל כבר לא זמין. רענן את הדף ונסה שוב.'],
      [/not published|Store not found/i, 'החנות אינה זמינה כרגע להזמנות.'],
      [/phone number or email/i, 'צריך להזין טלפון או דוא״ל כדי שהעסק יוכל לחזור אליך.'],
      [/Invalid phone/i, 'מספר הטלפון אינו תקין.'],
      [/Invalid email/i, 'כתובת הדוא״ל אינה תקינה.'],
      [/Customer name/i, 'צריך להזין שם מלא.'],
      [/quantity/i, 'כמות לא תקינה באחד המוצרים.'],
      [/Duplicate product lines/i, 'אותו מוצר מופיע פעמיים בסל. רענן את הדף ונסה שוב.'],
      [/Cart must contain|Too many cart items/i, 'אפשר להזמין בין מוצר אחד ל-30 מוצרים בהזמנה.'],
      [/Invalid or expired coupon/i, 'קוד הקופון אינו תקף או שפג תוקפו.'],
      [/usage limit/i, 'הקופון כבר נוצל עד הסוף.'],
      [/coupon minimum/i, 'סכום ההזמנה נמוך מהמינימום של הקופון.'],
      [/Failed to fetch|NetworkError|network/i, 'אין חיבור לאינטרנט כרגע. בדוק את החיבור ונסה שוב.']
    ];
    for (const [re, text] of rules) if (re.test(m)) return text;
    return 'לא הצלחנו לשלוח את ההזמנה. נסה שוב בעוד רגע.';
  }

  function renderProducts() {
    $('productCount').textContent = products.length + ' מוצרים';
    const grid = $('productGrid');
    if (!products.length) { grid.innerHTML = '<div class="sf-empty">החנות עדיין לא כוללת מוצרים זמינים.</div>'; return; }
    grid.innerHTML = products.map(p => {
      const img = /^https:\/\//i.test(String(p.image_url || '')) ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div class="sf-product-placeholder">◇</div>';
      const out = Number(p.stock) < 1, opts = variantsOf(p);
      const select = opts.length ? '<label class="sf-variant">אפשרות<select data-variant-for="' + esc(p.id) + '"><option value="">בחר…</option>' + opts.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('') + '</select></label>' : '';
      return '<article class="sf-product">' + img + '<div class="sf-product-body">' + (p.is_featured ? '<span class="sf-featured">מומלץ</span>' : '') + '<h3>' + esc(p.name) + '</h3><p>' + esc(p.description || '') + '</p>' + select +
        '<div class="sf-product-bottom"><strong>' + money(p.price) + '</strong><button class="sf-button sf-add" type="button" data-add="' + esc(p.id) + '" ' + (out ? 'disabled' : '') + '>' + (out ? 'אזל מהמלאי' : 'הוסף לסל') + '</button></div></div></article>';
    }).join('');
  }

  function renderCart() {
    const host = $('cartItems');
    const lines = [...cart.entries()].map(([key, l]) => ({ key, ...l, product: products.find(p => p.id === l.id) })).filter(l => l.product);
    if (!lines.length) host.innerHTML = '<p class="sf-muted">הסל ריק כרגע.</p>';
    else host.innerHTML = lines.map(l => {
      const p = l.product, full = qtyInCart(p.id) >= Number(p.stock);
      return '<div class="sf-cart-row"><div><strong>' + esc(p.name) + '</strong>' + (l.variant ? '<small>' + esc(l.variant) + '</small>' : '') + '<small>' + money(p.price) + ' ליחידה</small>' +
        '<div class="sf-qty"><button type="button" data-qty="' + esc(l.key) + '" data-step="-1" aria-label="הפחת כמות">−</button><span>' + l.qty + '</span><button type="button" data-qty="' + esc(l.key) + '" data-step="1" aria-label="הוסף כמות" ' + (full || l.qty >= 99 ? 'disabled' : '') + '>＋</button>' +
        '<button type="button" class="sf-remove" data-remove="' + esc(l.key) + '">הסר</button></div></div><strong>' + money(Number(p.price) * l.qty) + '</strong></div>';
    }).join('');
    const subtotal = lines.reduce((sum, l) => sum + Number(l.product.price) * l.qty, 0);
    const threshold = Number(store?.free_shipping_threshold || 0), fee = Number(store?.shipping_fee || 0);
    const shipping = lines.length ? (threshold > 0 && subtotal >= threshold ? 0 : fee) : 0;
    $('cartSubtotal').textContent = money(subtotal);
    $('cartShipping').textContent = money(shipping);
    $('cartTotal').textContent = money(subtotal + shipping);
    $('shippingInfo').textContent = threshold > 0
      ? (subtotal >= threshold ? 'המשלוח חינם להזמנה זו.' : 'משלוח חינם ברכישה מעל ' + money(threshold) + '.')
      : (fee > 0 ? 'עלות המשלוח להזמנה זו: ' + money(fee) + '.' : 'משלוח ללא עלות.');
    $('submitOrder').disabled = busy || lines.length === 0;
  }

  async function loadProducts() {
    const items = await client.from('ecommerce_products').select('id,name,description,category,price,currency,image_url,sku,stock,variants,is_featured').eq('store_id', store.id).eq('is_active', true).order('is_featured', {ascending:false}).order('created_at', {ascending:false});
    if (items.error) throw items.error;
    products = items.data || [];
    // Drop cart lines whose product was removed, and trim quantities to the stock that is left.
    for (const [key, l] of [...cart.entries()]) {
      const p = products.find(x => x.id === l.id);
      if (!p || Number(p.stock) < 1) cart.delete(key);
    }
    for (const p of products) {
      let over = qtyInCart(p.id) - Number(p.stock);
      for (const [key, l] of [...cart.entries()]) { if (over <= 0) break; if (l.id !== p.id) continue; const cut = Math.min(over, l.qty); l.qty -= cut; over -= cut; if (l.qty < 1) cart.delete(key); }
    }
    renderProducts(); renderCart();
  }

  // Visit tracking for the store owner's stats: entry, time in store, exit, and whether the visit ended in an order.
  // Sends only an anonymous daily hash made from a random id kept in this browser, the referring site's domain and the device type.
  // Skipped for bots and for people signed in to NovaBuild on this browser (the owner checking the store). Never blocks or breaks the store.
  const visit = { id: null, hash: '', shownMs: 0, since: 0, timer: null, ended: false };
  const visibleSeconds = () => Math.round((visit.shownMs + (visit.since ? Date.now() - visit.since : 0)) / 1000);
  function sendVisit(event, keepalive) {
    if (!visit.id || !visit.hash) return;
    const body = JSON.stringify({ p_id: visit.id, p_visitor: visit.hash, p_event: event, p_seconds: visibleSeconds() });
    try {
      fetch(config.supabaseUrl + '/rest/v1/rpc/update_store_visit', { method: 'POST', keepalive: Boolean(keepalive),
        headers: { apikey: config.supabaseAnonKey, Authorization: 'Bearer ' + config.supabaseAnonKey, 'Content-Type': 'application/json' }, body }).catch(() => {});
    } catch (_) {}
  }
  async function recordVisit() {
    try {
      const ua = navigator.userAgent || '';
      if (navigator.webdriver || /bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return;
      try { if (Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k))) return; } catch (_) {}
      const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2,'0')).join('');
      let id = '';
      try { id = localStorage.getItem('nb_sf_vid') || ''; if (!/^[0-9a-f]{32}$/.test(id)) { id = rnd(); localStorage.setItem('nb_sf_vid', id); } } catch (_) { id = rnd(); }
      const day = new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id + '|' + day + '|' + slug));
      visit.hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
      let referrer = '';
      try { const r = new URL(document.referrer); if (r.hostname !== location.hostname) referrer = r.hostname.replace(/^www\./, '').slice(0, 120); } catch (_) {}
      const utm = params.get('utm_source'); if (!referrer && utm && /^[a-z0-9.-]{2,60}$/i.test(utm)) referrer = utm.toLowerCase();
      const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
      const { data } = await client.rpc('start_store_visit', { p_slug: slug, p_visitor: visit.hash, p_referrer: referrer, p_device: device });
      if (!data) return;
      visit.id = Number(data); visit.since = document.visibilityState === 'visible' ? Date.now() : 0;
      visit.timer = setInterval(() => { if (document.visibilityState === 'visible') sendVisit('ping'); }, 30000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { if (visit.since) { visit.shownMs += Date.now() - visit.since; visit.since = 0; } sendVisit('ping', true); }
        else if (!visit.ended) visit.since = Date.now();
      });
      window.addEventListener('pagehide', () => { if (visit.ended) return; visit.ended = true; clearInterval(visit.timer); sendVisit('exit', true); });
    } catch (_) { /* tracking must never affect the store */ }
  }

  async function load() {
    if (!slug || !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) { $('storeName').textContent = 'קישור החנות אינו תקין'; say('storeMessage','בדוק את קישור החנות.',true); return; }
    if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabaseAnonKey) { $('storeName').textContent = 'החנות אינה זמינה'; say('storeMessage','שירות החנות לא מוגדר כרגע.',true); return; }
    client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    $('productGrid').innerHTML = '<div class="sf-empty">טוען מוצרים…</div>';
    try {
      const result = await client.from('ecommerce_stores').select('id,name,description,currency,slug,status,shipping_fee,free_shipping_threshold,return_policy').eq('slug', slug).eq('status', 'published').maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) { $('storeName').textContent = 'החנות לא נמצאה'; $('productGrid').innerHTML = ''; say('storeMessage','החנות אינה מפורסמת או שהקישור שגוי.',true); return; }
      store = result.data; document.title = store.name + ' | חנות אונליין';
      $('storeName').textContent = store.name; $('storeDescription').textContent = store.description || '';
      if (store.return_policy) { $('returnPolicy').textContent = store.return_policy; $('returnPolicySection').hidden = false; }
      await loadProducts();
      say('storeMessage','הזמנות נשלחות לעסק לאישור. אין תשלום מקוון בשלב זה.');
      recordVisit();
    } catch (error) {
      $('storeName').textContent = 'לא הצלחנו לטעון את החנות'; $('productGrid').innerHTML = '';
      say('storeMessage', /fetch|network/i.test(String(error?.message)) ? 'אין חיבור לאינטרנט כרגע. נסה לרענן את הדף.' : 'שגיאה בטעינת החנות. נסה לרענן את הדף.', true);
    }
  }

  $('productGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-add]'); if (!button || button.disabled) return;
    const p = products.find(x => x.id === button.dataset.add); if (!p) return;
    let variant = '';
    if (variantsOf(p).length) {
      const select = button.closest('.sf-product')?.querySelector('[data-variant-for]');
      variant = select?.value || '';
      if (!variant) { say('checkoutMessage','בחר אפשרות עבור „' + p.name + '” לפני ההוספה לסל.',true); select?.focus(); return; }
    }
    if (qtyInCart(p.id) >= Number(p.stock)) { say('checkoutMessage','אין מספיק מלאי מהמוצר הזה.',true); return; }
    const key = p.id + '|' + variant, line = cart.get(key);
    if (line) { if (line.qty >= 99) return; line.qty += 1; } else cart.set(key, { id: p.id, variant, qty: 1 });
    renderCart(); say('checkoutMessage','המוצר נוסף לסל.');
  });

  $('cartItems').addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]');
    if (remove) { cart.delete(remove.dataset.remove); renderCart(); return; }
    const button = event.target.closest('[data-qty]'); if (!button || button.disabled) return;
    const line = cart.get(button.dataset.qty); if (!line) return;
    const p = products.find(x => x.id === line.id), step = Number(button.dataset.step);
    if (step > 0 && p && qtyInCart(p.id) >= Number(p.stock)) return;
    line.qty += step;
    if (line.qty <= 0) cart.delete(button.dataset.qty);
    renderCart();
  });

  $('checkoutForm').addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !client || !store) return;
    const entries = [...cart.values()].map(l => ({ product_id: l.id, quantity: l.qty, variant: l.variant }));
    if (!entries.length) { say('checkoutMessage','הוסף לפחות מוצר אחד לסל.',true); return; }
    const name = $('customerName').value.trim(), phone = $('customerPhone').value.trim(), email = $('customerEmail').value.trim();
    if (!name) { say('checkoutMessage','צריך להזין שם מלא.',true); $('customerName').focus(); return; }
    if (!/^[0-9+()\- ]{7,40}$/.test(phone)) { say('checkoutMessage','צריך להזין מספר טלפון תקין.',true); $('customerPhone').focus(); return; }
    busy = true; $('submitOrder').disabled = true; $('submitOrder').textContent = 'שולח הזמנה…'; say('checkoutMessage','');
    try {
      const { data, error } = await client.rpc('create_public_store_order', {
        p_store_slug: store.slug,
        p_customer: { name, phone, email, address: { text: $('customerAddress').value.trim() } },
        p_items: entries, p_shipping: 0, p_customer_note: '', p_coupon_code: $('couponCode').value.trim().toUpperCase()
      });
      if (error) throw error;
      sendVisit('order');
      cart.clear(); $('checkoutForm').reset();
      say('checkoutMessage', 'ההזמנה נקלטה! מספר הזמנה: ' + data.order_number + '. ' + (Number(data.discount) > 0 ? 'הנחה: ' + money(data.discount) + '. ' : '') + 'סך הכול כולל משלוח: ' + money(data.total) + '. ההזמנה ממתינה לאישור העסק; לא בוצע חיוב.', false, true);
      loadProducts().catch(() => renderCart());
    } catch (error) {
      say('checkoutMessage', hebrewError(error), true);
      if (/stock|unavailable|Invalid product/i.test(String(error?.message))) loadProducts().catch(() => {});
    } finally { busy = false; $('submitOrder').textContent = 'שליחת הזמנה'; renderCart(); }
  });

  load();
})();
