/* NovaBuild AI: "בוט החנות" — builds the online store from a description, right inside the store screen.
   Uses the dedicated store-catalog Worker agent → store copy + as many products as the owner asks for (up to 60)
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
    '<label class="ecommerce-wide" style="order:1">מה תרצו למכור?<textarea id="storeAiBrief" rows="4" maxlength="1500" placeholder="למשל: חנות לתכשיטי כסף, בעיקר טבעות ושרשראות"></textarea></label>' +
    '<details class="store-build-options ecommerce-wide" style="order:2"><summary>אפשרויות נוספות</summary><div class="ecommerce-settings-form">' +
    '<label>קטגוריה מרכזית<input id="storeAiCategory" maxlength="120" placeholder="למשל: תכשיטים"></label>' +
    '<label>סוג החנות<select id="storeAiType"><option value="auto">זיהוי אוטומטי לפי התיאור</option><option value="jewelry">תכשיטים ואקססוריז</option><option value="fashion">אופנה וביגוד</option><option value="food">מזון ומשקאות</option><option value="home">בית וריהוט</option><option value="electronics">אלקטרוניקה וגאדג׳טים</option><option value="beauty">יופי וטיפוח</option><option value="sports">ספורט ופנאי</option><option value="pets">חיות מחמד</option><option value="kids">ילדים ותינוקות</option><option value="auto-vehicles">רכב ותחבורה</option><option value="special">מוצרים מיוחדים ומתנות</option><option value="custom">נישה אחרת</option></select></label>' +
    '<label>כמה מוצרים ליצור?<input id="storeAiCount" type="number" min="1" max="' + MAX_PRODUCTS + '" step="1" value="3" inputmode="numeric"></label>' +
    '<label class="ecommerce-check"><input id="storeAiNoBusiness" type="checkbox"> ללא עסק – בנייה ללא הפרופיל השמור</label><label class="ecommerce-check"><input id="storeAiImages" type="checkbox"> להוסיף תמונות AI להמחשה</label></div></details>' +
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
  // After a build the long form folds away; two clear actions remain, grouped in one bottom bar:
  // "בצע שינויים בקטלוג" reloads the catalog to edit, "בנה עוד מוצרים עם AI" reopens this form.
  if (review) review.textContent = '✎ בצע שינויים בקטלוג';
  // Land the owner on the catalog itself (reload products, then switch to the products step).
  const goToCatalog = () => { document.querySelector('.nav-item[data-view="store"]')?.click(); if (typeof CustomEvent === 'function' && document.dispatchEvent) document.dispatchEvent(new CustomEvent('novabuild:store-stage', { detail: { stage: 'products' } })); };
  review?.addEventListener('click', goToCatalog);
  const moreBtn = document.createElement('button');
  moreBtn.type = 'button'; moreBtn.className = 'secondary'; moreBtn.id = 'storeAiMore';
  moreBtn.textContent = '+ בנה עוד מוצרים עם AI'; moreBtn.hidden = true;
  const resultBar = document.createElement('div');
  resultBar.className = 'builder-actions store-ai-result';
  if (review) resultBar.append(review);
  resultBar.append(moreBtn);
  panel.append(resultBar);
  function unfoldForm() {
    const f = $('storeAiForm'); if (f) f.hidden = false;
    moreBtn.hidden = true; if (review) review.hidden = true;
    if (steps) { steps.hidden = true; steps.replaceChildren(); }
    setStatus('');
    const h = $('storeAiHeading'); if (h) h.textContent = 'בונים חנות';
    const brief = $('storeAiBrief'); if (brief) { brief.value = ''; brief.focus?.(); }
  }
  moreBtn.addEventListener('click', unfoldForm);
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

  // Dedicated commerce endpoint: server owns prompt and validation. No website-builder fallback.
  async function generateStoreCatalog(ctx, existing = []) {
    const c=auth()?.getClient?.(), session=c?await c.auth.getSession():null, token=session?.data?.session?.access_token||'';
    if(!token)throw new Error('צריך להתחבר כדי לבנות חנות.');
    const profile=ctx.noBusiness?null:await auth()?.getGenerationProfile?.().catch(()=>null);
    const response=await fetch('/api/store-catalog',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({ ...ctx,wanted:Math.min(10,ctx.wanted),existing,businessContext:profile&&!profile.onboarding_skipped?JSON.stringify(profile):''})});
    const body=await response.json().catch(()=>({}));
    if(!response.ok||!Array.isArray(body.store?.products))throw new Error(body.error||'מנוע החנויות לא זמין.');
    return {...body.store, model:body.model,provider:body.provider};
  }
  async function moreProducts(list,wanted,ctx) {
    const out=[...list], keys=new Set(out.map(p=>clean(p.name,180).toLocaleLowerCase()));
    for(let tries=0;out.length<wanted && tries<Math.ceil(wanted/10)+1;tries++){
      const batch=await generateStoreCatalog({...ctx,wanted:wanted-out.length},out.map(p=>p.name)).catch(()=>null);
      if(!batch?.products?.length)break;
      for(const p of batch.products){const key=clean(p.name,180).toLocaleLowerCase();if(!key||keys.has(key))continue;keys.add(key);out.push(p);if(out.length===wanted)break;}
    }
    return out;
  }

  $('storeAiForm').addEventListener('submit', async event => {
    event.preventDefault();
    const noBusiness=$('storeAiNoBusiness')?.checked===true||auth()?.isIndependentBuild?.()===true;
    const profile=noBusiness?null:await auth()?.getGenerationProfile?.().catch(()=>null);
    const p=profile&&!profile.onboarding_skipped?profile:{};
    const brief = $('storeAiBrief').value.trim() || [p.industry,p.description,p.services].filter(Boolean).join(' · ');
    const name = $('storeAiName').value.trim() || p.business_name || '';
    const category = $('storeAiCategory').value.trim() || p.industry || '';
    const wantImages = $('storeAiImages').checked;
    const wanted = Math.min(MAX_PRODUCTS, Math.max(1, Math.round(Number($('storeAiCount').value) || 3)));
    const chosen = $('storeAiType').value; const storeType = chosen === 'auto' ? detectType(name + ' ' + category + ' ' + brief) : chosen === 'auto-vehicles' ? 'auto' : chosen;
    if (brief.length < 10) { setStatus('כתוב לפחות משפט אחד על מה שהחנות מוכרת.', true); return; }
    if (!auth()?.getCurrentUser?.()) { setStatus('צריך להתחבר לחשבון כדי להפעיל את בוט החנות.', true); return; }
    const button = $('storeAiGo'); button.disabled = true;
    steps.replaceChildren(); setStatus('');
    if (review) review.hidden = true;
    moreBtn.hidden = true;
    const sf0 = $('storeAiForm'); if (sf0) sf0.hidden = false;
    const h0 = $('storeAiHeading'); if (h0) h0.textContent = 'בונים חנות';
    try {
      // 1. Dedicated server-side commerce bot with explicit product count, no website engine.
      let s = step('בוט החנויות מכין קטלוג…');
      let site;
      try { site=await generateStoreCatalog({name,category,brief,type:storeType,wanted,noBusiness}); }
      catch(e) {s.fail('יצירת הקטלוג נכשלה, ניתן לנסות שוב.');throw e;}
      let products = (Array.isArray(site?.products) ? site.products : []).filter(p => clean(p?.name, 180));
      if (products.length < wanted) {
        s.done(products.length ? 'נכתבו ' + products.length + ' מוצרים ראשונים' : 'החנות נכתבה; המוצרים נכתבים בשלב נפרד');
        s = step('כותב עוד ' + (wanted - products.length) + ' מוצרים…');
        products = await moreProducts(products, wanted, { name: name || site.name || '', category, brief, type: storeType, noBusiness });
      }
      products = products.slice(0, wanted);
      if (!products.length) { s.fail('ה-AI לא החזיר מוצרים. נסה לתאר בפירוט מה מוכרים.'); throw new Error('no-products'); }
      s.done('נכתבו ' + products.length + ' מוצרים' + (site.provider ? ' · '+site.provider : '') + (products.length < wanted ? ' (ה-AI החזיר פחות ממה שביקשת)' : ''));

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
      if(p.logo_url&&!storeTheme.logo_url)storeTheme.logo_url=p.logo_url;
      if (site.recipe && window.NovaBuildDesignSystem && !['style','mode','bg','surface','text','accent','font','recipe'].some(k=>storeTheme[k])) storeTheme.recipe=window.NovaBuildDesignSystem.normalize(site.recipe);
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
      // Clean result: fold the long form and show the two actions (edit catalog / build more).
      const sf = $('storeAiForm'); if (sf) sf.hidden = true;
      const hd = $('storeAiHeading'); if (hd) hd.textContent = '✓ טיוטת החנות מוכנה';
      if (review) review.hidden = false;
      moreBtn.hidden = false;
      goToCatalog(); // one less step: jump straight to the freshly built catalog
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
