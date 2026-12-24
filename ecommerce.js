/* NovaBuild AI ecommerce dashboard. Requires supabase-auth.js and the signed-in user's Supabase session. */
(() => {
  const $ = id => document.getElementById(id);
  const auth = () => window.NovaBuildAuth;
  let store = null, products = [], orders = [], orderItems = [], coupons = [], loading = false, catalogLoaded = false;
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const currencyMark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = (amount, currency = store?.currency || 'ILS') => currencyMark(currency) + Number(amount || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const dateText = value => { try { return new Date(value).toLocaleDateString('he-IL'); } catch (_) { return '—'; } };
  const statusText = status => ({draft:'טיוטה',published:'מפורסמת',paused:'מושהית',pending:'ממתינה',confirmed:'אושרה',processing:'בטיפול',shipped:'נשלחה',completed:'הושלמה',cancelled:'בוטלה',refunded:'הוחזרה',unpaid:'לא שולמה',paid:'שולמה',failed:'נכשלה'}[status] || status || '—');
  const setStatus = (id, message, error = false) => { const node=$(id); if(node){node.textContent=message||'';node.dataset.kind=error?'error':'info';} };
  function resetProductForm() {
    productFormVersion++;
    $('productForm')?.reset();
    if ($('productId')) $('productId').value = '';
    if ($('productStock')) $('productStock').value = '0';
    if ($('productActive')) $('productActive').checked = true;
    if ($('productType')) $('productType').value = 'physical';
    setStatus('productUploadStatus','');
    renderProductPhotos();
    if ($('saveProductButton')) $('saveProductButton').textContent = 'שמור מוצר';
    $('productForm')?.classList.add('hidden');
    setStatus('productFormStatus','');
  }

  // Variants: "S, M, L" or "מידה 56=650" (an option with its own price). Attributes: one "name: value" per line.
  const parseVariants = text => String(text || '').split(',').map(x => x.trim()).filter(Boolean).slice(0,30).map(x => {
    const m = x.match(/^(.+?)\s*=\s*([0-9]+(?:\.[0-9]{1,2})?)$/); return m ? { name: m[1].trim(), price: Number(m[2]) } : { name: x };
  });
  const variantsText = list => (Array.isArray(list) ? list : []).map(v => typeof v === 'string' ? v : (v?.name ? v.name + (v.price != null ? '=' + v.price : '') : '')).filter(Boolean).join(', ');
  const parseAttributes = text => { const o = {}; String(text || '').split('\n').forEach(line => { const i = line.indexOf(':'); if (i > 0) { const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim(); if (k && v) o[k] = v; } }); return o; };
  const attributesText = obj => Object.entries(obj && typeof obj === 'object' ? obj : {}).map(([k, v]) => k + ': ' + v).join('\n');
  const validImageUrl = value => /^https:\/\//i.test(value) && value.length <= 2000;
  const parseImages = text => [...new Set(String(text || '').split(/\s+/).map(x => x.trim()).filter(validImageUrl))].slice(0,12);
  const photoList = () => [...new Set([$('productImage')?.value.trim(), ...parseImages($('productImages')?.value)].filter(v => v && validImageUrl(v)))];
  let uploadBusy = false, productFormVersion = 0;
  function renderProductPhotos() {
    const host = $('productPhotoPreview'); if (!host) return;
    const urls = photoList();
    host.innerHTML = urls.map((url,i) => '<figure><img src="' + escapeHtml(url) + '" alt="תמונת מוצר ' + (i+1) +
      '" loading="lazy" decoding="async" referrerpolicy="no-referrer"><figcaption>' + (!i ? '<span>תמונה ראשית</span>' :
      '<button type="button" class="secondary" data-photo-main="' + i + '">קבע כראשית</button>') +
      '<button type="button" class="secondary" data-photo-remove="' + i + '" aria-label="הסר תמונה ' + (i+1) + '">הסר</button></figcaption></figure>').join('');
  }
  function setPhotoList(urls) {
    $('productImage').value = urls[0] || '';
    $('productImages').value = urls.slice(1,13).join('\n');
    renderProductPhotos();
  }
  $('productPhotoPreview')?.addEventListener('click', event => {
    if (uploadBusy) return;
    const change = event.target.closest('[data-photo-main],[data-photo-remove]');
    if (!change) return;
    const urls = photoList(), index = Number(change.dataset.photoMain ?? change.dataset.photoRemove);
    if (!Number.isInteger(index) || index < 0 || index >= urls.length) return;
    const [url] = urls.splice(index,1);
    if (change.dataset.photoMain !== undefined) urls.unshift(url);
    setPhotoList(urls);
    setStatus('productUploadStatus','לחצו על שמירת המוצר כדי לשמור את השינוי.');
  });
  for (const id of ['productImage','productImages']) $(id)?.addEventListener('input',renderProductPhotos);

  // Keep the original for already compatible photos; convert larger or HEIC photos on-device.
  // Storage allows only JPEG/PNG/WebP, up to 5 MiB. Do not send the original HEIC to a third party.
  const PRODUCT_PHOTO_LIMIT=5*1024*1024, PRODUCT_PHOTO_SOURCE_LIMIT=40*1024*1024;
  const PRODUCT_PHOTO_TYPES=Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'});
  async function prepareProductPhoto(file) {
    const type=(file.type||'').toLowerCase();
    const extension=(file.name||'').split('.').pop().toLowerCase();
    const heic=/^image\/hei[cf](?:-sequence)?$/.test(type) || ((!type || type==='application/octet-stream') && /^(heic|heif)$/.test(extension));
    const unknownRaster=(!type || type==='application/octet-stream') && /^(jpe?g|png|webp)$/.test(extension);
    const supported=Object.hasOwn(PRODUCT_PHOTO_TYPES,type);
    if (!file.size || (!supported && !heic && !unknownRaster)) throw new Error('photo-format');
    if (file.size>PRODUCT_PHOTO_SOURCE_LIMIT) throw new Error('photo-size');
    if (supported && file.size<=PRODUCT_PHOTO_LIMIT) return {blob:file,type,ext:PRODUCT_PHOTO_TYPES[type],converted:false};
    const url=URL.createObjectURL(file);
    let canvas;
    try {
      const img=await new Promise((resolve,reject)=>{
        const image=new Image();
        image.onload=()=>resolve(image);
        image.onerror=()=>reject(new Error(heic?'photo-heic':'photo-decode'));
        image.src=url;
      });
      const width=img.naturalWidth,height=img.naturalHeight;
      if (!width || !height || width*height>64e6) throw new Error('photo-size');
      // Preserve transparent backgrounds when converting PNG/WebP photos.
      const target=(type==='image/png'||type==='image/webp'||unknownRaster&&/^(png|webp)$/.test(extension))?'image/webp':'image/jpeg';
      canvas=document.createElement('canvas');
      const context=canvas.getContext('2d');
      if (!context) throw new Error('photo-decode');
      for (const [edge,quality] of [[2400,0.9],[2000,0.85],[1600,0.8],[1200,0.75]]) {
        const scale=Math.min(1,edge/Math.max(width,height));
        canvas.width=Math.max(1,Math.round(width*scale));
        canvas.height=Math.max(1,Math.round(height*scale));
        context.drawImage(img,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,target,quality));
        if (blob?.size && blob.size<=PRODUCT_PHOTO_LIMIT && Object.hasOwn(PRODUCT_PHOTO_TYPES,blob.type)) {
          return {blob,type:blob.type,ext:PRODUCT_PHOTO_TYPES[blob.type],converted:true};
        }
      }
      throw new Error('photo-size');
    } finally {
      URL.revokeObjectURL(url);
      if(canvas){canvas.width=0;canvas.height=0;}
    }
  }
  // Use the media bucket's actual formats and size limit. Its URLs are public for storefront images.
  async function uploadProductImages(files) {
    const c = auth()?.getClient?.(), u = auth()?.getCurrentUser?.();
    if (!c || !u) { setStatus('productUploadStatus','צריך להתחבר כדי להעלות תמונות.',true); return; }
    if (uploadBusy || $('saveProductButton')?.disabled || !files.length) return;
    const version = productFormVersion;
    const current = () => version === productFormVersion && auth()?.getCurrentUser?.()?.id === u.id;
    const room = 13 - photoList().length;
    if (!room) { setStatus('productUploadStatus','אפשר לשמור תמונה ראשית ו-12 תמונות גלריה. הסירו תמונה לפני העלאה.',true); return; }
    const input = $('productUpload'), save = $('saveProductButton');
    const urls = [];
    let rejected = 0, failed = 0, converted = 0, heicFailed = 0, tooLarge = 0;
    uploadBusy=true; input.disabled=true; save.disabled=true;
    try {
      const bucket = c.storage.from('media');
      for (const f of files) {
        if (!current()) break;
        if (urls.length >= room) { rejected++; continue; }
        setStatus('productUploadStatus','מכין תמונה: ' + f.name + '…');
        let photo;
        try { photo=await prepareProductPhoto(f); }
        catch (error) {
          rejected++;
          if(error.message==='photo-heic') heicFailed++;
          if(error.message==='photo-size') tooLarge++;
          continue;
        }
        if (!current()) break; // The owner or edited product may have changed during decoding.
        setStatus('productUploadStatus','מעלה: ' + f.name + '…');
        try {
          const path = u.id + '/product-' + crypto.randomUUID() + '.' + photo.ext;
          const { error } = await bucket.upload(path,photo.blob,{contentType:photo.type,upsert:false,cacheControl:'31536000'});
          if (error) throw error;
          const url = bucket.getPublicUrl(path).data?.publicUrl;
          if (!url || !validImageUrl(url)) throw new Error('invalid-public-url');
          urls.push(url);
          if(photo.converted) converted++;
        } catch (_) { failed++; }
      }
      if (!current()) return;
      if (urls.length) setPhotoList([...new Set([...photoList(),...urls])]);
      const summary = [
        urls.length ? 'הועלו ' + urls.length + ' תמונות. לחצו על שמירת המוצר.' : '',
        converted ? converted + ' הותאמו אוטומטית לתצוגה בחנות.' : '',
        rejected ? rejected + ' לא נוספו: בדקו שקובץ התמונה תקין ושיש מקום בגלריה.' : '',
        heicFailed ? 'הדפדפן לא קורא HEIC. נסו Safari עדכני באייפון או ייצאו את התמונה כ-JPG.' : '',
        tooLarge ? 'תמונה גדולה מדי גם לאחר התאמה או חורגת מ-40 MB לקובץ מקור. נסו תמונה קטנה יותר.' : '',
        failed ? failed + ' לא הועלו. נסו שוב.' : ''
      ].filter(Boolean).join(' ');
      setStatus('productUploadStatus',summary,Boolean(rejected || failed));
    } finally {
      uploadBusy=false; input.disabled=false; save.disabled=false;
    }
  }
  $('productUpload')?.addEventListener('change', e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    void uploadProductImages(files);
  });

  // The product details box suggests the fields that matter for this kind of store (the owner fills real values).
  const ATTR_HINT = {
    jewelry: 'חומר: זהב 14K\nמשקל: \nמידות: \nאחריות: ', fashion: 'הרכב בד: \nהוראות כביסה: \nמידות הדוגמנית: ',
    food: 'רכיבים: \nאלרגנים: \nמשקל / נפח: \nכשרות: \nתנאי אחסון: ', home: 'מידות: \nחומר: \nמשקל: \nהוראות טיפול: ',
    electronics: 'דגם: \nמפרט: \nתאימות: \nאחריות: ', beauty: 'רכיבים: \nנפח: \nאופן שימוש: \nסוג עור: ',
    sports: 'מידות: \nחומר: \nמשקל: ', pets: 'מתאים ל: \nמידות: \nרכיבים: ', kids: 'גיל מומלץ: \nחומר: \nתקן בטיחות: ',
    auto: 'מתאים לדגמים: \nחומר: \nאחריות: ', special: 'מה מיוחד בו: \nמידות: ', custom: 'פרט: ערך'
  };
  function applyAttrHint() { const t = $('productAttributes'); if (t) t.placeholder = ATTR_HINT[store?.category || $('storeCategorySelect')?.value] || 'חומר: \nמידות: \nאחריות: '; }
  $('storeCategorySelect')?.addEventListener('change', applyAttrHint);
  let storeStage = 'build', linkCheck = 0, stageChosen = false;
  const stagePanels = { storeAiPanel: 'build', storeCatalogPanel: 'products', storeSettingsPanel: 'publish', storeCouponsPanel: 'manage', storeOrdersPanel: 'manage', storeAiEditor: 'publish', storeDesign: 'publish', storeStatsPanel: 'manage' };
  function showStoreStage(stage, moveFocus = false) {
    if (!['build','products','publish','manage'].includes(stage)) return;
    if (moveFocus) stageChosen = true;
    storeStage = stage;
    $('view-store')?.querySelectorAll?.('[data-store-stage]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.storeStage === stage)));
    Object.entries(stagePanels).forEach(([id, owner]) => { if ($(id)) $(id).hidden = stage !== owner; });
    const share = $('storeSharePanel');
    if (share) share.hidden = stage !== 'publish';
    if (moveFocus) {
      const target = $(({build:'storeAiHeading',products:'storeCatalogTitle',publish:'storeShareHeading',manage:'storeOrdersHeading'})[stage]);
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
    }
  }
  function renderStore() {
    if (!store) return;
    $('storeNameInput').value = store.name || '';
    $('storeDescriptionInput').value = store.description || '';
    $('storeCurrencySelect').value = store.currency || 'ILS';
    $('storeShippingFee').value = Number(store.shipping_fee || 0);
    $('storeFreeShipping').value = Number(store.free_shipping_threshold || 0);
    $('storeReturnPolicy').value = store.return_policy || '';
    if ($('storeCategorySelect')) $('storeCategorySelect').value = store.category || '';
    if ($('storeWhatsapp')) $('storeWhatsapp').value = /^972\d+$/.test(store.whatsapp || '') ? '0' + store.whatsapp.slice(3) : (store.whatsapp || '');
    applyAttrHint();
    const badge = $('storeStatusBadge');
    if (badge) { badge.textContent = statusText(store.status); badge.className = 'tag ' + (store.status === 'published' ? 'green-tag' : ''); }
    if ($('toggleStorePublish')) $('toggleStorePublish').textContent = store.status === 'published' ? 'העבר לטיוטה' : 'פרסם חנות';
    if ($('storePublicLink')) {
      const host = $('storePublicLink'); host.replaceChildren();
      const download = document.createElement('button');
      download.type = 'button'; download.className = 'secondary ecommerce-download'; download.id = 'downloadStoreFile';
      download.textContent = 'הורד את החנות כקובץ אתר';
      const preview = document.createElement('a');
      preview.href = '/storefront?preview=owner&slug=' + encodeURIComponent(store.slug);
      preview.rel = 'noopener noreferrer'; preview.target = '_blank';
      preview.className = 'ecommerce-shop-link'; preview.textContent = 'תצוגה מקדימה פרטית ↗';
      host.append(preview);
      if (store.status !== 'published') {
        const note = document.createElement('span');
        note.textContent = 'החנות עדיין טיוטה. הפעילו מוצר עם מחיר ומלאי, ואז לחצו על ״פרסם חנות״ כדי לקבל קישור לשיתוף.';
        host.append(note);
        return;
      }
      const shopUrl = location.origin + '/shop/' + encodeURIComponent(store.slug);
      const result = document.createElement('span');
      result.setAttribute('aria-live', 'polite');
      result.className = 'store-link-result';
      host.append(result);
      async function verifyLink() {
        const check = ++linkCheck;
        result.textContent = 'בודקים שהקישור נפתח גם ללקוחות…';
        try {
          const response = await fetch(shopUrl, { method: 'HEAD', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
          const state = response.headers.get('X-Nova-Public-Store');
          if (state === 'catalog-empty') throw new Error('catalog-empty');
          if (!response.ok || state !== 'ready') throw new Error('not-ready');
          if (check !== linkCheck || !host.contains(result)) return;
          const link = document.createElement('a');
          link.href = shopUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = 'פתיחת החנות הציבורית ↗'; link.className = 'ecommerce-shop-link';
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button'; copyBtn.className = 'secondary ecommerce-copy-link'; copyBtn.textContent = 'העתק קישור לחנות';
          copyBtn.addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(shopUrl); copyBtn.textContent = 'הקישור הועתק ✓'; }
            catch (_) { window.prompt('העתק את הקישור:', shopUrl); }
            setTimeout(() => { copyBtn.textContent = 'העתק קישור לחנות'; }, 2500);
          });
          result.replaceChildren(link, copyBtn, download);
        } catch (error) {
          if (check !== linkCheck || !host.contains(result)) return;
          result.textContent = error?.message === 'catalog-empty'
            ? 'אין כרגע מוצרים פעילים שמופיעים ללקוחות. הפעילו מוצר בקטלוג ובדקו שוב.'
            : 'מצב הפרסום נשמר, אבל עדיין לא הצלחנו לוודא שהקישור פתוח ללקוחות.';
          const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary';
          retry.textContent = 'בדקו שוב'; retry.addEventListener('click', verifyLink); result.append(retry);
        }
      }
      void verifyLink();
    }
  }
  const canOrder = p => Boolean(p.is_active) && Number(p.price) > 0 && Number(p.stock) >= 1;
  const draftIssues = p => [
    !(Number(p.price) > 0) && 'מחיר',
    !(Number(p.stock) >= 1) && 'מלאי',
    !String(p.image_url || '').trim() && !(Array.isArray(p.images) && p.images.some(Boolean)) && 'תמונה',
    !String(p.description || '').trim() && 'תיאור'
  ].filter(Boolean);
  function renderCatalogReadiness() {
    const button = $('toggleStorePublish');
    if (button) button.disabled = !store || (!catalogLoaded && store.status !== 'published');
    const note = $('storeCatalogReadiness');
    if (!note) return;
    if (!catalogLoaded) { note.textContent = ''; return; }
    const drafts = products.filter(p => !p.is_active).length;
    const orderable = products.filter(canOrder).length;
    note.textContent = products.length
      ? 'טיוטות מוסתרות: ' + drafts + ' · זמינים להזמנה: ' + orderable + '. ' +
        (orderable ? 'בדקו את התמונה והתיאור לפני שיתוף החנות.' : 'ערכו מוצר אחד, מלאו מחיר ומלאי וסמנו אותו כפעיל לפני הפרסום.')
      : 'כדי לפרסם צריך לפחות מוצר פעיל אחד עם מחיר ומלאי.';
  }
  function renderProducts() {
    const tbody = $('productRows');
    if (!tbody) return;
    if (!products.length) { tbody.innerHTML = '<tr><td colspan="5">עדיין אין מוצרים. לחץ על „הוסף מוצר” כדי להתחיל.</td></tr>'; return; }
    tbody.innerHTML = products.map(p => '<tr><td><div class="ecommerce-product-cell">'+(p.image_url?'<img class="ecommerce-thumb" src="'+escapeHtml(p.image_url)+'" alt="" loading="lazy">':'<span class="ecommerce-thumb ecommerce-no-thumb">◇</span>')+'<div><strong>'+escapeHtml(p.name)+'</strong><small>'+escapeHtml(p.category||'ללא קטגוריה')+(p.sku?' · '+escapeHtml(p.sku):'')+'</small></div></div></td><td>'+(p.sale_price!=null&&Number(p.sale_price)<Number(p.price)?'<s>'+money(p.price,p.currency)+'</s> '+money(p.sale_price,p.currency):money(p.price,p.currency))+'</td><td>'+Number(p.stock||0)+'</td><td><span class="tag '+(p.is_active?'green-tag':'')+'">'+(p.is_active?(canOrder(p)?'זמין להזמנה':'פעיל · לא זמין להזמנה'):'טיוטה מוסתרת')+'</span>'+(!p.is_active&&draftIssues(p).length?'<small>להשלים: '+draftIssues(p).join(', ')+'</small>':'')+'</td><td><div class="ecommerce-row-actions"><button type="button" class="secondary" data-product-edit="'+escapeHtml(p.id)+'">ערוך</button><button type="button" class="secondary ecommerce-delete" data-product-delete="'+escapeHtml(p.id)+'">מחק</button></div></td></tr>').join('');
  }
  function renderCoupons() {
    const tbody = $('couponRows');
    if (!tbody) return;
    if (!coupons.length) { tbody.innerHTML = '<tr><td colspan="5">אין קופונים. צור קופון חדש בטופס למעלה.</td></tr>'; return; }
    tbody.innerHTML = coupons.map(coupon => {
      const discount = coupon.discount_type === 'percent' ? Number(coupon.discount_value)+'%' : money(coupon.discount_value,store?.currency);
      const limit = coupon.max_uses == null ? 'ללא הגבלה' : Number(coupon.used_count)+' / '+Number(coupon.max_uses);
      return '<tr><td><strong>'+escapeHtml(coupon.code)+'</strong><small>מינימום: '+money(coupon.minimum_subtotal,store?.currency)+'</small></td><td>'+discount+'</td><td>'+limit+'</td><td><span class="tag '+(coupon.is_active?'green-tag':'')+'">'+(coupon.is_active?'פעיל':'מושהה')+'</span></td><td><div class="ecommerce-row-actions"><button type="button" class="secondary" data-coupon-toggle="'+escapeHtml(coupon.id)+'">'+(coupon.is_active?'השהה':'הפעל')+'</button><button type="button" class="secondary ecommerce-delete" data-coupon-delete="'+escapeHtml(coupon.id)+'">מחק</button></div></td></tr>';
    }).join('');
  }
  function renderOrders() {
    const tbody = $('orderRows');
    if (!tbody) return;
    if (!orders.length) { tbody.innerHTML = '<tr><td colspan="6">אין הזמנות עדיין. כשלקוח ישלח הזמנה מהחנות הציבורית היא תופיע כאן.</td></tr>'; return; }
    const options = ['pending','confirmed','processing','shipped','completed','cancelled','refunded'];
    tbody.innerHTML = orders.map(o => {
      const items = orderItems.filter(item => item.order_id === o.id);
      const detail = items.map(item => item.product_name+(item.variant?' ('+item.variant+')':'')+' × '+item.quantity).join(' · ');
      const address = String(o.shipping_address?.text || '').trim(), note = String(o.customer_note || '').trim();
      const contact = [o.customer_phone, o.customer_email].filter(Boolean).join(' · ');
      return '<tr><td data-label="מספר"><strong>'+escapeHtml(o.order_number)+'</strong><small>'+escapeHtml(detail)+'</small>'+(o.coupon_code?'<small>קופון: '+escapeHtml(o.coupon_code)+'</small>':'')+'</td><td data-label="לקוח">'+escapeHtml(o.customer_name)+'<small>'+escapeHtml(contact)+'</small>'+(address?'<small>כתובת: '+escapeHtml(address)+'</small>':'')+(note?'<small>הערה: '+escapeHtml(note)+'</small>':'')+'</td><td data-label="סכום">'+money(o.total,o.currency)+'</td><td data-label="תשלום"><span class="tag">'+escapeHtml(statusText(o.payment_status))+'</span></td><td data-label="סטטוס"><select class="ecommerce-order-status" data-order-status="'+escapeHtml(o.id)+'" aria-label="סטטוס הזמנה">'+options.map(s=>'<option value="'+s+'" '+(o.status===s?'selected':'')+'>'+statusText(s)+'</option>').join('')+'</select></td><td data-label="נוצרה">'+dateText(o.created_at)+'</td></tr>';
    }).join('');
  }
  async function loadDashboard() {
    if (loading) return;
    if (!auth()?.isConfigured?.() || !auth()?.getCurrentUser?.()) {
      catalogLoaded = false; store = null; products = []; renderCatalogReadiness();
      ++linkCheck;
      $('storePublicLink')?.replaceChildren('התחברו כדי לראות את מצב החנות ואת הקישור.');
      if ($('storeStatusBadge')) $('storeStatusBadge').textContent = 'לא מחובר';
      setStatus('productListStatus','כדי לנהל מוצרים והזמנות צריך להתחבר לחשבון NovaBlink.',true);
      $('productRows').innerHTML = '<tr><td colspan="5">התחבר לחשבון כדי לטעון מוצרים.</td></tr>';
      $('orderRows').innerHTML = '<tr><td colspan="6">התחבר לחשבון כדי לטעון הזמנות.</td></tr>';
      return;
    }
    loading = true; catalogLoaded = false; renderCatalogReadiness();
    setStatus('productListStatus','טוען נתונים שמורים…');
    try {
      const result = await auth().listEcommerceProducts();
      store = result.store; products = result.products || []; catalogLoaded = true;
      renderStore(); renderProducts(); renderCatalogReadiness();
      setStatus('productListStatus',products.length+' מוצרים בקטלוג.');
      // Returning owners land on their next actionable step, not the creation form.
      if (!$('view-store').dataset.stageInitialized) {
        $('view-store').dataset.stageInitialized = 'true';
        if (!stageChosen) showStoreStage(store?.status === 'published' ? 'publish' : products.length ? 'products' : storeStage);
      }
      const [orderResult, couponResult] = await Promise.allSettled([
        Promise.resolve().then(() => auth().listEcommerceOrders()),
        Promise.resolve().then(() => auth().listEcommerceCoupons())
      ]);
      if (orderResult.status === 'fulfilled') {
        orders = orderResult.value.orders || []; orderItems = orderResult.value.items || [];
        renderOrders(); setStatus('orderListStatus',orders.length+' הזמנות שמורות.');
      } else {
        $('orderRows').innerHTML = '<tr><td colspan="6">לא הצלחנו לטעון הזמנות.</td></tr>';
        setStatus('orderListStatus','לא הצלחנו לטעון הזמנות.',true);
      }
      if (couponResult.status === 'fulfilled') {
        coupons = couponResult.value || []; renderCoupons(); setStatus('couponStatus','');
      } else {
        $('couponRows').innerHTML = '<tr><td colspan="5">לא הצלחנו לטעון קופונים.</td></tr>';
        setStatus('couponStatus','לא הצלחנו לטעון קופונים.',true);
      }
    } catch (error) {
      catalogLoaded = false; renderCatalogReadiness(); ++linkCheck;
      $('storePublicLink')?.replaceChildren('לא הצלחנו לטעון את החנות. נסו לפתוח שוב את אזור החנות.');
      if ($('storeStatusBadge')) $('storeStatusBadge').textContent = 'לא זמין כרגע';
      setStatus('productListStatus',error?.message || 'טעינת החנות נכשלה.',true);
      $('productRows').innerHTML = '<tr><td colspan="5">לא הצלחנו לטעון את המוצרים.</td></tr>';
      setStatus('orderListStatus','לא הצלחנו לטעון הזמנות.',true);
    } finally { loading = false; }
  }
  // Builds one self-contained HTML file of the public store. It stays live: products, stock and orders
  // still come from NovaBuild through the public (publishable) key and the secure order function.
  async function downloadStoreFile(button) {
    if (!store?.slug) return;
    button.disabled = true; setStatus('storePublishStatus','מכין את קובץ החנות…');
    try {
      const get = async path => { const r = await fetch(path + '?dl=' + Date.now(), {cache:'no-store'}); if (!r.ok) throw new Error(path); return r.text(); };
      const [html, css, js] = await Promise.all([get('storefront.html'), get('storefront.css'), get('storefront.js')]);
      const cfg = window.NOVABUILD_CONFIG || {};
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('config');
      const safeJs = code => code.replace(/<\/script/gi, '<\\/script');
      const boot = 'window.NOVABUILD_CONFIG=' + JSON.stringify({supabaseUrl:cfg.supabaseUrl, supabaseAnonKey:cfg.supabaseAnonKey}) + ';window.NB_STORE_SLUG=' + JSON.stringify(store.slug) + ';';
      let out = html
        .replace(/<link rel="stylesheet" href="storefront\.css[^"]*">/, () => '<style>\n' + css.replace(/<\/style/gi, '') + '\n</style>')
        .replace(/<script src="config\.js[^"]*"><\/script>/, () => '<script>' + boot + '</script>')
        .replace(/<script src="storefront\.js[^"]*"><\/script>/, () => '<script>\n' + safeJs(js) + '\n</script>')
        .replace('<a class="sf-brand" href="/">', () => '<a class="sf-brand" href="' + escapeHtml(location.origin) + '/" target="_blank" rel="noopener">')
        .replace(/<title>[^<]*<\/title>/, () => '<title>' + escapeHtml(store.name || 'חנות אונליין') + '</title>');
      if (/storefront\.(css|js)|config\.js/.test(out.replace(/storefront\.html/g, ''))) throw new Error('inline');
      const blob = new Blob([out], {type:'text/html;charset=utf-8'});
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = store.slug + '.html'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus('storePublishStatus', store.status === 'published'
        ? 'קובץ החנות הורד. אפשר להעלות אותו לכל אחסון אתרים — המוצרים, המלאי וההזמנות ממשיכים להגיע ל-NovaBlink.'
        : 'קובץ החנות הורד, אבל החנות עדיין בטיוטה. סמן אותה כמפורסמת כדי שלקוחות יראו מוצרים ויוכלו להזמין.');
    } catch (_) { setStatus('storePublishStatus','לא הצלחנו להכין את קובץ החנות. נסה שוב.',true); }
    finally { button.disabled = false; }
  }
  document.addEventListener('click', event => { const b = event.target.closest('#downloadStoreFile'); if (b) downloadStoreFile(b); });
  $('addProduct')?.addEventListener('click', () => {
    resetProductForm();
    $('productForm')?.classList.remove('hidden');
    $('productName')?.focus();
  });
  $('cancelProductEdit')?.addEventListener('click', resetProductForm);
  $('productForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    if (uploadBusy) return;
    const button = $('saveProductButton');
    button.disabled = true;
    setStatus('productFormStatus','שומר מוצר…');
    try {
      const payload = {
        id: $('productId').value || undefined, name: $('productName').value,
        price: $('productPrice').value, category: $('productCategory').value,
        stock: $('productStock').value, sku: $('productSku').value,
        image_url: $('productImage').value, description: $('productDescription').value,
        variants: parseVariants($('productVariants').value),
        sale_price: $('productSalePrice').value, brand: $('productBrand').value, product_type: $('productType').value,
        images: parseImages($('productImages').value), attributes: parseAttributes($('productAttributes').value),
        tags: $('productTags').value.split(',').map(x => x.trim()).filter(Boolean),
        is_featured: $('productFeatured').checked, is_active: $('productActive').checked
      };
      if (payload.sale_price !== '' && Number(payload.sale_price) >= Number(payload.price)) throw new Error('מחיר המבצע צריך להיות נמוך מהמחיר הרגיל.');
      if (payload.is_active && !(Number(payload.price) > 0)) throw new Error('אי אפשר להפעיל מוצר בלי מחיר. הזן מחיר גדול מ-0 או השאר את המוצר מוסתר.');
      await auth().saveEcommerceProduct(payload);
      resetProductForm();
      await loadDashboard();
      setStatus('productListStatus','המוצר נשמר בהצלחה.');
    } catch (error) { setStatus('productFormStatus',error?.message || 'שמירת המוצר נכשלה.',true); }
    finally { button.disabled = false; }
  });
  $('productRows')?.addEventListener('click', async event => {
    const edit = event.target.closest('[data-product-edit]');
    const remove = event.target.closest('[data-product-delete]');
    if (edit) {
      productFormVersion++; setStatus('productUploadStatus','');
      const p = products.find(item => item.id === edit.dataset.productEdit);
      if (!p) return;
      $('productId').value=p.id; $('productName').value=p.name||''; $('productPrice').value=p.price;
      $('productCategory').value=p.category||''; $('productStock').value=p.stock??0; $('productSku').value=p.sku||'';
      $('productImage').value=p.image_url||''; $('productDescription').value=p.description||'';
      $('productVariants').value=variantsText(p.variants);
      $('productSalePrice').value=p.sale_price ?? ''; $('productBrand').value=p.brand||''; $('productType').value=p.product_type||'physical';
      $('productImages').value=(Array.isArray(p.images)?p.images:[]).join('\n'); $('productTags').value=(Array.isArray(p.tags)?p.tags:[]).join(', '); $('productAttributes').value=attributesText(p.attributes);
      renderProductPhotos();
      $('productFeatured').checked=Boolean(p.is_featured); $('productActive').checked=Boolean(p.is_active);
      $('saveProductButton').textContent='עדכן מוצר'; $('productForm').classList.remove('hidden');
      $('productForm').scrollIntoView({behavior:'smooth',block:'center'}); $('productName').focus();
    } else if (remove) {
      const p = products.find(item => item.id === remove.dataset.productDelete);
      if (!p || !window.confirm('למחוק את המוצר „'+p.name+'”?')) return;
      remove.disabled = true;
      try { await auth().deleteEcommerceProduct(p.id); await loadDashboard(); }
      catch (error) { setStatus('productListStatus',error?.message||'מחיקת המוצר נכשלה.',true); }
      finally { remove.disabled = false; }
    }
  });
  $('storeSettingsForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const button=$('saveStoreSettings'); button.disabled=true;
    try {
      const shippingFee = Number($('storeShippingFee').value || 0);
      const freeThreshold = Number($('storeFreeShipping').value || 0);
      if (!Number.isFinite(shippingFee) || shippingFee < 0 || !Number.isFinite(freeThreshold) || freeThreshold < 0) throw new Error('עלות המשלוח וסף המשלוח החינמי חייבים להיות מספרים חיוביים או אפס.');
      store = await auth().updateEcommerceStore({
        name:$('storeNameInput').value, description:$('storeDescriptionInput').value, currency:$('storeCurrencySelect').value,
        shipping_fee:shippingFee, free_shipping_threshold:freeThreshold, return_policy:$('storeReturnPolicy').value, category:$('storeCategorySelect')?.value || '', whatsapp:$('storeWhatsapp')?.value || ''
      });
      renderStore(); setStatus('storeSettingsStatus','פרטי החנות נשמרו.');
    } catch(error) { setStatus('storeSettingsStatus',error?.message||'שמירת פרטי החנות נכשלה.',true); }
    finally { button.disabled=false; }
  });
  $('toggleStorePublish')?.addEventListener('click', async () => {
    const button=$('toggleStorePublish');
    if (!store) return;
    const next = store.status === 'published' ? 'draft' : 'published';
    if (next === 'published' && (!catalogLoaded || !products.some(canOrder))) {
      setStatus('storePublishStatus','לפני פרסום, בחרו בקטלוג מוצר אחד לפחות עם מחיר ומלאי וסמנו אותו כפעיל.',true);
      return;
    }
    if(next==='published'){
      const pages=store.content?.pages||{};
      if(!['privacy','terms','accessibility','contact','shipping','warranty'].every(k=>String(pages[k]||'').trim())||!String(store.return_policy||'').trim()){
        setStatus('storePublishStatus','לפני פרסום יש להשלים בעיצוב ותוכן את מסמכי הפרטיות, תנאים, נגישות, פרטי העסק, משלוח ואחריות ואת מדיניות ההחזרות בהגדרות החנות.',true);
        const legal=document.getElementById('storeDesign');if(legal){legal.open=true;legal.scrollIntoView?.({block:'start'});}return;
      }
      if(!confirm('האם בדקתם שהפרטים והמדיניות אמיתיים ותואמים את העסק ואת הדין החל, ושמותר לפרסם אותם?'))return;
    }
    button.disabled=true;
    try {
      store = await auth().updateEcommerceStore({status:next});
      renderStore();
      // Keep the home screen in sync: tracking card and "connected automatically" reflect the new status.
      window.dispatchEvent(new Event('novabuild:projects-changed'));
      setStatus('storePublishStatus',next==='published'?'מצב הפרסום נשמר. קישור לשיתוף יופיע אחרי בדיקת הגישה ללקוחות; סליקה עדיין לא פעילה.':'החנות הוחזרה לטיוטה.');
    } catch(error) { setStatus('storePublishStatus',error?.message||'עדכון מצב החנות נכשל.',true); }
    finally { button.disabled=false; }
  });
  $('couponForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const button=$('saveCouponButton'); button.disabled=true; setStatus('couponStatus','שומר קופון…');
    try {
      const payload = {
        code:$('couponCode').value, discount_type:$('couponType').value,
        discount_value:$('couponValue').value, minimum_subtotal:$('couponMin').value,
        max_uses:$('couponMax').value, expires_at:$('couponExpires').value || null, is_active:true
      };
      await auth().saveEcommerceCoupon(payload);
      $('couponForm').reset(); $('couponMin').value='0';
      coupons=await auth().listEcommerceCoupons(); renderCoupons();
      setStatus('couponStatus','הקופון נשמר.'); 
    } catch(error) { setStatus('couponStatus',error?.message||'שמירת הקופון נכשלה.',true); }
    finally { button.disabled=false; }
  });
  $('couponRows')?.addEventListener('click', async event => {
    const toggle=event.target.closest('[data-coupon-toggle]');
    const remove=event.target.closest('[data-coupon-delete]');
    if(toggle) {
      const coupon=coupons.find(item=>item.id===toggle.dataset.couponToggle); if(!coupon)return;
      toggle.disabled=true;
      try {
        await auth().saveEcommerceCoupon({...coupon,is_active:!coupon.is_active,expires_at:coupon.expires_at||null});
        coupons=await auth().listEcommerceCoupons(); renderCoupons(); setStatus('couponStatus','מצב הקופון עודכן.');
      } catch(error) { setStatus('couponStatus',error?.message||'עדכון הקופון נכשל.',true); }
      finally { toggle.disabled=false; }
    } else if(remove) {
      const coupon=coupons.find(item=>item.id===remove.dataset.couponDelete); if(!coupon||!window.confirm('למחוק את הקופון '+coupon.code+'?'))return;
      remove.disabled=true;
      try { await auth().deleteEcommerceCoupon(coupon.id); coupons=await auth().listEcommerceCoupons(); renderCoupons(); }
      catch(error) { setStatus('couponStatus',error?.message||'מחיקת הקופון נכשלה.',true); }
      finally { remove.disabled=false; }
    }
  });
  $('refreshOrders')?.addEventListener('click', async () => {
    try { const result=await auth().listEcommerceOrders(); store=result.store; orders=result.orders||[]; orderItems=result.items||[]; renderOrders(); setStatus('orderListStatus',orders.length+' הזמנות שמורות.'); }
    catch(error) { setStatus('orderListStatus',error?.message||'רענון ההזמנות נכשל.',true); }
  });
  $('orderRows')?.addEventListener('change', async event => {
    const select=event.target.closest('[data-order-status]');
    if(!select) return;
    select.disabled=true;
    try { await auth().updateEcommerceOrderStatus(select.dataset.orderStatus,select.value); setStatus('orderListStatus',['cancelled','refunded'].includes(select.value)?'ההזמנה עודכנה והמלאי של המוצרים הוחזר לחנות.':'סטטוס ההזמנה עודכן.'); await loadDashboard(); }
    catch(error) { setStatus('orderListStatus',/reopened/i.test(String(error?.message))?'אי אפשר לפתוח מחדש הזמנה שבוטלה או הוחזרה. המלאי שלה כבר הוחזר לחנות.':(error?.message||'עדכון סטטוס נכשל.'),true); await loadDashboard(); }
    finally { select.disabled=false; }
  });
  $('view-store')?.addEventListener('click', event => {
    const button = event.target.closest('[data-store-stage]');
    if (button) showStoreStage(button.dataset.storeStage, true);
  });
  document.addEventListener('novabuild:store-stage', event => showStoreStage(event.detail?.stage, true));
  showStoreStage(storeStage);
  document.addEventListener('DOMContentLoaded', () => showStoreStage(storeStage), {once:true});
  document.addEventListener('click', event => {
    if (event.target.closest('[data-view="store"]')) setTimeout(loadDashboard, 40);
  });
  window.addEventListener('novabuild:auth-state', loadDashboard);
  if (auth()?.getCurrentUser?.()) loadDashboard();
})();
