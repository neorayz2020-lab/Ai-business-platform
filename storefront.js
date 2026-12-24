/* Public storefront: published products only; creates pending orders and never accepts payment credentials. */
(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  // Only the dashboard's dedicated same-origin page may use the owner's session.
  const ownerPreview = /^\/storefront(?:\.html)?\/?$/.test(location.pathname) && params.get('preview') === 'owner';
  const localHref = extra => {
    const q = new URLSearchParams();
    if (ownerPreview) q.set('preview', 'owner');
    if (params.get('slug')) q.set('slug', slug);
    if (extra) q.set(extra[0], extra[1]);
    return q.size ? '?' + q.toString() : '';
  };
  // A downloaded store file has its slug built in (NB_STORE_SLUG); the hosted page reads it from /shop/<slug> (or the older ?slug=).
  const pathMatch = location.pathname.match(/^\/shop\/([a-z0-9-]+)(?:\/p\/([0-9a-f-]{36})|\/page\/([a-z]+))?\/?$/);
  const slug = String(window.NB_STORE_SLUG || (pathMatch || [])[1] || params.get('slug') || '').toLowerCase().slice(0, 60);
  // Product page: /shop/<store>/p/<id> on the hosted store, ?p=<id> in a downloaded store file or the older link.
  const productId = String((pathMatch || [])[2] || params.get('p') || '').toLowerCase();
  const PAGES = { about: 'אודות', shipping: 'משלוחים', returns: 'החלפות והחזרות', warranty: 'אחריות', care: 'טיפול בתכשיט', faq: 'שאלות ותשובות', privacy: 'מדיניות פרטיות', terms: 'תנאי שימוש', accessibility: 'מידע נגישות', contact: 'צור קשר' };
  const pageKey = (() => { const k = String((pathMatch || [])[3] || params.get('page') || ''); return PAGES[k] ? k : ''; })();
  const pageHref = k => location.pathname.startsWith('/shop/') ? '/shop/' + encodeURIComponent(slug) + '/page/' + k : localHref(['page', k]);
  const productHref = id => location.pathname.startsWith('/shop/') ? '/shop/' + encodeURIComponent(slug) + '/p/' + id
    : localHref(['p', id]);
  const storeHref = () => location.pathname.startsWith('/shop/') ? '/shop/' + encodeURIComponent(slug) : localHref() || '?';
  const config = window.NOVABUILD_CONFIG || {};
  // cart: key "productId|variant" -> { id, variant, qty }
  let client = null, store = null, previewOwnerId = '', products = [], cart = new Map(), busy = false, query = '', activeCat = '', activeTag = '', sortBy = 'featured', bestIds = [];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = value => mark(store?.currency) + Number(value || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const say = (id,text,error=false,success=false) => { const n=$(id); if(n){n.textContent=text||'';n.dataset.kind=error?'error':'info';n.classList.toggle('sf-success',success);} };
  const variantsOf = p => (Array.isArray(p?.variants) ? p.variants : []).map(v => typeof v === 'string' ? v : (v?.name || '')).map(v => String(v).trim()).filter(Boolean).slice(0, 30);
  // Keep a shopper's selections across page navigation without storing contact information.
  function cartStorageKey() {
    if (!store?.slug || (ownerPreview && !previewOwnerId)) return '';
    return 'nb-store-cart:' + (ownerPreview ? 'preview:' + previewOwnerId + ':' : 'public:') + store.slug;
  }
  function restoreCart() {
    const key = cartStorageKey();
    if (!key) return;
    try {
      const rows = JSON.parse(sessionStorage.getItem(key) || '[]');
      if (!Array.isArray(rows)) return;
      for (const row of rows.slice(0, 30)) {
        if (!row || typeof row.id !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(row.id) ||
            typeof row.variant !== 'string' || row.variant.length > 180 || !Number.isInteger(row.qty) || row.qty < 1 || row.qty > 99) continue;
        cart.set(row.id + '|' + row.variant, { id: row.id, variant: row.variant, qty: row.qty });
      }
    } catch (_) { /* cart remains usable when browser storage is disabled */ }
  }
  function rememberCart() {
    const key = cartStorageKey();
    if (!key) return;
    try { sessionStorage.setItem(key, JSON.stringify([...cart.values()].slice(0, 30))); } catch (_) {}
  }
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
      [/price is not set/i, 'אחד המוצרים בסל עדיין ללא מחיר ולכן אי אפשר להזמין אותו. פנה לבעל החנות.'],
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
    let list = products.filter(p => (!activeCat || (p.category || '') === activeCat) && (!activeTag || (Array.isArray(p.tags) && p.tags.includes(activeTag))) &&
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
    const n = ownerPreview ? '' : waNumber(); a.hidden = !n; if (!n) return;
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
      (ownerPreview ? '' : '<button class="sf-button sf-ghost" type="button" data-share="' + esc(p.id) + '">שיתוף</button>') + '</div>' +
      (attrs.length ? '<details class="sf-specs" open><summary>פרטים ומפרט</summary><dl>' + attrs.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></details>' : '') +
      '</div></article>';
    updateWhatsapp(p);
  }

  // ---- Store home: header, announcement, hero, sections, footer, information pages ----
  const ICO = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const tagsInStore = () => { const n = new Map(); products.forEach(p => (Array.isArray(p.tags) ? p.tags : []).forEach(t => n.set(t, (n.get(t) || 0) + 1))); return [...n.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  const content = () => (store?.content && typeof store.content === 'object' ? store.content : {});
  const pagesAvailable = () => { const c = content().pages || {}; const out = Object.keys(PAGES).filter(k => c[k]); if (store?.return_policy) out.splice(Math.min(2, out.length), 0, 'returns'); return [...new Set(out)]; };
  function cardMini(p) {
    const img = imagesOf(p)[0];
    return '<article class="sf-mini"><a href="' + esc(productHref(p.id)) + '">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div class="sf-product-placeholder" aria-hidden="true"></div>') + '</a>' +
      '<div class="sf-mini-body"><a href="' + esc(productHref(p.id)) + '"><strong>' + esc(p.name) + '</strong></a>' +
      (onSale(p) ? '<span class="sf-price"><s>' + money(p.price) + '</s><strong>' + money(p.sale_price) + '</strong></span>' : '<span class="sf-price"><strong>' + money(p.price) + '</strong></span>') +
      '<button class="sf-button" type="button" data-quick="' + esc(p.id) + '" ' + (Number(p.stock) < 1 ? 'disabled' : '') + '>' + (Number(p.stock) < 1 ? 'אזל מהמלאי' : (variantsOf(p).length ? 'לבחירת אפשרות' : 'הוספה לסל')) + '</button></div></article>';
  }
  function renderShell() {
    const th = store?.theme || {}, c = content();
    $('sfLogoText').textContent = th.logo_text || store.name; $('sfLogoSub').textContent = th.logo_sub || '';
    $('sfLogo').href = storeHref() || '#';
    if (/^https:\/\//i.test(th.logo_url || '')) { $('sfLogo').innerHTML = '<img src="' + esc(th.logo_url) + '" alt="' + esc(th.logo_text || store.name) + '">'; }
    const ann = $('sfAnnounce');
    const thr = Number(store.free_shipping_threshold || 0);
    const annText = th.announcement || (thr > 0 ? 'משלוח חינם בקנייה מעל ' + money(thr) : '');
    ann.hidden = !annText; ann.textContent = annText;
    if (/^https:\/\//i.test(th.hero_image || '')) { $('sfHeroImg').src = th.hero_image; $('sfHeroImg').alt = th.hero_title || store.name; $('sfHeroImg').hidden = false; $('sfHero').classList.add('has-img'); }
    $('sfHeroCta').textContent = th.hero_cta || 'לכל המוצרים';
    $('sfHeroCta').hidden = !products.length;
    const tags = tagsInStore().slice(0, 4), pages = pagesAvailable();
    const nav = [['home', 'ראשי'], ['all', 'כל המוצרים'], ...tags.map(t => ['tag:' + t, t]), ['new', 'חדשים'], ...(bestIds.length ? [['best', 'הנמכרים ביותר']] : []),
      ...(pages.includes('about') ? [['page:about', 'אודות']] : []), ...(pages.includes('contact') || waNumber() ? [['page:contact', 'יצירת קשר']] : [])];
    $('sfNav').innerHTML = nav.map(([k, label]) => '<a href="' + esc(k.startsWith('page:') ? pageHref(k.slice(5)) : k === 'home' ? (storeHref() || '#') : '#sfCatalog') + '" data-nav="' + esc(k) + '">' + esc(label) + '</a>').join('');
    $('sfFooterLinks').innerHTML = (pages.length ? '<nav aria-label="מידע">' + pages.map(k => '<a href="' + esc(pageHref(k)) + '">' + esc(PAGES[k]) + '</a>').join('') + '</nav>' : '') +
      (ownerPreview ? '' : '<div class="sf-social">' + (waNumber() ? '<a href="https://wa.me/' + waNumber() + '" target="_blank" rel="noopener">וואטסאפ</a>' : '') + (c.instagram ? '<a href="' + esc(c.instagram) + '" target="_blank" rel="noopener">אינסטגרם</a>' : '') + '</div>');
    // After the catalog: brand story, why us, newsletter (each only if the owner wrote it).
    const why = Array.isArray(c.why_us) ? c.why_us : [];
    $('sfAfter').innerHTML =
      (c.story_text ? '<section class="sf-story"><h2>' + esc(c.story_title || 'הסיפור שלנו') + '</h2><p>' + esc(c.story_text) + '</p></section>' : '') +
      (why.length ? '<section class="sf-why"><h2>למה לבחור בנו</h2><ul>' + why.map(w => '<li>' + ICO('M5 12l5 5L20 7') + '<span>' + esc(w) + '</span></li>').join('') + '</ul></section>' : '') +
      (!ownerPreview && c.news_title ? '<section class="sf-news"><h2>' + esc(c.news_title) + '</h2>' + (c.news_text ? '<p>' + esc(c.news_text) + '</p>' : '') +
        '<form id="sfNewsForm" class="sf-news-form"><input id="sfNewsEmail" type="email" required maxlength="254" placeholder="כתובת דוא״ל" autocomplete="email" aria-label="כתובת דוא״ל">' +
        '<label class="sf-consent"><input id="sfNewsConsent" type="checkbox" required> אני מסכים/ה לקבל עדכונים והטבות בדוא״ל. אפשר להסיר בכל עת.</label>' +
        '<button class="sf-button" type="submit">הרשמה</button><p id="sfNewsMsg" class="sf-message" role="status"></p></form></section>' : '');
  }
  function renderHome() {
    const host = $('sfHome'); if (!host) return;
    if (productId || pageKey || !products.length) { host.innerHTML = ''; return; }
    const cats = [...new Set(products.map(p => (p.category || '').trim()).filter(Boolean))].slice(0, 8);
    const catImg = c => imagesOf(products.find(p => p.category === c && imagesOf(p).length) || {})[0];
    const best = bestIds.map(id => products.find(p => p.id === id)).filter(Boolean).slice(0, 6);
    const fresh = [...products].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 4);
    host.innerHTML =
      (cats.length > 1 ? '<section class="sf-cat-tiles"><h2>קטגוריות</h2><div>' + cats.map(c => '<button type="button" data-tile="' + esc(c) + '">' + (catImg(c) ? '<img src="' + esc(catImg(c)) + '" alt="" loading="lazy">' : '') + '<span>' + esc(c) + '</span></button>').join('') + '</div></section>' : '') +
      (best.length ? '<section class="sf-row" id="sfBest"><h2>הנמכרים ביותר</h2><div class="sf-row-grid">' + best.map(cardMini).join('') + '</div></section>' : '') +
      (products.length > 4 ? '<section class="sf-row" id="sfNew"><h2>חדשים באתר</h2><div class="sf-row-grid">' + fresh.map(cardMini).join('') + '</div></section>' : '');
  }
  function renderPage() {
    const host = $('sfPage'); if (!host) return;
    if (!pageKey) { host.hidden = true; return; }
    const c = content().pages || {};
    let text = pageKey === 'returns' ? (store?.return_policy || '') : (c[pageKey] || '');
    if (pageKey === 'contact' && !text && waNumber()) text = 'אפשר לפנות אלינו בוואטסאפ, בכפתור הירוק בפינת המסך.';
    host.hidden = false; document.title = PAGES[pageKey] + ' | ' + (store?.name || '');
    if (!text) { host.innerHTML = '<a class="sf-back" href="' + esc(storeHref()) + '">→ לחנות</a><div class="sf-empty">העמוד הזה עדיין לא נכתב.</div>'; return; }
    // FAQ: lines "ש: ..." / "ת: ..." become question and answer pairs; other pages are paragraphs.
    let body;
    if (pageKey === 'faq') {
      const pairs = []; text.split('\n').forEach(l => { const q = l.match(/^\s*(?:ש|שאלה)\s*[:：]\s*(.+)/), a = l.match(/^\s*(?:ת|תשובה)\s*[:：]\s*(.+)/); if (q) pairs.push([q[1], '']); else if (a && pairs.length) pairs[pairs.length - 1][1] += (pairs[pairs.length - 1][1] ? ' ' : '') + a[1]; });
      body = pairs.length ? pairs.map(([q, a]) => '<details class="sf-faq"><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>').join('') : text.split(/\n{2,}/).map(t => '<p>' + esc(t) + '</p>').join('');
    } else body = text.split(/\n{2,}/).map(t => '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>').join('');
    host.innerHTML = '<a class="sf-back" href="' + esc(storeHref()) + '">→ לחנות</a><article class="sf-page-body"><h1>' + esc(PAGES[pageKey]) + '</h1>' + body + '</article>';
  }
  async function loadBestsellers() {
    try { const { data } = await client.rpc('store_bestsellers', { p_slug: slug, p_limit: 6 }); bestIds = (Array.isArray(data) ? data : []).map(r => r.product_id); } catch (_) { bestIds = []; }
  }
  function goCatalog() { document.getElementById('sfCatalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function renderCart() {
    rememberCart(); trackCart();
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
    $('submitOrder').disabled = ownerPreview || busy || lines.length === 0;
    const cc = $('sfCartCount'); if (cc) { const n = lines.reduce((a, l) => a + l.qty, 0); cc.textContent = n; cc.hidden = !n; }
  }

  async function loadProducts(fresh) {
    let data;
    // Public hosted storefront: serve the catalogue from the edge-cached endpoint first; fall back to a direct
    // read on any problem, so the store keeps working exactly as before even if the cache endpoint is unavailable.
    if (!fresh && !ownerPreview && store?.slug && location.pathname.startsWith('/shop/')) {
      try {
        const r = await fetch('/api/public-catalog?slug=' + encodeURIComponent(store.slug), { headers: { accept: 'application/json' } });
        if (r.ok) { const j = await r.json(); if (Array.isArray(j.products)) data = j.products; }
      } catch (_) {}
    }
    if (!data) {
      const list = client.from('ecommerce_products').select('id,name,description,category,price,sale_price,currency,image_url,images,brand,product_type,attributes,tags,sku,stock,variants,is_featured,created_at').eq('store_id', store.id);
      const items = await (ownerPreview ? list.eq('owner_id', previewOwnerId) : list.eq('is_active', true)).order('is_featured', {ascending:false}).order('created_at', {ascending:false});
      if (items.error) throw items.error;
      data = items.data || [];
    }
    products = data || [];
    // Drop cart lines whose product was removed, and trim quantities to the stock that is left.
    for (const [key, l] of [...cart.entries()]) {
      const p = products.find(x => x.id === l.id);
      if (!p || Number(p.stock) < 1 || (variantsOf(p).length ? !variantsOf(p).includes(l.variant) : Boolean(l.variant))) cart.delete(key);
    }
    for (const p of products) {
      let over = qtyInCart(p.id) - Number(p.stock);
      for (const [key, l] of [...cart.entries()]) { if (over <= 0) break; if (l.id !== p.id) continue; const cut = Math.min(over, l.qty); l.qty -= cut; over -= cut; if (l.qty < 1) cart.delete(key); }
    }
    renderCats(); renderProducts(); renderDetail(); renderCart();
    if (store) { renderShell(); renderHome(); renderPage(); }
    const cc = $('sfCartCount'); if (cc) { const n = [...cart.values()].reduce((a, l) => a + l.qty, 0); cc.textContent = n; cc.hidden = !n; }
  }

  // Visit tracking for the store owner's stats: entry, time in store, exit, and whether the visit ended in an order.
  // Sends only an anonymous daily hash made from a random id kept in this browser, the referring site's domain and the device type.
  // Skipped for bots and for people signed in to NovaBuild on this browser (the owner checking the store). Never blocks or breaks the store.
  let measurementConsent=null;
  const visit = { id: null, hash: '', shownMs: 0, since: 0, timer: null, ended: false };
  const visibleSeconds = () => Math.round((visit.shownMs + (visit.since ? Date.now() - visit.since : 0)) / 1000);
  function sendVisit(event, keepalive) {
    if (!measurementConsent?.allowed() || !visit.id || !visit.hash) return;
    const body = JSON.stringify({ p_id: visit.id, p_visitor: visit.hash, p_event: event, p_seconds: visibleSeconds() });
    try {
      fetch(config.supabaseUrl + '/rest/v1/rpc/update_store_visit', { method: 'POST', keepalive: Boolean(keepalive),
        headers: { apikey: config.supabaseAnonKey, Authorization: 'Bearer ' + config.supabaseAnonKey, 'Content-Type': 'application/json' }, body }).catch(() => {});
    } catch (_) {}
  }
  // Cart contents for the owner's stats, only after consent. Names and prices are filled in by the server.
  let cartTimer = null, lastCart = '';
  function sendCart(keepalive) {
    clearTimeout(cartTimer); cartTimer = null;
    if (!measurementConsent?.allowed() || !visit.id || !visit.hash || visit.ordered) return;
    const items = [...cart.values()].slice(0, 30).map(l => ({ id: l.id, variant: l.variant, qty: l.qty })), key = JSON.stringify(items);
    if (key === lastCart || (!items.length && !lastCart)) return;
    lastCart = key;
    try {
      fetch(config.supabaseUrl + '/rest/v1/rpc/set_store_visit_cart', { method: 'POST', keepalive: Boolean(keepalive),
        headers: { apikey: config.supabaseAnonKey, Authorization: 'Bearer ' + config.supabaseAnonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_id: visit.id, p_visitor: visit.hash, p_items: items }) }).catch(() => {});
    } catch (_) {}
  }
  function trackCart() { if (!visit.id || cartTimer) return; cartTimer = setTimeout(() => sendCart(false), 1200); }
  async function recordVisit() {
    if(!measurementConsent?.allowed() || visit.id || visit.starting) return;
    visit.starting=true;
    try {
      const ua = navigator.userAgent || '';
      if (navigator.webdriver || /bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return;
      try { if (Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k))) return; } catch (_) {}
      const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2,'0')).join('');
      let id = '';
      try { id = localStorage.getItem('nb_sf_vid:'+slug) || ''; if (!/^[0-9a-f]{32}$/.test(id)) { id = rnd(); localStorage.setItem('nb_sf_vid:'+slug, id); } } catch (_) { id = rnd(); }
      const day = new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id + '|' + day + '|' + slug));
      visit.hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
      let referrer = '';
      try { const r = new URL(document.referrer); if (r.hostname !== location.hostname) referrer = r.hostname.replace(/^www\./, '').slice(0, 120); } catch (_) {}
      const utm = params.get('utm_source'); if (!referrer && utm && /^[a-z0-9.-]{2,60}$/i.test(utm)) referrer = utm.toLowerCase();
      const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
      if(!measurementConsent?.allowed())return;
      const { data } = await client.rpc('start_store_visit', { p_slug: slug, p_visitor: visit.hash, p_referrer: referrer, p_device: device });
      if (!data || !measurementConsent?.allowed()) return;
      visit.id = Number(data); visit.since = document.visibilityState === 'visible' ? Date.now() : 0;
      sendCart(false);
      visit.timer = setInterval(() => { if (document.visibilityState === 'visible') sendVisit('ping'); }, 30000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { if (visit.since) { visit.shownMs += Date.now() - visit.since; visit.since = 0; } sendVisit('ping', true); }
        else if (!visit.ended) visit.since = Date.now();
      });
      window.addEventListener('pagehide', () => { if (visit.ended) return; sendCart(true); visit.ended = true; clearInterval(visit.timer); sendVisit('exit', true); });
    } catch (_) { /* tracking must never affect the store */ } finally {visit.starting=false;}
  }

  function showUnavailable(title, detail) {
    document.body.classList.add('sf-unavailable');
    $('sfHero').hidden = false;
    $('storeName').textContent = title;
    $('storeDescription').textContent = detail;
    $('sfHeroCta').hidden = true;
    $('productGrid').replaceChildren();
  }
  async function load() {
    if (!slug || !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) { showUnavailable('קישור החנות אינו תקין', 'כדאי לבקש מבית העסק קישור מעודכן.'); return; }
    if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabaseAnonKey) { showUnavailable('החנות אינה זמינה', 'שירות החנות לא זמין כרגע. נסו שוב מאוחר יותר.'); return; }
    if (ownerPreview) {
      document.head.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
      $('sfOwnerPreview').hidden = false;
      $('checkoutForm').hidden = true;
      $('checkoutForm').style.display = 'none';
    }
    client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {auth:{persistSession:ownerPreview,autoRefreshToken:ownerPreview,detectSessionInUrl:false}});
    $('productGrid').innerHTML = '<div class="sf-empty">טוען מוצרים…</div>';
    try {
      if (ownerPreview) {
        const { data, error } = await client.auth.getUser();
        if (error || !data?.user?.id) {
          showUnavailable('התצוגה המקדימה פרטית', 'התחברו לנובה ופתחו אותה מתוך ניהול החנות.');
          return;
        }
        previewOwnerId = data.user.id;
      }
      const lookup = client.from('ecommerce_stores').select('id,name,description,currency,slug,status,shipping_fee,free_shipping_threshold,return_policy,category,whatsapp,theme,content').eq('slug', slug);
      const result = await (ownerPreview ? lookup.eq('owner_id', previewOwnerId) : lookup.eq('status', 'published')).maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) { showUnavailable(ownerPreview ? 'התצוגה אינה זמינה' : 'החנות עדיין לא זמינה', ownerPreview ? 'פתחו את התצוגה מתוך חשבון הבעלים בנובה.' : 'כדאי לבקש מבית העסק קישור עדכני לחנות.'); return; }
      store = result.data; restoreCart(); document.title = store.name + ' | חנות אונליין';
      document.body.dataset.category = store.category || 'custom';
      // Owner's design choices (validated when saved; re-checked here because this page shows them).
      const th = store.theme && typeof store.theme === 'object' ? store.theme : {};
      if(th.recipe && window.NovaBuildDesignSystem){
        const DS=window.NovaBuildDesignSystem, recipe=DS.normalize(th.recipe), c=DS.colors(recipe), f=DS.fontSet(recipe,true);
        document.body.dataset.recipe=String(recipe.hero); document.body.dataset.recipeNav=String(recipe.nav);document.body.dataset.recipeCards=String(recipe.cards);
        document.body.style.setProperty('--sf-recipe-display','"'+f.display+'",system-ui,sans-serif');document.body.style.setProperty('--sf-recipe-body','"'+f.body+'",system-ui,sans-serif');
        const link=document.createElement('link');link.rel='stylesheet';link.href=f.link;document.head.append(link);
        for(const [key,value] of Object.entries({'--sf-bg':c.paper,'--sf-panel':c.surface,'--sf-text':c.ink,'--sf-gold':c.accent,'--sf-muted':'color-mix(in srgb, '+c.ink+' 72%, '+c.paper+')','--sf-line':'color-mix(in srgb, '+c.ink+' 16%, transparent)'}))document.body.style.setProperty(key,value);
        // Form fields and native controls follow the palette unless the owner chose a mode below.
        document.body.dataset.mode=c.ink==='#ffffff'?'dark':'light';
        document.body.style.setProperty('--sf-on-accent',DS.fg(/^#[0-9a-f]{6}$/i.test(th.accent||'')?th.accent:c.accent));
      }
      if (['luxury','minimal','bold','playful','classic','boutique'].includes(th.style)) document.body.dataset.style = th.style;
      if (['serif','sans','rounded'].includes(th.font)) document.body.dataset.font = th.font;
      if (['grid','large'].includes(th.layout)) document.body.dataset.layout = th.layout;
      if (/^#[0-9a-f]{6}$/i.test(th.accent || '')) document.body.style.setProperty('--sf-gold', th.accent);
      // Owner's palette (light or dark). Muted text and lines are derived from the text colour.
      const hex = v => /^#[0-9a-f]{6}$/i.test(v || '');
      if (th.mode === 'light' || th.mode === 'dark') document.body.dataset.mode = th.mode;
      if (hex(th.bg)) document.body.style.setProperty('--sf-bg', th.bg);
      if (hex(th.surface)) document.body.style.setProperty('--sf-panel', th.surface);
      if (hex(th.text)) { document.body.style.setProperty('--sf-text', th.text); document.body.style.setProperty('--sf-muted', 'color-mix(in srgb, ' + th.text + ' 62%, transparent)'); document.body.style.setProperty('--sf-line', 'color-mix(in srgb, ' + th.text + ' 13%, transparent)'); }
      if (productId || pageKey) $('sfHero').hidden = true;
      $('storeName').textContent = th.hero_title || store.name; $('storeDescription').textContent = th.hero_subtitle || store.description || '';
      if (store.return_policy) { $('returnPolicy').textContent = store.return_policy; $('returnPolicySection').hidden = false; }
      if (!ownerPreview) await loadBestsellers();
      await loadProducts();
      say('storeMessage',ownerPreview ? 'המוצרים מוצגים לפי הקטלוג השמור, כולל טיוטות. אי אפשר לשלוח הזמנות מכאן.' : 'הזמנה ללא תשלום מקוון — נשלחת לעסק לאישור.');
      if (!ownerPreview && window.NovaMeasurementConsent) {
        measurementConsent=window.NovaMeasurementConsent.mount($('sfConsent'),slug,allowed=>{
          if(allowed){if(visit.ended)location.reload();else recordVisit();}
          else{clearInterval(visit.timer);visit.ended=true;visit.id=null;visit.hash='';clearTimeout(cartTimer);cartTimer=null;try{localStorage.removeItem('nb_sf_vid:'+slug);}catch(_){}}
        },$('sfFooter'));
        if(measurementConsent.allowed())recordVisit();
      }
    } catch (error) {
      showUnavailable('לא הצלחנו לטעון את החנות', 'רעננו את הדף כדי לנסות שוב.');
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
    if (!line && cart.size >= 30) { say('checkoutMessage','אפשר להוסיף לסל עד 30 שורות של מוצרים ואפשרויות.',true); return false; }
    if (line) { if (line.qty >= 99) return false; line.qty += 1; } else cart.set(key, { id: p.id, variant, qty: 1 });
    renderCart(); say('checkoutMessage','המוצר נוסף לסל.'); return true;
  }
  $('productGrid').addEventListener('click', event => addFrom(event.target.closest('[data-add]')));

  $('sfProduct')?.addEventListener('click', e => {
    const sh = e.target.closest('[data-share]'); if (sh) { const p = products.find(x => x.id === sh.dataset.share); if (p) share(p); return; }
    const t = e.target.closest('[data-thumb]'); if (t) { const card = t.closest('.sf-product'); const m = card?.querySelector('[data-main]'); if (m) m.src = t.dataset.src; card?.querySelectorAll('[data-thumb]').forEach(x => x.classList.toggle('on', x === t)); return; }
    const add = e.target.closest('[data-add]'); if (add) addFrom(add);
  });
  $('sfNav')?.addEventListener('click', e => {
    const a = e.target.closest('[data-nav]'); if (!a) return;
    const k = a.dataset.nav;
    if (k === 'home' || k.startsWith('page:')) return; // normal links
    e.preventDefault(); $('sfNav').classList.remove('open'); $('sfMenuBtn')?.setAttribute('aria-expanded', 'false');
    if (productId || pageKey) { location.href = (storeHref() || location.pathname) + '#sfCatalog'; return; }
    activeTag = k.startsWith('tag:') ? k.slice(4) : ''; activeCat = '';
    if (k === 'new') { sortBy = 'new'; if ($('sfSort')) $('sfSort').value = 'new'; }
    if (k === 'best') { document.getElementById('sfBest')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    $('sfCatalogTitle').textContent = activeTag || (k === 'new' ? 'חדשים באתר' : 'כל המוצרים');
    renderCats(); renderProducts(); goCatalog();
  });
  $('sfMenuBtn')?.addEventListener('click', () => { const open = $('sfNav').classList.toggle('open'); $('sfMenuBtn').setAttribute('aria-expanded', String(open)); });
  $('sfSearchBtn')?.addEventListener('click', () => { goCatalog(); setTimeout(() => $('sfSearch')?.focus(), 350); });
  $('sfCartBtn')?.addEventListener('click', () => $('sfCart')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('sfHome')?.addEventListener('click', e => {
    const tile = e.target.closest('[data-tile]'); if (tile) { activeCat = tile.dataset.tile; activeTag = ''; $('sfCatalogTitle').textContent = activeCat; renderCats(); renderProducts(); goCatalog(); return; }
    const q = e.target.closest('[data-quick]'); if (!q) return;
    const p = products.find(x => x.id === q.dataset.quick); if (!p) return;
    if (variantsOf(p).length) { location.href = productHref(p.id); return; }
    if (addFrom({ dataset: { add: p.id } })) {
      q.textContent = 'נוסף לסל ✓';
      setTimeout(() => { q.textContent = 'הוספה לסל'; }, 1500);
    }
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'sfNewsForm') return; e.preventDefault(); if (ownerPreview || !store) return;
    const email = $('sfNewsEmail').value.trim(), ok = $('sfNewsConsent').checked, msg = $('sfNewsMsg');
    if (!ok) { msg.textContent = 'צריך לאשר קבלת עדכונים.'; msg.dataset.kind = 'error'; return; }
    try { const { error } = await client.rpc('subscribe_to_store', { p_slug: slug, p_email: email, p_consent: true }); if (error) throw error; msg.textContent = 'נרשמת בהצלחה. תודה!'; msg.dataset.kind = 'info'; e.target.reset(); }
    catch (err) { msg.textContent = /Invalid email/i.test(String(err?.message)) ? 'כתובת הדוא״ל אינה תקינה.' : 'ההרשמה לא הצליחה כרגע. נסה שוב.'; msg.dataset.kind = 'error'; }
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
    if (step > 0 && (line.qty >= 99 || (p && qtyInCart(p.id) >= Number(p.stock)))) return;
    line.qty += step;
    if (line.qty <= 0) cart.delete(button.dataset.qty);
    renderCart();
  });

  $('checkoutForm').addEventListener('submit', async event => {
    event.preventDefault(); if (ownerPreview || busy || !client || !store) return;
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
      sendCart(false); visit.ordered = true; sendVisit('order');
      cart.clear(); $('checkoutForm').reset();
      say('checkoutMessage', 'ההזמנה נקלטה! מספר הזמנה: ' + data.order_number + '. ' + (Number(data.discount) > 0 ? 'הנחה: ' + money(data.discount) + '. ' : '') + 'סך הכול כולל משלוח: ' + money(data.total) + '. ההזמנה ממתינה לאישור העסק; לא בוצע חיוב.', false, true);
      loadProducts(true).catch(() => renderCart());
    } catch (error) {
      say('checkoutMessage', hebrewError(error), true);
      if (/stock|unavailable|Invalid product/i.test(String(error?.message))) loadProducts(true).catch(() => {});
    } finally { busy = false; $('submitOrder').textContent = 'שליחת הזמנה'; renderCart(); }
  });

  load();
})();
