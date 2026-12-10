/* Public storefront: published products only; creates pending orders and never accepts payment credentials. */
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  // A downloaded store file has its slug built in (NB_STORE_SLUG); the hosted page reads it from /shop/<slug> (or the older ?slug=).
  const pathMatch = location.pathname.match(/^\/shop\/([a-z0-9-]+)(?:\/p\/([0-9a-f-]{36}))?\/?$/);
  const slug = String(window.NB_STORE_SLUG || (pathMatch || [])[1] || params.get('slug') || '').toLowerCase().slice(0, 60);
  // Product page: /shop/<store>/p/<id> on the hosted store, ?p=<id> in a downloaded store file or the older link.
  const productId = String((pathMatch || [])[2] || params.get('p') || '').toLowerCase();
  const productHref = id => location.pathname.startsWith('/shop/') ? '/shop/' + encodeURIComponent(slug) + '/p/' + id
    : '?' + (params.get('slug') ? 'slug=' + encodeURIComponent(slug) + '&' : '') + 'p=' + id;
  const storeHref = () => location.pathname.startsWith('/shop/') ? '/shop/' + encodeURIComponent(slug) : '?' + (params.get('slug') ? 'slug=' + encodeURIComponent(slug) : '');
  const config = window.NOVABUILD_CONFIG || {};
  // cart: key "productId|variant" -> { id, variant, qty }
  let client = null, store = null, products = [], cart = new Map(), busy = false, query = '', activeCat = '', sortBy = 'featured';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = value => mark(store?.currency) + Number(value || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const say = (id,text,error=false,success=false) => { const n=$(id); if(n){n.textContent=text||'';n.dataset.kind=error?'error':'info';n.classList.toggle('sf-success',success);} };
  const variantsOf = p => (Array.isArray(p?.variants) ? p.variants : []).map(v => typeof v === 'string' ? v : (v?.name || '')).map(v => String(v).trim()).filter(Boolean).slice(0, 30);
  const qtyInCart = id => [...cart.values()].filter(l => l.id === id).reduce((s, l) => s + l.qty, 0);
  // Display prices only; the server computes the real price at checkout (variant price -> sale price -> price).
  const onSale = p => p.sale_price != null && Number(p.sale_price) < Number(p.price);
  const basePrice = p => onSale(p) ? Number(p.sale_price) : Number(p.price);
  const unitPrice = (p, variant) => {
    const v = (Array.isArray(p?.variants) ? p.variants : []).find(x => x && typeof x === 'object' && x.name === variant && x.price != null && Number.isFinite(Number(x.price)));
    return v ? Number(v.price) : basePrice(p);
  };
  const imagesOf = p => [p.image_url, ...(Array.isArray(p.images) ? p.images : [])].map(u => String(u || '')).filter(u => /^https:\/\//i.test(u)).filter((u, i, a) => a.indexOf(u) === i).slice(0, 12);
  const TYPE_LABEL = { custom: 'בהתאמה אישית', bundle: 'מארז', preorder: 'בהזמנה מראש', digital: 'מוצר דיגיטלי' };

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

  function visibleProducts() {
    const q = query.trim().toLowerCase();
    let list = products.filter(p => (!activeCat || (p.category || '') === activeCat) &&
      (!q || [p.name, p.description, p.category, p.brand, ...Object.values(p.attributes || {})].join(' ').toLowerCase().includes(q)));
    if (sortBy === 'sale') list = list.filter(onSale);
    const by = { 'price-asc': (a, b) => basePrice(a) - basePrice(b), 'price-desc': (a, b) => basePrice(b) - basePrice(a), new: (a, b) => String(b.created_at).localeCompare(String(a.created_at)) }[sortBy];
    return by ? [...list].sort(by) : list;
  }
  function renderCats() {
    const host = $('sfCats'); if (!host) return;
    const cats = [...new Set(products.map(p => (p.category || '').trim()).filter(Boolean))];
    host.hidden = cats.length < 2;
    host.innerHTML = ['', ...cats].map(c => '<button type="button" data-cat="' + esc(c) + '" class="' + (c === activeCat ? 'on' : '') + '">' + esc(c || 'הכול') + '</button>').join('');
  }
  function renderProducts() {
    const grid = $('productGrid');
    if (!products.length) { $('productCount').textContent = ''; grid.innerHTML = '<div class="sf-empty">החנות עדיין לא כוללת מוצרים זמינים.</div>'; return; }
    const list = visibleProducts();
    $('productCount').textContent = list.length + ' מוצרים';
    if (!list.length) { grid.innerHTML = '<div class="sf-empty">לא נמצאו מוצרים מתאימים. נסה חיפוש אחר.</div>'; return; }
    grid.innerHTML = list.map(p => {
      const imgs = imagesOf(p);
      const img = imgs.length ? '<div class="sf-media"><a href="' + esc(productHref(p.id)) + '" aria-label="' + esc(p.name) + '"><img src="' + esc(imgs[0]) + '" alt="' + esc(p.name) + '" loading="lazy" data-main="' + esc(p.id) + '"></a>' +
        (imgs.length > 1 ? '<div class="sf-thumbs">' + imgs.slice(0, 6).map((u, i) => '<button type="button" data-thumb="' + esc(p.id) + '" data-src="' + esc(u) + '" aria-label="תמונה ' + (i + 1) + '"' + (i === 0 ? ' class="on"' : '') + '><img src="' + esc(u) + '" alt="" loading="lazy"></button>').join('') + '</div>' : '') + '</div>'
        : '<div class="sf-product-placeholder" aria-hidden="true"></div>';
      const out = Number(p.stock) < 1, opts = variantsOf(p);
      const vlist = Array.isArray(p.variants) ? p.variants : [];
      const optLabel = v => { const o = vlist.find(x => x && typeof x === 'object' && x.name === v); return esc(v) + (o && o.price != null ? ' · ' + money(o.price) : ''); };
      const select = opts.length ? '<label class="sf-variant">אפשרות<select data-variant-for="' + esc(p.id) + '"><option value="">בחר…</option>' + opts.map(v => '<option value="' + esc(v) + '">' + optLabel(v) + '</option>').join('') + '</select></label>' : '';
      const attrs = Object.entries(p.attributes || {}).filter(([k, v]) => k && v).slice(0, 12);
      const specs = attrs.length ? '<details class="sf-specs"><summary>פרטים ומפרט</summary><dl>' + attrs.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></details>' : '';
      const badges = (p.is_featured ? '<span class="sf-featured">מומלץ</span>' : '') + (onSale(p) ? '<span class="sf-badge-sale">מבצע</span>' : '') + (TYPE_LABEL[p.product_type] ? '<span class="sf-badge">' + TYPE_LABEL[p.product_type] + '</span>' : '');
      const price = onSale(p) ? '<span class="sf-price"><s>' + money(p.price) + '</s><strong>' + money(p.sale_price) + '</strong></span>' : '<span class="sf-price"><strong>' + money(p.price) + '</strong></span>';
      return '<article class="sf-product">' + img + '<div class="sf-product-body">' + (badges ? '<div class="sf-badges">' + badges + '</div>' : '') +
        (p.brand ? '<p class="sf-brand-name">' + esc(p.brand) + '</p>' : '') + '<h3><a href="' + esc(productHref(p.id)) + '">' + esc(p.name) + '</a></h3><p>' + esc(p.description || '') + '</p>' + specs + select +
        '<div class="sf-product-bottom">' + price + '<button class="sf-button sf-add" type="button" data-add="' + esc(p.id) + '" ' + (out ? 'disabled' : '') + '>' + (out ? 'אזל מהמלאי' : 'הוסף לסל') + '</button></div></div></article>';
    }).join('');
  }


  const absUrl = href => href.startsWith('?') ? location.origin + location.pathname + href : location.origin + href;
  const waNumber = () => String(store?.whatsapp || '').replace(/\D/g, '');
  function updateWhatsapp(p) {
    const a = $('sfWhatsapp'); if (!a) return;
    const n = waNumber(); a.hidden = !n; if (!n) return;
    const link = absUrl(p ? productHref(p.id) : storeHref());
    const text = p ? 'היי, אני מתעניין ב' + p.name + ' (' + link + ')' : 'היי, אני מתעניין במוצרים של ' + (store?.name || 'החנות');
    a.href = 'https://wa.me/' + n + '?text=' + encodeURIComponent(text);
  }
  async function share(p) {
    const url = absUrl(productHref(p.id)), title = p.name + ' | ' + (store?.name || '');
    try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (_) { return; }
    try { await navigator.clipboard.writeText(url); say('checkoutMessage', 'הקישור למוצר הועתק.'); } catch (_) { window.prompt('העתק את הקישור:', url); }
  }
  function renderDetail() {
    const host = $('sfProduct'); if (!host) return;
    const p = productId && products.find(x => x.id === productId);
    if (!productId) { host.hidden = true; updateWhatsapp(null); return; }
    host.hidden = false;
    if (!p) { host.innerHTML = '<div class="sf-empty">המוצר לא נמצא או שאינו זמין כרגע. <a href="' + esc(storeHref()) + '">לכל המוצרים</a></div>'; updateWhatsapp(null); return; }
    document.title = p.name + ' | ' + (store?.name || 'חנות אונליין');
    const imgs = imagesOf(p), out = Number(p.stock) < 1, opts = variantsOf(p);
    const vlist = Array.isArray(p.variants) ? p.variants : [];
    const optLabel = v => { const o = vlist.find(x => x && typeof x === 'object' && x.name === v); return esc(v) + (o && o.price != null ? ' · ' + money(o.price) : ''); };
    const attrs = Object.entries(p.attributes || {}).filter(([k, v]) => k && v);
    host.innerHTML = '<a class="sf-back" href="' + esc(storeHref()) + '">→ לכל המוצרים</a>' +
      '<article class="sf-product sf-detail">' +
      '<div class="sf-detail-media">' + (imgs.length ? '<img src="' + esc(imgs[0]) + '" alt="' + esc(p.name) + '" data-main="' + esc(p.id) + '">' +
        (imgs.length > 1 ? '<div class="sf-thumbs">' + imgs.map((u, i) => '<button type="button" data-thumb="' + esc(p.id) + '" data-src="' + esc(u) + '" aria-label="תמונה ' + (i + 1) + '"' + (i === 0 ? ' class="on"' : '') + '><img src="' + esc(u) + '" alt=""></button>').join('') + '</div>' : '')
        : '<div class="sf-product-placeholder" aria-hidden="true"></div>') + '</div>' +
      '<div class="sf-product-body">' +
      '<div class="sf-badges">' + (onSale(p) ? '<span class="sf-badge-sale">מבצע</span>' : '') + (TYPE_LABEL[p.product_type] ? '<span class="sf-badge">' + TYPE_LABEL[p.product_type] + '</span>' : '') + (out ? '<span class="sf-badge">אזל מהמלאי</span>' : '') + '</div>' +
      (p.brand ? '<p class="sf-brand-name">' + esc(p.brand) + '</p>' : '') + '<h1 class="sf-detail-title">' + esc(p.name) + '</h1>' +
      (onSale(p) ? '<p class="sf-price sf-detail-price"><s>' + money(p.price) + '</s><strong>' + money(p.sale_price) + '</strong></p>' : '<p class="sf-price sf-detail-price"><strong>' + money(p.price) + '</strong></p>') +
      '<p class="sf-detail-desc">' + esc(p.description || '') + '</p>' +
      (opts.length ? '<label class="sf-variant">אפשרות<select data-variant-for="' + esc(p.id) + '"><option value="">בחר…</option>' + opts.map(v => '<option value="' + esc(v) + '">' + optLabel(v) + '</option>').join('') + '</select></label>' : '') +
      '<div class="sf-detail-actions"><button class="sf-button sf-add" type="button" data-add="' + esc(p.id) + '" ' + (out ? 'disabled' : '') + '>' + (out ? 'אזל מהמלאי' : 'הוסף לסל') + '</button>' +
      '<button class="sf-button sf-ghost" type="button" data-share="' + esc(p.id) + '">שיתוף</button></div>' +
      (attrs.length ? '<details class="sf-specs" open><summary>פרטים ומפרט</summary><dl>' + attrs.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></details>' : '') +
      '</div></article>';
    updateWhatsapp(p);
  }
  function renderCart() {
    const host = $('cartItems');
    const lines = [...cart.entries()].map(([key, l]) => ({ key, ...l, product: products.find(p => p.id === l.id) })).filter(l => l.product);
    if (!lines.length) host.innerHTML = '<p class="sf-muted">הסל ריק כרגע.</p>';
    else host.innerHTML = lines.map(l => {
      const p = l.product, full = qtyInCart(p.id) >= Number(p.stock);
      return '<div class="sf-cart-row"><div><strong>' + esc(p.name) + '</strong>' + (l.variant ? '<small>' + esc(l.variant) + '</small>' : '') + '<small>' + money(unitPrice(p, l.variant)) + ' ליחידה</small>' +
        '<div class="sf-qty"><button type="button" data-qty="' + esc(l.key) + '" data-step="-1" aria-label="הפחת כמות">−</button><span>' + l.qty + '</span><button type="button" data-qty="' + esc(l.key) + '" data-step="1" aria-label="הוסף כמות" ' + (full || l.qty >= 99 ? 'disabled' : '') + '>＋</button>' +
        '<button type="button" class="sf-remove" data-remove="' + esc(l.key) + '">הסר</button></div></div><strong>' + money(unitPrice(p, l.variant) * l.qty) + '</strong></div>';
    }).join('');
    const subtotal = lines.reduce((sum, l) => sum + unitPrice(l.product, l.variant) * l.qty, 0);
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
    const items = await client.from('ecommerce_products').select('id,name,description,category,price,sale_price,currency,image_url,images,brand,product_type,attributes,sku,stock,variants,is_featured,created_at').eq('store_id', store.id).eq('is_active', true).order('is_featured', {ascending:false}).order('created_at', {ascending:false});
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
    renderCats(); renderProducts(); renderDetail(); renderCart();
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
      const result = await client.from('ecommerce_stores').select('id,name,description,currency,slug,status,shipping_fee,free_shipping_threshold,return_policy,category,whatsapp,theme').eq('slug', slug).eq('status', 'published').maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) { $('storeName').textContent = 'החנות לא נמצאה'; $('productGrid').innerHTML = ''; say('storeMessage','החנות אינה מפורסמת או שהקישור שגוי.',true); return; }
      store = result.data; document.title = store.name + ' | חנות אונליין';
      document.body.dataset.category = store.category || 'custom';
      // Owner's design choices (validated when saved; re-checked here because this page shows them).
      const th = store.theme && typeof store.theme === 'object' ? store.theme : {};
      if (['luxury','minimal','bold','playful','classic'].includes(th.style)) document.body.dataset.style = th.style;
      if (['serif','sans','rounded'].includes(th.font)) document.body.dataset.font = th.font;
      if (['grid','large'].includes(th.layout)) document.body.dataset.layout = th.layout;
      if (/^#[0-9a-f]{6}$/i.test(th.accent || '')) document.body.style.setProperty('--sf-gold', th.accent);
      $('storeName').textContent = th.hero_title || store.name; $('storeDescription').textContent = th.hero_subtitle || store.description || '';
      if (store.return_policy) { $('returnPolicy').textContent = store.return_policy; $('returnPolicySection').hidden = false; }
      await loadProducts();
      say('storeMessage','הזמנות נשלחות לעסק לאישור. אין תשלום מקוון בשלב זה.');
      recordVisit();
    } catch (error) {
      $('storeName').textContent = 'לא הצלחנו לטעון את החנות'; $('productGrid').innerHTML = '';
      say('storeMessage', /fetch|network/i.test(String(error?.message)) ? 'אין חיבור לאינטרנט כרגע. נסה לרענן את הדף.' : 'שגיאה בטעינת החנות. נסה לרענן את הדף.', true);
    }
  }

  // Add to cart from a product card or the product page (the option menu is inside the same .sf-product).
  function addFrom(button) {
    if (!button || button.disabled) return;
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
  }
  $('productGrid').addEventListener('click', event => addFrom(event.target.closest('[data-add]')));

  $('sfProduct')?.addEventListener('click', e => {
    const sh = e.target.closest('[data-share]'); if (sh) { const p = products.find(x => x.id === sh.dataset.share); if (p) share(p); return; }
    const t = e.target.closest('[data-thumb]'); if (t) { const card = t.closest('.sf-product'); const m = card?.querySelector('[data-main]'); if (m) m.src = t.dataset.src; card?.querySelectorAll('[data-thumb]').forEach(x => x.classList.toggle('on', x === t)); return; }
    const add = e.target.closest('[data-add]'); if (add) addFrom(add);
  });
  $('sfSearch')?.addEventListener('input', e => { query = e.target.value; renderProducts(); });
  $('sfSort')?.addEventListener('change', e => { sortBy = e.target.value; renderProducts(); });
  $('sfCats')?.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; activeCat = b.dataset.cat; renderCats(); renderProducts(); });
  $('productGrid').addEventListener('click', e => {
    const t = e.target.closest('[data-thumb]'); if (!t) return;
    const card = t.closest('.sf-product'); const main = card?.querySelector('[data-main]'); if (main) main.src = t.dataset.src;
    card?.querySelectorAll('[data-thumb]').forEach(x => x.classList.toggle('on', x === t));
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
