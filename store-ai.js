/* NovaBuild AI: "בוט החנות" — builds the online store from a description, right inside the store screen.
   Uses the existing engines only:
   - generate-website (Supabase, Gemini with backups) in "Online store" mode → store copy + 4-8 products
   - /api/ai-image (Workers AI) → a product photo, saved to the owner's media folder (https URL)
   - NovaBuildAuth.updateEcommerceStore / saveEcommerceProduct → saved under the owner's RLS
   Products are saved INACTIVE with stock 0 and the store stays a draft: nothing is sold before the owner checks
   name, price and stock and publishes. Existing products are never changed or deleted. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeAiPanel')) return;
  const $ = id => document.getElementById(id);
  const auth = () => window.NovaBuildAuth;
  const MAX_PRODUCTS = 8, MAX_IMAGES = 6;

  const panel = document.createElement('div');
  panel.className = 'panel store-ai-panel';
  panel.id = 'storeAiPanel';
  panel.innerHTML =
    '<div class="section-heading"><div><h3>🤖 בוט החנות</h3>' +
    '<p class="muted">תאר מה החנות מוכרת. הבוט יבנה את החנות, יכתוב מוצרים, יצור להם תמונות וישמור הכול כאן.</p></div>' +
    '<span class="tag">AI</span></div>' +
    '<form id="storeAiForm" class="ecommerce-settings-form">' +
    '<label>שם החנות<input id="storeAiName" maxlength="120" placeholder="למשל: AVERA"></label>' +
    '<label>מה מוכרים? (קטגוריה מרכזית)<input id="storeAiCategory" maxlength="120" placeholder="למשל: תכשיטים"></label>' +
    '<label class="ecommerce-wide">תאר את החנות<textarea id="storeAiBrief" rows="4" maxlength="1500" required ' +
    'placeholder="למשל: חנות תכשיטים יוקרתית לנשים, שרשראות וטבעות זהב, מחירים 200–1500 ₪, משלוח לכל הארץ"></textarea></label>' +
    '<label class="ecommerce-check ecommerce-wide"><input id="storeAiImages" type="checkbox" checked> ליצור תמונה לכל מוצר (עד ' + MAX_IMAGES + ')</label>' +
    '<div class="ecommerce-settings-actions"><button class="primary" type="submit" id="storeAiGo">הפעל את בוט החנות</button></div>' +
    '</form>' +
    '<ol class="store-ai-steps" id="storeAiSteps" hidden></ol>' +
    '<p id="storeAiStatus" class="auth-message" role="status"></p>' +
    '<p class="fine-print">המוצרים נשמרים כטיוטות לא פעילות עם מלאי 0, והחנות נשארת בטיוטה. בדוק שם, מחיר ומלאי, הפעל את המוצרים ולחץ „סמן כמפורסמת”. ' +
    'מוצרים שכבר קיימים בקטלוג לא משתנים ולא נמחקים.</p>';
  const heading = view.querySelector('.page-heading');
  heading ? heading.after(panel) : view.prepend(panel);

  const setStatus = (msg, error = false) => { const s = $('storeAiStatus'); if (s) { s.textContent = msg; s.dataset.kind = error ? 'error' : 'info'; } };
  const steps = $('storeAiSteps');
  const step = (text, state = 'run') => {
    steps.hidden = false;
    const li = document.createElement('li'); li.dataset.state = state; li.textContent = text; steps.append(li);
    return { done: (t2) => { li.dataset.state = 'done'; if (t2) li.textContent = t2; }, fail: (t2) => { li.dataset.state = 'fail'; if (t2) li.textContent = t2; } };
  };
  const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  async function productImage(p, storeName, category) {
    const prompt = 'Luxury e-commerce product photo for an online store' + (category ? ' selling ' + category : '') + ' called ' + storeName + '. ' +
      (clean(p.imagePrompt, 400) || ('Product: ' + clean(p.name, 90) + '. ' + clean(p.description, 200))) +
      ' Single product, centered, soft studio light, dark elegant background with subtle gold accents, square composition.';
    const img = await auth().imageViaWorker(prompt);
    return auth().saveImageToMedia(img.imageBase64, img.mimeType, 'product');
  }

  $('storeAiForm').addEventListener('submit', async event => {
    event.preventDefault();
    const brief = $('storeAiBrief').value.trim();
    const name = $('storeAiName').value.trim();
    const category = $('storeAiCategory').value.trim();
    const wantImages = $('storeAiImages').checked;
    if (brief.length < 10) { setStatus('כתוב לפחות משפט אחד על מה שהחנות מוכרת.', true); return; }
    if (!auth()?.getCurrentUser?.()) { setStatus('צריך להתחבר לחשבון כדי להפעיל את בוט החנות.', true); return; }
    const button = $('storeAiGo'); button.disabled = true;
    steps.replaceChildren(); setStatus('');
    try {
      // 1. Store copy + products from the existing website engine (online-store mode).
      let s = step('כותב את החנות והמוצרים עם AI… (עד דקה)');
      const site = await auth().generateWebsiteWithAI({
        businessName: name || 'החנות שלי', siteType: 'Online store', siteStyle: 'luxury', conversionGoal: 'sales',
        brief: ('חנות אונליין' + (category ? ' של ' + category : '') + '. ' + brief).slice(0, 1800), contactUrl: ''
      });
      const products = (Array.isArray(site?.products) ? site.products : []).filter(p => clean(p?.name, 180)).slice(0, MAX_PRODUCTS);
      if (!products.length) { s.fail('ה-AI לא החזיר מוצרים. נסה לתאר בפירוט מה מוכרים.'); throw new Error('no-products'); }
      s.done('נכתבו ' + products.length + ' מוצרים');

      // 2. Store details (name/description only; currency, shipping and status stay as the owner set them).
      s = step('שומר את פרטי החנות…');
      const description = clean(site.subheadline || site.aboutText || brief, 2000);
      await auth().updateEcommerceStore({ name: clean(name || site.name || 'החנות שלי', 160), description });
      s.done('פרטי החנות נשמרו');

      // 3. Products, each with an optional AI photo. One failure never stops the rest.
      let saved = 0, withImage = 0;
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        s = step('מוצר ' + (i + 1) + '/' + products.length + ': ' + clean(p.name, 60) + (wantImages && i < MAX_IMAGES ? ' (יוצר תמונה…)' : ''));
        let image = '';
        if (wantImages && i < MAX_IMAGES) { try { image = await productImage(p, name || site.name || '', category); } catch (_) { image = ''; } }
        try {
          await auth().saveEcommerceProduct({
            name: clean(p.name, 180),
            description: ('טיוטת AI — בדוק מחיר, תיאור ומלאי לפני הפעלה. ' + clean(p.description, 4000)).slice(0, 5000),
            category: clean(p.category || category, 100),
            price: Number.isFinite(Number(p.price)) && Number(p.price) >= 0 ? Number(p.price) : 0,
            stock: 0, sku: '', image_url: image, variants: [], is_active: false, is_featured: p.featured === true
          });
          saved++; if (image) withImage++;
          s.done('✓ ' + clean(p.name, 60) + (image ? ' · עם תמונה' : wantImages && i < MAX_IMAGES ? ' · בלי תמונה (מנוע התמונות לא זמין)' : ''));
        } catch (e) { s.fail('✕ ' + clean(p.name, 60) + ': ' + (e?.message || 'שמירה נכשלה')); }
      }
      if (!saved) throw new Error('save');
      setStatus('הבוט סיים: נשמרו ' + saved + ' מוצרים' + (withImage ? ' (' + withImage + ' עם תמונה)' : '') +
        ' כטיוטות. גלול לקטלוג, בדוק מחיר ומלאי, סמן „מוצר פעיל” ואז „סמן כמפורסמת”.');
      document.querySelector('.nav-item[data-view="store"]')?.click(); // reloads the catalog (ecommerce.js)
      setTimeout(() => document.getElementById('productRows')?.closest('.panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 900);
    } catch (e) {
      const m = String(e?.message || '');
      setStatus(m === 'no-products' ? 'לא נוצרו מוצרים. נסה שוב עם תיאור מפורט יותר.'
        : m === 'save' ? 'שמירת המוצרים נכשלה. נסה שוב בעוד רגע.'
        : /quota|מכסה|429/i.test(m) ? m : 'הבוט לא הצליח להשלים: ' + (m || 'שגיאה לא ידועה') + '. נסה שוב בעוד רגע.', true);
    } finally { button.disabled = false; }
  });
})();
