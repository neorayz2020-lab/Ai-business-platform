/* NovaBuild AI ecommerce dashboard. Requires supabase-auth.js and the signed-in user's Supabase session. */
(() => {
  const $ = id => document.getElementById(id);
  const auth = () => window.NovaBuildAuth;
  let store = null, products = [], orders = [], orderItems = [], loading = false;
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const currencyMark = code => ({ILS:'₪',USD:'$',EUR:'€',GBP:'£'}[code] || code || '₪');
  const money = (amount, currency = store?.currency || 'ILS') => currencyMark(currency) + Number(amount || 0).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const dateText = value => { try { return new Date(value).toLocaleDateString('he-IL'); } catch (_) { return '—'; } };
  const statusText = status => ({draft:'טיוטה',published:'מפורסמת',paused:'מושהית',pending:'ממתינה',confirmed:'אושרה',processing:'בטיפול',shipped:'נשלחה',completed:'הושלמה',cancelled:'בוטלה',refunded:'הוחזרה',unpaid:'לא שולמה',paid:'שולמה',failed:'נכשלה'}[status] || status || '—');
  const setStatus = (id, message, error = false) => { const node=$(id); if(node){node.textContent=message||'';node.dataset.kind=error?'error':'info';} };
  function resetProductForm() {
    $('productForm')?.reset();
    if ($('productId')) $('productId').value = '';
    if ($('productStock')) $('productStock').value = '0';
    if ($('productActive')) $('productActive').checked = true;
    if ($('saveProductButton')) $('saveProductButton').textContent = 'שמור מוצר';
    $('productForm')?.classList.add('hidden');
    setStatus('productFormStatus','');
  }
  function renderStore() {
    if (!store) return;
    $('storeNameInput').value = store.name || '';
    $('storeDescriptionInput').value = store.description || '';
    $('storeCurrencySelect').value = store.currency || 'ILS';
    $('storeShippingFee').value = Number(store.shipping_fee || 0);
    $('storeFreeShipping').value = Number(store.free_shipping_threshold || 0);
    $('storeReturnPolicy').value = store.return_policy || '';
    const badge = $('storeStatusBadge');
    if (badge) { badge.textContent = statusText(store.status); badge.className = 'tag ' + (store.status === 'published' ? 'green-tag' : ''); }
    if ($('toggleStorePublish')) $('toggleStorePublish').textContent = store.status === 'published' ? 'העבר לטיוטה' : 'סמן כמפורסמת';
    if ($('storePublicLink')) {
      const host = $('storePublicLink'); host.replaceChildren();
      const link = document.createElement('a');
      link.href = location.origin + '/storefront.html?slug=' + encodeURIComponent(store.slug);
      link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'פתח תצוגת חנות';
      const note = document.createElement('span');
      note.textContent = store.status === 'published' ? ' · קטלוג ציבורי פעיל; תשלום מקוון עדיין לא זמין.' : ' · העבר למפורסמת כדי לאפשר ללקוחות לצפות בקטלוג.';
      host.append(link, note);
    }
  }
  function renderProducts() {
    const tbody = $('productRows');
    if (!tbody) return;
    if (!products.length) { tbody.innerHTML = '<tr><td colspan="5">עדיין אין מוצרים. לחץ על „הוסף מוצר” כדי להתחיל.</td></tr>'; return; }
    tbody.innerHTML = products.map(p => '<tr><td><div class="ecommerce-product-cell">'+(p.image_url?'<img class="ecommerce-thumb" src="'+escapeHtml(p.image_url)+'" alt="" loading="lazy">':'<span class="ecommerce-thumb ecommerce-no-thumb">◇</span>')+'<div><strong>'+escapeHtml(p.name)+'</strong><small>'+escapeHtml(p.category||'ללא קטגוריה')+(p.sku?' · '+escapeHtml(p.sku):'')+'</small></div></div></td><td>'+money(p.price,p.currency)+'</td><td>'+Number(p.stock||0)+'</td><td><span class="tag '+(p.is_active?'green-tag':'')+'">'+(p.is_active?'פעיל':'מוסתר')+'</span></td><td><div class="ecommerce-row-actions"><button type="button" class="secondary" data-product-edit="'+escapeHtml(p.id)+'">ערוך</button><button type="button" class="secondary ecommerce-delete" data-product-delete="'+escapeHtml(p.id)+'">מחק</button></div></td></tr>').join('');
  }
  function renderOrders() {
    const tbody = $('orderRows');
    if (!tbody) return;
    if (!orders.length) { tbody.innerHTML = '<tr><td colspan="6">אין הזמנות עדיין. תהליך הקנייה הציבורי והסליקה עדיין בבנייה.</td></tr>'; return; }
    const options = ['pending','confirmed','processing','shipped','completed','cancelled','refunded'];
    tbody.innerHTML = orders.map(o => {
      const items = orderItems.filter(item => item.order_id === o.id);
      const detail = items.map(item => item.product_name+' × '+item.quantity).join(' · ');
      return '<tr><td><strong>'+escapeHtml(o.order_number)+'</strong><small>'+escapeHtml(detail)+'</small></td><td>'+escapeHtml(o.customer_name)+'<small>'+escapeHtml(o.customer_phone||o.customer_email||'')+'</small></td><td>'+money(o.total,o.currency)+'</td><td><span class="tag">'+escapeHtml(statusText(o.payment_status))+'</span></td><td><select class="ecommerce-order-status" data-order-status="'+escapeHtml(o.id)+'" aria-label="סטטוס הזמנה">'+options.map(s=>'<option value="'+s+'" '+(o.status===s?'selected':'')+'>'+statusText(s)+'</option>').join('')+'</select></td><td>'+dateText(o.created_at)+'</td></tr>';
    }).join('');
  }
  async function loadDashboard() {
    if (loading) return;
    if (!auth()?.isConfigured?.() || !auth()?.getCurrentUser?.()) {
      setStatus('productListStatus','כדי לנהל מוצרים והזמנות צריך להתחבר לחשבון NovaBuild.',true);
      $('productRows').innerHTML = '<tr><td colspan="5">התחבר לחשבון כדי לטעון מוצרים.</td></tr>';
      $('orderRows').innerHTML = '<tr><td colspan="6">התחבר לחשבון כדי לטעון הזמנות.</td></tr>';
      return;
    }
    loading = true;
    setStatus('productListStatus','טוען נתונים שמורים…');
    try {
      const result = await auth().listEcommerceProducts();
      store = result.store; products = result.products || [];
      renderStore(); renderProducts();
      const orderResult = await auth().listEcommerceOrders();
      orders = orderResult.orders || []; orderItems = orderResult.items || [];
      renderOrders();
      setStatus('productListStatus',products.length+' מוצרים שמורים במסד הנתונים.');
      setStatus('orderListStatus',orders.length+' הזמנות שמורות.');
    } catch (error) {
      setStatus('productListStatus',error?.message || 'טעינת החנות נכשלה.',true);
      $('productRows').innerHTML = '<tr><td colspan="5">לא הצלחנו לטעון את המוצרים.</td></tr>';
      setStatus('orderListStatus','לא הצלחנו לטעון הזמנות.',true);
    } finally { loading = false; }
  }
  $('addProduct')?.addEventListener('click', () => {
    resetProductForm();
    $('productForm')?.classList.remove('hidden');
    $('productName')?.focus();
  });
  $('cancelProductEdit')?.addEventListener('click', resetProductForm);
  $('productForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('saveProductButton');
    button.disabled = true;
    setStatus('productFormStatus','שומר מוצר…');
    try {
      const payload = {
        id: $('productId').value || undefined, name: $('productName').value,
        price: $('productPrice').value, category: $('productCategory').value,
        stock: $('productStock').value, sku: $('productSku').value,
        image_url: $('productImage').value, description: $('productDescription').value,
        is_featured: $('productFeatured').checked, is_active: $('productActive').checked
      };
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
      const p = products.find(item => item.id === edit.dataset.productEdit);
      if (!p) return;
      $('productId').value=p.id; $('productName').value=p.name||''; $('productPrice').value=p.price;
      $('productCategory').value=p.category||''; $('productStock').value=p.stock??0; $('productSku').value=p.sku||'';
      $('productImage').value=p.image_url||''; $('productDescription').value=p.description||'';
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
        shipping_fee:shippingFee, free_shipping_threshold:freeThreshold, return_policy:$('storeReturnPolicy').value
      });
      renderStore(); setStatus('storeSettingsStatus','פרטי החנות נשמרו.');
    } catch(error) { setStatus('storeSettingsStatus',error?.message||'שמירת פרטי החנות נכשלה.',true); }
    finally { button.disabled=false; }
  });
  $('toggleStorePublish')?.addEventListener('click', async () => {
    const button=$('toggleStorePublish'); button.disabled=true;
    try {
      const next = store?.status === 'published' ? 'draft' : 'published';
      store = await auth().updateEcommerceStore({status:next});
      renderStore();
      setStatus('storeSettingsStatus',next==='published'?'החנות פורסמה. לקוחות יכולים לצפות במוצרים ולשלוח הזמנה לאישור; סליקה עדיין לא פעילה.':'החנות הוחזרה לטיוטה.');
    } catch(error) { setStatus('storeSettingsStatus',error?.message||'עדכון מצב החנות נכשל.',true); }
    finally { button.disabled=false; }
  });
  $('refreshOrders')?.addEventListener('click', async () => {
    try { const result=await auth().listEcommerceOrders(); store=result.store; orders=result.orders||[]; orderItems=result.items||[]; renderOrders(); setStatus('orderListStatus',orders.length+' הזמנות שמורות.'); }
    catch(error) { setStatus('orderListStatus',error?.message||'רענון ההזמנות נכשל.',true); }
  });
  $('orderRows')?.addEventListener('change', async event => {
    const select=event.target.closest('[data-order-status]');
    if(!select) return;
    select.disabled=true;
    try { await auth().updateEcommerceOrderStatus(select.dataset.orderStatus,select.value); setStatus('orderListStatus','סטטוס ההזמנה עודכן.'); }
    catch(error) { setStatus('orderListStatus',error?.message||'עדכון סטטוס נכשל.',true); await loadDashboard(); }
    finally { select.disabled=false; }
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-view="store"]')) setTimeout(loadDashboard, 40);
  });
  window.addEventListener('novabuild:auth-state', () => { if (auth()?.getCurrentUser?.()) loadDashboard(); });
  if (auth()?.getCurrentUser?.()) loadDashboard();
})();
