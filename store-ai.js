/* NovaBuild AI: "בוט החנות" — builds the online store from a description, right inside the store screen.
   Uses the existing engines only:
   - generate-website (Supabase, Gemini with backups) in "Online store" mode → store copy + as many products as the owner asks for (up to 60)
   - /api/ai-image (Workers AI) → a product photo, saved to the owner's media folder (https URL)
   - NovaBuildAuth.updateEcommerceStore / saveEcommerceProduct → saved under the owner's RLS
   Products are saved INACTIVE with stock 0 and the store stays a draft: nothing is sold before the owner checks
   name, price and stock and publishes. Existing products are never changed or deleted. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeAiPanel')) return;
  const $ = id => document.getElementById(id);
  const auth = () => window.NovaBuildAuth;
  const MAX_PRODUCTS = 60; // owner picks how many (1-60); every product gets an AI photo when the option is on

  const panel = document.createElement('div');
  panel.className = 'panel store-ai-panel';
  panel.id = 'storeAiPanel';
  panel.innerHTML =
    '<div class="section-heading"><div><h3 id="storeAiHeading" tabindex="-1">בונים חנות</h3>' +
    '<p class="muted">ספרו לנו מה אתם מוכרים. נכין טיוטת חנות ומוצרים שתוכלו לבדוק לפני שהם מופיעים בחנות.</p></div>' +
    '<span class="tag">AI</span></div>' +
    '<form id="storeAiForm" class="ecommerce-settings-form">' +
    '<label>שם החנות<input id="storeAiName" maxlength="120" placeholder="למשל: AVERA"></label>' +
    '<label class="ecommerce-wide" style="order:1">מה תרצו למכור?<textarea id="storeAiBrief" rows="4" maxlength="1500" required placeholder="למשל: חנות לתכשיטי כסף, בעיקר טבעות ושרשראות"></textarea></label>' +
    '<details class="store-build-options ecommerce-wide" style="order:2"><summary>אפשרויות נוספות</summary><div class="ecommerce-settings-form">' +
    '<label>קטגוריה מרכזית<input id="storeAiCategory" maxlength="120" placeholder="למשל: תכשיטים"></label>' +
    '<label>סוג החנות<select id="storeAiType"><option value="auto">זיהוי אוטומטי לפי התיאור</option><option value="jewelry">תכשיטים ואקססוריז</option><option value="fashion">אופנה וביגוד</option><option value="food">מזון ומשקאות</option><option value="home">בית וריהוט</option><option value="electronics">אלקטרוניקה וגאדג׳טים</option><option value="beauty">יופי וטיפוח</option><option value="sports">ספורט ופנאי</option><option value="pets">חיות מחמד</option><option value="kids">ילדים ותינוקות</option><option value="auto-vehicles">רכב ותחבורה</option><option value="special">מוצרים מיוחדים ומתנות</option><option value="custom">נישה אחרת</option></select></label>' +
    '<label>כמה מוצרים ליצור?<input id="storeAiCount" type="number" min="1" max="' + MAX_PRODUCTS + '" step="1" value="3" inputmode="numeric"></label>' +
    '<label class="ecommerce-check"><input id="storeAiImages" type="checkbox"> להוסיף תמונות AI להמחשה</label></div></details>' +
    '<div class="ecommerce-settings-actions ecommerce-wide" style="order:3"><button class="primary" type="submit" id="storeAiGo">הכנת טיוטת חנות</button></div>' +
    '</form>' +
    '<button class="secondary" type="button" id="storeAiReview" hidden>בדקו את המוצרים בקטלוג</button>' +
    '<ol class="store-ai-steps" id="storeAiSteps" hidden></ol>' +
    '<p id="storeAiStatus" class="auth-message" role="status"></p>' +
    '<p class="fine-print">אפשר להעלות תמונות אמיתיות בעריכת כל מוצר. המוצרים נשמרים כטיוטות לא פעילות עם מלאי 0, ופרטי חנות שכבר פורסמה לא משתנים. בדקו תמונה, תיאור, מחיר ומלאי לפני שמפעילים מוצרים. ' +
    'מוצרים שכבר קיימים בקטלוג לא משתנים ולא נמחקים.</p>';
  const heading = view.querySelector('.store-workflow-nav') || view.querySelector('.page-heading');
  heading ? heading.after(panel) : view.prepend(panel);

  const setStatus = (msg, error = false) => { const s = $('storeAiStatus'); if (s) { s.textContent = msg; s.dataset.kind = error ? 'error' : 'info'; } };
  const steps = $('storeAiSteps');
  const review = $('storeAiReview');
  review?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('novabuild:store-stage', {detail:{stage:'products'}}));
  });
  const step = (text, state = 'run') => {
    steps.hidden = false;
    const li = document.createElement('li'); li.dataset.state = state; li.textContent = text; steps.append(li);
    return { done: (t2) => { li.dataset.state = 'done'; if (t2) li.textContent = t2; }, fail: (t2) => { li.dataset.state = 'fail'; if (t2) li.textContent = t2; }, update: (t2) => { li.textContent = t2; } };
  };
  const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  async function productImage(p, type) {
    const prompt = 'Create an original illustrative e-commerce product image. No text, logos, people or watermark. Preserve the supplied product shape; do not add invented materials, embellishments or extra pieces. ' +
      (clean(p.imagePrompt, 400) || ('Product: ' + clean(p.name, 90) + '. ' + clean(p.description, 200))) +
      ' Single product, centered in a square with consistent scale and safe margins. Follow the studio styling below even if the product description includes a different background. ' + ({
        jewelry: 'Same warm ivory stone surface throughout the collection, soft directional daylight from the upper left, a gentle natural shadow, controlled reflections and crisp detail.',
        fashion: 'Clean light studio background, editorial fashion catalogue look.',
        food: 'Bright natural light, appetising, on a clean table surface.',
        electronics: 'Clean dark tech background, crisp reflections, product detail.',
        home: 'Bright natural interior light, minimal styled setting.',
        beauty: 'Soft pastel studio background, clean skincare catalogue look.',
        pets: 'Bright friendly light, clean background.', kids: 'Bright cheerful light, clean background.'
      }[type] || 'Soft studio light, clean neutral background.');
    const img = await auth().imageViaWorker(prompt);
    return auth().saveImageToMedia(img.imageBase64, img.mimeType, 'product');
  }

  // Store type: drives the storefront design and the AI's product details. Keyword match on the owner's own words.
  const TYPES = {
    jewelry: /תכשיט|טבע(ת|ות)|שרשר|צמיד|עגיל|שעונ|יהלו|זהב|כסף 925|jewel|ring|necklace|bracelet|watch/i,
    fashion: /אופנ|בגד|ביגוד|חולצ|שמל|מכנס|נעל|תיק|הלבשה|גרב|ז׳קט|ג'קט|fashion|cloth|apparel|shoe|dress/i,
    food: /מזון|אוכל|ממתק|שוקולד|קפה|תה|חטיף|מאפ|עוג|תבלין|דבש|יין|משקא|מארז.*(מתנה|פינוק)|food|candy|coffee|tea|snack|bakery/i,
    home: /ריהוט|רהיט|בית|עיצוב הבית|תאורה|מנור|מצע|כלי מטבח|נר|שטיח|furniture|home|decor|lamp|kitchen/i,
    electronics: /אלקטרוני|גאדג|גאג׳ט|טלפון|אוזני|מטען|מחשב|כבל|רמקול|electronic|gadget|phone|headphone|charger|computer/i,
    beauty: /יופי|טיפוח|קוסמטי|איפור|שיער|קרם|סרום|בושם|beauty|cosmetic|skincare|makeup|hair|perfume/i,
    sports: /ספורט|כושר|מחנא|טיול|קמפינג|יוגה|אופני|דייג|משחק|sport|fitness|camping|yoga|outdoor/i,
    pets: /כלב|חתול|חיות|חיית מחמד|pet|dog|cat/i,
    kids: /ילד|תינוק|צעצוע|פעוט|kid|baby|toy/i,
    auto: /רכב|אוטו|אופנוע|רכבים|car|auto|motorcycle/i,
    special: /מוזר|ויראל|ייחודי|חדשני|מתנ|אספנ|gift|viral|unique|novelty|collectible/i
  };
  // Strong 'unusual / viral / collectible' words win first ("גאדג׳טים מוזרים" is a novelty store, not electronics).
  const SPECIAL_FIRST = /מוזר|ויראל|חדשני|אספנ|novelty|viral|collectible|weird/i;
  const detectType = text => { if (SPECIAL_FIRST.test(text)) return 'special'; for (const [k, re] of Object.entries(TYPES)) if (re.test(text)) return k; return 'custom'; };
  // Category cues help interpret options explicitly supplied by the owner; they are not defaults.
  const TYPE_HINT = {
    jewelry: 'options like ring size or metal (e.g. "מידה 52", "זהב לבן")', fashion: 'sizes and colours (e.g. "S", "M", "L", "שחור")',
    food: 'weight/volume or flavour (e.g. "250 גרם", "טעם וניל")', home: 'size or colour/finish', electronics: 'model, colour or capacity (e.g. "128GB")',
    beauty: 'volume or shade (e.g. "50 מ״ל")', sports: 'size or colour', pets: 'size or flavour', kids: 'age range or size', auto: 'model fit or colour', special: 'variant if relevant', custom: 'variant if relevant'
  };

  // More products when the owner asks for more than the website engine returns (it returns up to 8).
  // Uses the app's own Workers AI text route (/api/ai-text, signed-in users only), 10 products per request.
  async function moreProducts(list, wanted, ctx) {
    const c = auth()?.getClient?.(); const token = c ? (await c.auth.getSession()).data?.session?.access_token : '';
    if (!token) return list;
    const out = [...list]; let tries = 0;
    while (out.length < wanted && tries < Math.ceil(wanted / 10) + 2) {
      tries++;
      const n = Math.min(10, wanted - out.length);
      const have = out.map(p => clean(p.name, 60)).join(' | ');
      const prompt = 'Online store: ' + (ctx.name || '') + (ctx.category ? ' (' + ctx.category + ')' : '') + '. Owner brief: ' + ctx.brief.slice(0, 1200) +
        '\nAlready created products: ' + (have || 'none') +
        '\nWrite up to ' + n + ' NEW, different products for this store, in Hebrew. If the owner gave an explicit catalog, use only its unlisted products; return [] if all are listed. Never pad an explicit catalog with invented products. Return ONLY a JSON array, no other text. Each item: ' +
        '{"name": string (Hebrew, max 60 chars), "description": string (Hebrew, 1-2 sentences, no invented materials, sizes, certifications, reviews, awards or stock claims), "category": string (Hebrew sub-category inside the store), "variants": array of up to 6 short Hebrew option names explicitly supplied by the owner for this product (' + (TYPE_HINT[ctx.type] || TYPE_HINT.custom) + '), or [] if not relevant, ' +
        '"price": number in ILS (only use an owner-supplied price mapped to this product; otherwise 0), "imagePrompt": string (English product photo description, no text or logos), "featured": boolean}.';
      try {
        const r = await fetch('/api/ai-text', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ system: 'You write product catalogues for online stores. Reply with valid JSON only.', messages: [{ role: 'user', content: prompt }], max_tokens: 3500, temperature: 0.7 }) });
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !body.text) break;
        const m = String(body.text).match(/\[[\s\S]*\]/);
        const arr = m ? JSON.parse(m[0]) : [];
        if (Array.isArray(arr) && !arr.length) break;
        const names = new Set(out.map(p => clean(p.name, 180)));
        for (const p of Array.isArray(arr) ? arr : []) {
          const nm = clean(p?.name, 180);
          if (nm && !names.has(nm) && out.length < wanted) { names.add(nm); out.push(p); }
        }
      } catch (_) { /* try the next batch */ }
    }
    return out;
  }

  // Fallback: build a real store catalogue with the Worker's text model when generate-website is unavailable.
  // This uses the signed-in user's token and the existing /api/ai-text route; no provider secret is exposed.
  async function generateStoreWithWorkerAI(ctx) {
    const c = auth()?.getClient?.();
    const session = c ? await c.auth.getSession() : null;
    const token = session?.data?.session?.access_token || '';
    if (!token) throw new Error('צריך להתחבר כדי להפעיל את מנוע הגיבוי.');
    const count = Math.min(10, ctx.wanted);
    const prompt = 'Create the initial catalogue for a real online store. Store name: ' + (ctx.name || 'החנות שלי') +
      '. Category: ' + (ctx.category || ctx.type) + '. Store type key: ' + ctx.type +
      '. Owner brief: ' + ctx.brief.slice(0, 1200) +
      '\nReturn ONLY one valid JSON object in Hebrew, no markdown, with this schema: ' +
      '{"name":"store name","subheadline":"short Hebrew store description","aboutText":"short Hebrew about text","products":[' +
      '{"name":"unique product name","description":"honest 1-2 sentence Hebrew description","category":"Hebrew subcategory",' +
      '"price":number,"imagePrompt":"English photo prompt describing only the product, no text/logos","featured":boolean,' +
      '"variants":["short option"]}]}.' +
      '\nCreate up to ' + count + ' distinct products. If the owner listed an explicit catalog, use only its products and do not pad it with invented ones, even if only one remains. Use an owner-supplied product price in Israeli shekels only; otherwise use 0. Do not invent materials, certifications, guarantees, reviews, awards, ingredients, or claims. ' +
      'Return only options explicitly provided by the owner, or [] if none. Interpret product options appropriate to this type: ' + (TYPE_HINT[ctx.type] || TYPE_HINT.custom) +
      '. Do not include stock claims. Use diverse, specific products rather than generic placeholders.';
    const response = await fetch('/api/ai-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        system: 'You are NovaBuild AI, a professional Hebrew e-commerce store and product catalogue generator. Return valid JSON only. Do not invent factual product claims.',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 5000,
        temperature: 0.55,
        quality: 'high' // the whole catalogue in one call: the Worker uses its premium Claude model when configured
      })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.text) throw new Error(body.detail || body.error || 'מנוע הגיבוי לא זמין.');
    const raw = String(body.text).replace(/^`{3}(?:json)?/i, '').replace(/`{3}$/i, '').trim();
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('מנוע הגיבוי לא החזיר קטלוג תקין.');
    const data = JSON.parse(match[0]);
    const products = (Array.isArray(data.products) ? data.products : []).filter(p => clean(p?.name, 180));
    if (!products.length) throw new Error('מנוע הגיבוי לא החזיר מוצרים.');
    return {
      name: clean(data.name || ctx.name || 'החנות שלי', 160),
      subheadline: clean(data.subheadline || data.aboutText || ctx.brief, 500),
      aboutText: clean(data.aboutText || data.subheadline || ctx.brief, 2000),
      products: products.slice(0, count)
    };
  }

  $('storeAiForm').addEventListener('submit', async event => {
    event.preventDefault();
    const brief = $('storeAiBrief').value.trim();
    const name = $('storeAiName').value.trim();
    const category = $('storeAiCategory').value.trim();
    const wantImages = $('storeAiImages').checked;
    const wanted = Math.min(MAX_PRODUCTS, Math.max(1, Math.round(Number($('storeAiCount').value) || 3)));
    const chosen = $('storeAiType').value; const storeType = chosen === 'auto' ? detectType(name + ' ' + category + ' ' + brief) : chosen === 'auto-vehicles' ? 'auto' : chosen;
    if (brief.length < 10) { setStatus('כתוב לפחות משפט אחד על מה שהחנות מוכרת.', true); return; }
    if (!auth()?.getCurrentUser?.()) { setStatus('צריך להתחבר לחשבון כדי להפעיל את בוט החנות.', true); return; }
    const button = $('storeAiGo'); button.disabled = true;
    steps.replaceChildren(); setStatus('');
    if (review) review.hidden = true;
    try {
      // 1. Store copy + products from the existing website engine (online-store mode).
      let s = step('כותב את החנות והמוצרים עם AI… (עד דקה)');
      const request = {
        businessName: name || 'החנות שלי', siteType: 'Online store', siteStyle: 'luxury', conversionGoal: 'sales',
        brief: ('חנות אונליין' + (category ? ' של ' + category : '') + '. ' + brief).slice(0, 1800), contactUrl: ''
      };
      // AI Design Learning: the store's own saved preferences (project scope "store") plus the owner's personal ones.
      try { const st = await auth().getOrCreateEcommerceStore?.(); if (st?.id) Object.assign(request, { designProjectKind: 'store', designProjectId: st.id }); } catch (_) { /* preferences are optional */ }
      // The AI providers are sometimes briefly overloaded ("high demand"). Wait and try again (3 tries) instead of failing.
      let site = null, lastError = null, usedTextFallback = false;
      for (let attempt = 1; attempt <= 3 && !site; attempt++) {
        try { site = await auth().generateWebsiteWithAI(request); }
        catch (e) {
          lastError = e;
          const busy = /זמין|unavailable|demand|overload|503|429|timeout|load failed|failed to fetch|edge function returned a non-2xx/i.test(String(e?.message || ''));
          if (!busy || attempt === 3) break;
          // Do not leave the owner waiting through repeated long retries if the independent Worker AI is available.
          if (attempt === 1) {
            s.update('המנוע הראשי עמוס — מנסה מנוע גיבוי לחנות…');
            try {
              site = await generateStoreWithWorkerAI({ name, category, brief, type: storeType, wanted });
              usedTextFallback = true;
              break;
            } catch (fallbackError) {
              lastError = fallbackError;
            }
          }
          const wait = attempt * 10;
          for (let left = wait; left > 0; left--) { s.update('מנועי ה-AI עמוסים כרגע. מנסה שוב בעוד ' + left + ' שניות (ניסיון ' + (attempt + 1) + ' מתוך 3)'); await new Promise(r => setTimeout(r, 1000)); }
          s.update('כותב את החנות והמוצרים עם AI… (ניסיון ' + (attempt + 1) + ' מתוך 3)');
        }
      }
      if (!site) { s.fail('מנוע ה-AI הראשי ומנוע הגיבוי לא זמינים כרגע'); throw new Error('ai-busy|' + String(lastError?.message || '')); }
      let products = (Array.isArray(site?.products) ? site.products : []).filter(p => clean(p?.name, 180));
      if (products.length < wanted) {
        s.done(products.length ? 'נכתבו ' + products.length + ' מוצרים ראשונים' : 'החנות נכתבה; המוצרים נכתבים בשלב נפרד');
        s = step('כותב עוד ' + (wanted - products.length) + ' מוצרים…');
        products = await moreProducts(products, wanted, { name: name || site.name || '', category, brief, type: storeType });
      }
      products = products.slice(0, wanted);
      if (!products.length) { s.fail('ה-AI לא החזיר מוצרים. נסה לתאר בפירוט מה מוכרים.'); throw new Error('no-products'); }
      s.done('נכתבו ' + products.length + ' מוצרים' + (usedTextFallback ? ' באמצעות מנוע הגיבוי' : '') + (products.length < wanted ? ' (ה-AI החזיר פחות ממה שביקשת)' : ''));

      // 2. Store details (name/description only; currency, shipping and status stay as the owner set them).
      s = step('שומר את פרטי החנות…');
      const description = clean(site.subheadline || site.aboutText || brief, 2000);
      const storeName = clean(name || site.name || 'החנות שלי', 160);
      // Jewelry stores use a restrained editorial palette unless the owner already chose a style.
      // Existing owner customizations are preserved; these are defaults only for blank fields.
      let storeTheme = {}, storeContent = {}, existingStore;
      try {
        existingStore = await auth().getOrCreateEcommerceStore?.();
        storeTheme = existingStore?.theme && typeof existingStore.theme === 'object' ? { ...existingStore.theme } : {};
        storeContent = existingStore?.content && typeof existingStore.content === 'object' ? { ...existingStore.content } : {};
      } catch (_) { throw new Error('store-load'); }
      if (!existingStore) throw new Error('store-load');
      if (storeType === 'jewelry' && existingStore) {
        const visualDefaults = ['style', 'mode', 'bg', 'surface', 'text', 'accent', 'font'].some(key => storeTheme[key]) ? {} : {
          style: 'luxury', mode: 'light', bg: '#f7f4ec', surface: '#fffcf5',
          text: '#2a241c', accent: '#84612f', font: 'serif'
        };
        const themeDefaults = {
          ...visualDefaults, logo_text: storeName, logo_sub: 'JEWELRY STUDIO',
          hero_title: clean(site.headline, 120) || storeName,
          hero_subtitle: description,
          hero_cta: 'לגלות את הקולקציה'
        };
        for (const [key, value] of Object.entries(themeDefaults)) {
          if (!String(storeTheme[key] ?? '').trim()) storeTheme[key] = value;
        }
        if (!String(storeContent.story_title ?? '').trim() && site.aboutTitle) storeContent.story_title = clean(site.aboutTitle, 100);
        if (!String(storeContent.story_text ?? '').trim() && site.aboutText) storeContent.story_text = clean(site.aboutText, 600);
      }
      if (existingStore.status !== 'published') await auth().updateEcommerceStore({
        name: storeName, description, category: storeType,
        ...(Object.keys(storeTheme).length ? { theme: storeTheme } : {}),
        ...(Object.keys(storeContent).length ? { content: storeContent } : {})
      });
      s.done(existingStore.status === 'published' ? 'החנות כבר פורסמה: פרטיה לא שונו' : 'פרטי החנות נשמרו · סוג החנות: ' + ($('storeAiType').querySelector('option[value="' + (storeType === 'auto' ? 'auto-vehicles' : storeType) + '"]')?.textContent || storeType));

      // 3. Products, each with an optional AI photo. One failure never stops the rest.
      let saved = 0, withImage = 0, imageQuota = '';
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        s = step('מוצר ' + (i + 1) + '/' + products.length + ': ' + clean(p.name, 60) + (wantImages ? ' (יוצר תמונה…)' : ''));
        let image = '';
        if (wantImages) {
          try { image = await productImage(p, storeType); }
          catch (e) { image = ''; if (/מכסה|quota|429/i.test(String(e?.message))) imageQuota = String(e.message); }
        }
        try {
          await auth().saveEcommerceProduct({
            name: clean(p.name, 180),
            // Keep owner-only review guidance out of customer-facing descriptions.
            description: clean(p.description, 4000),
            category: clean(p.category || category, 100),
            price: typeof p.price === 'number' && Number.isFinite(p.price) && p.price >= 0 ? p.price : 0,
            stock: 0, sku: '', image_url: image, is_active: false, is_featured: p.featured === true,
            variants: (Array.isArray(p.variants) ? p.variants : []).map(v => clean(typeof v === 'string' ? v : v?.name, 60)).filter(Boolean).slice(0, 6)
          });
          saved++; if (image) withImage++;
          s.done('✓ ' + clean(p.name, 60) + (image ? ' · עם תמונה' : wantImages ? ' · בלי תמונה (' + (imageQuota ? 'נגמרה המכסה היומית' : 'מנוע התמונות לא זמין') + ')' : ''));
        } catch (e) { s.fail('✕ ' + clean(p.name, 60) + ': ' + (e?.message || 'שמירה נכשלה')); }
      }
      if (!saved) throw new Error('save');
      setStatus('הבוט סיים: נשמרו ' + saved + ' מוצרים' + (withImage ? ' (' + withImage + ' עם תמונה)' : '') +
        ' כטיוטות.' + (imageQuota ? ' ' + imageQuota + ' אפשר להוסיף תמונות לשאר המוצרים מחר.' : '') + ' השלב הבא: בקטלוג, בדקו את התיאור, התמונה, המחיר והמלאי. הפעילו רק מוצרים שמוכנים למכירה.');
      document.querySelector('.nav-item[data-view="store"]')?.click(); // reloads the catalog (ecommerce.js)
      if (review) review.hidden = false;
    } catch (e) {
      const m = String(e?.message || '');
      if (m.startsWith('ai-busy|')) { setStatus('מנוע ה-AI הראשי והגיבוי לא זמינים כרגע או שהמכסה היומית נגמרה. לא הושלמה יצירת החנות. הפרטים שכתבת נשארים בטופס; נסה שוב בעוד כמה דקות.', true); return; }
      setStatus(m === 'no-products' ? 'לא נוצרו מוצרים. נסה שוב עם תיאור מפורט יותר.'
        : m === 'store-load' ? 'לא הצלחנו לאמת את מצב החנות. לא נשמרו פרטי חנות או מוצרים. נסו שוב בעוד רגע.'
        : m === 'save' ? 'שמירת המוצרים נכשלה. נסה שוב בעוד רגע.'
        : /quota|מכסה|429/i.test(m) ? m : 'הבוט לא הצליח להשלים: ' + (m || 'שגיאה לא ידועה') + '. נסה שוב בעוד רגע.', true);
    } finally { button.disabled = false; }
  });
})();
