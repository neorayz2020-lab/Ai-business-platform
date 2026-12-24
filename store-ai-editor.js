/* NovaBuild: "עריכת החנות עם AI" — the owner asks in plain words, sees exactly what will change, approves, and can undo.
   Allowed changes: storefront design (style, colour, font, layout, headline), store texts (name, description,
   return policy) and product texts/sub-categories. Never prices, stock, coupons or publishing.
   Common requests are understood locally (works even when the AI engine is busy); anything else goes to the
   app's own AI route (/api/ai-text) and its answer is filtered to the allowed fields before it is shown. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeAiEditor')) return;
  const auth = () => window.NovaBuildAuth;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  const panel = document.createElement('div');
  panel.className = 'panel store-ai-panel'; panel.id = 'storeAiEditor';
  panel.innerHTML =
    '<div class="section-heading"><div><h3>עריכת החנות עם AI</h3>' +
    '<p class="muted">כתוב מה לשנות. תראה בדיוק מה ישתנה, ורק אחרי אישור זה נשמר. מחירים, מלאי ופרסום לא משתנים מכאן.</p></div><span class="tag">AI</span></div>' +
    '<form id="seForm" class="se-form"><textarea id="seInput" rows="2" maxlength="600" placeholder="למשל: תעשה את החנות יותר יוקרתית · צבע כחול · הוסף קטגוריה טבעות · שנה את הכותרת ל..."></textarea>' +
    '<div class="se-chips">' + ['סגנון בוטיק עם תמונה גדולה', 'תעשה את החנות יותר יוקרתית', 'עיצוב מינימליסטי ונקי', 'צבע זהב', 'כרטיסי מוצר גדולים', 'כתוב תיאור חנות שיווקי יותר'].map(t => '<button type="button" class="se-chip" data-say="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' +
    '<div class="ecommerce-settings-actions"><button class="primary" type="submit" id="seGo">הצג שינויים</button><button class="secondary" type="button" id="seUndo" hidden>בטל את השינוי האחרון</button></div></form>' +
    '<div id="sePreview" class="se-preview" hidden></div><p id="seStatus" class="auth-message" role="status"></p>';
  const bot = document.getElementById('storeAiPanel');
  bot ? bot.after(panel) : (view.querySelector('.page-heading') || view.firstChild).after(panel);

  const setStatus = (m, err) => { const s = $('seStatus'); s.textContent = m || ''; s.dataset.kind = err ? 'error' : 'info'; };
  let pending = null, undo = null, working = false, proposedFor = null, proposalId = 0;

  const COLORS = { 'זהב': '#d4b06a', 'כסף': '#b8bec8', 'שחור': '#1f1f1f', 'לבן': '#f2f2f2', 'אדום': '#d33a3a', 'בורדו': '#7d1d2c', 'כחול': '#3b82f6', 'נייבי': '#1e3a8a',
    'תכלת': '#38bdf8', 'ירוק': '#22a06b', 'זית': '#6d7b42', 'ורוד': '#e86a9a', 'סגול': '#8b5cf6', 'כתום': '#f08a24', 'צהוב': '#eab308', 'חום': '#8b5e34', 'בז': '#cdb89a', 'טורקיז': '#14b8a6' };
  const STYLE_NAMES = { luxury: 'יוקרתי', minimal: 'מינימליסטי', bold: 'נועז', playful: 'צבעוני ושמח', classic: 'קלאסי', boutique: 'בוטיק (תמונה גדולה, קטגוריות עם תמונות)' };
  const FONT_NAMES = { serif: 'קלאסי עם סריפים', sans: 'מודרני נקי', rounded: 'מעוגל ורך' };
  const stem = w => w.replace(/(ות|ים|יות)$/, '');

  // Requests that do not need the AI engine.
  function localPlan(text, store, products) {
    const t = text.trim(), theme = {}, plan = { theme, store: {}, products: [], notes: [] };
    if (/יוקר|פרימיום|אלגנט|luxury/i.test(t)) { theme.style = 'luxury'; theme.font = 'serif'; if (!/צבע/.test(t)) theme.accent = '#d4b06a'; }
    if (/מינימל|נקי|פשוט/i.test(t)) { theme.style = 'minimal'; theme.font = 'sans'; }
    if (/צבעונ|שמח|צעיר|כיפי/i.test(t)) { theme.style = 'playful'; theme.font = 'rounded'; }
    if (/נועז|בולט|חזק|דרמטי/i.test(t)) theme.style = 'bold';
    if (/בוטיק|מגזיני|כמו בתמונה|תמונה גדולה/i.test(t)) { theme.style = 'boutique'; theme.font = theme.font || 'sans'; }
    if (/קלאסי/i.test(t) && !theme.style) theme.style = 'classic';
    for (const [name, hex] of Object.entries(COLORS)) if (new RegExp('(צבע|בצבע|ל?צבע)?\\s*' + name).test(t) && /צבע|גוון/.test(t)) { theme.accent = hex; break; }
    if (/כרטיס.*גדול|תמונות גדולות|מוצרים גדולים/.test(t)) theme.layout = 'large';
    if (/כרטיס.*קטנ|יותר מוצרים בשורה|רשת/.test(t)) theme.layout = 'grid';
    const title = t.match(/(?:כותרת|הכותרת)\s*(?:הראשית)?\s*(?:ל\s*:|:|ל)\s*["“]?([^"”\n]{2,120})/);
    if (title) theme.hero_title = clean(title[1].replace(/^[\s:׳'"“”-]+/, ''), 120);
    const cat = t.match(/(?:הוסף|תוסיף|צור|פתח)\s+(?:קטגוריה|קטגוריית)\s+["“]?([^"”,.\n]{2,40})/);
    if (cat) {
      const name = clean(cat[1], 40), root = stem(name.split(' ')[0]);
      const matches = products.filter(p => root.length >= 2 && (String(p.name).includes(root) || String(p.description || '').includes(root)) && p.category !== name);
      matches.forEach(p => plan.products.push({ id: p.id, name: p.name, category: name }));
      plan.notes.push(matches.length ? 'המוצרים שמתאימים ל„' + name + '” יעברו לקטגוריה הזו.' : 'אין עדיין מוצרים שמתאימים ל„' + name + '”. הקטגוריה תופיע בחנות ברגע שתשייך אליה מוצר (שדה „קטגוריה” במוצר).');
    }
    const empty = !Object.keys(theme).length && !plan.products.length && !plan.notes.length;
    return empty ? null : plan;
  }

  // Anything else: ask the AI for a JSON change set limited to the allowed fields.
  async function aiPlan(text, store, products) {
    const c = auth()?.getClient?.(); const token = c ? (await c.auth.getSession()).data?.session?.access_token : '';
    if (!token) throw new Error('צריך להתחבר.');
    const list = products.slice(0, 40).map(p => ({ id: p.id, name: p.name, category: p.category || '', description: clean(p.description, 160) }));
    const prompt = 'Store: ' + JSON.stringify({ name: store.name, description: store.description, category: store.category, theme: store.theme || {}, return_policy: clean(store.return_policy, 300) }) +
      '\nProducts: ' + JSON.stringify(list) + '\nOwner request (Hebrew): ' + text +
      '\nReturn ONLY JSON: {"theme":{"style":"luxury|minimal|bold|playful|classic|boutique (optional)","accent":"#rrggbb (optional)","font":"serif|sans|rounded (optional)","layout":"grid|large (optional)","hero_title":"optional Hebrew","hero_subtitle":"optional Hebrew"},' +
      '"store":{"name":"optional","description":"optional Hebrew marketing description, max 2 sentences","return_policy":"optional"},' +
      '"products":[{"id":"existing id","description":"optional Hebrew","category":"optional Hebrew"}],"note":"one short Hebrew sentence explaining the change"}. ' +
      'Change only what the request asks. Never change prices, stock, discounts or publishing. Do not invent certifications, reviews, awards or stock facts. Omit fields you do not change.';
    const r = await fetch('/api/ai-text', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ system: 'You edit online stores. Reply with one valid JSON object only.', messages: [{ role: 'user', content: prompt }], max_tokens: 1800, temperature: 0.4 }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || !body.text) throw new Error('busy');
    const m = String(body.text).match(/\{[\s\S]*\}/); if (!m) throw new Error('busy');
    const j = JSON.parse(m[0]);
    const plan = { theme: {}, store: {}, products: [], notes: [] };
    const th = j.theme || {};
    if (STYLE_NAMES[th.style]) plan.theme.style = th.style;
    if (/^#[0-9a-f]{6}$/i.test(th.accent || '')) plan.theme.accent = th.accent.toLowerCase();
    if (FONT_NAMES[th.font]) plan.theme.font = th.font;
    if (['grid', 'large'].includes(th.layout)) plan.theme.layout = th.layout;
    if (th.hero_title) plan.theme.hero_title = clean(th.hero_title, 120);
    if (th.hero_subtitle) plan.theme.hero_subtitle = clean(th.hero_subtitle, 300);
    const st = j.store || {};
    if (st.name) plan.store.name = clean(st.name, 160);
    if (st.description) plan.store.description = clean(st.description, 2000);
    if (st.return_policy) plan.store.return_policy = String(st.return_policy).trim().slice(0, 3000);
    const ids = new Map(products.map(p => [p.id, p]));
    (Array.isArray(j.products) ? j.products : []).slice(0, 40).forEach(u => {
      const p = ids.get(u?.id); if (!p) return;
      const ch = { id: p.id, name: p.name };
      if (u.description) ch.description = clean(u.description, 5000);
      if (u.category) ch.category = clean(u.category, 100);
      if (ch.description || ch.category) plan.products.push(ch);
    });
    if (j.note) plan.notes.push(clean(j.note, 200));
    return plan;
  }

  function describe(plan, store) {
    const rows = [], cur = store.theme || {};
    const th = plan.theme;
    if (th.style) rows.push(['סגנון', STYLE_NAMES[cur.style] || 'לפי סוג החנות', STYLE_NAMES[th.style]]);
    if (th.accent) rows.push(['צבע מוביל', cur.accent || 'ברירת מחדל', '<i class="se-swatch" style="background:' + esc(th.accent) + '"></i>' + esc(th.accent)]);
    if (th.font) rows.push(['גופן', FONT_NAMES[cur.font] || 'ברירת מחדל', FONT_NAMES[th.font]]);
    if (th.layout) rows.push(['תצוגת מוצרים', cur.layout === 'large' ? 'כרטיסים גדולים' : 'רשת', th.layout === 'large' ? 'כרטיסים גדולים' : 'רשת']);
    if (th.hero_title) rows.push(['כותרת ראשית', cur.hero_title || store.name, th.hero_title]);
    if (th.hero_subtitle) rows.push(['כותרת משנה', cur.hero_subtitle || store.description || '—', th.hero_subtitle]);
    if (plan.store.name) rows.push(['שם החנות', store.name, plan.store.name]);
    if (plan.store.description) rows.push(['תיאור החנות', store.description || '—', plan.store.description]);
    if (plan.store.return_policy) rows.push(['מדיניות החזרות', clean(store.return_policy, 80) || '—', clean(plan.store.return_policy, 160)]);
    plan.products.forEach(p => rows.push(['מוצר: ' + p.name, '', [p.category ? 'קטגוריה: ' + p.category : '', p.description ? 'תיאור חדש: ' + clean(p.description, 120) : ''].filter(Boolean).join(' · ')]));
    return rows;
  }

  function showPreview(plan, store) {
    const rows = describe(plan, store);
    const box = $('sePreview'); box.hidden = false;
    if (!rows.length) { box.innerHTML = '<p class="muted">' + esc(plan.notes.join(' ') || 'אין שינוי להחיל.') + '</p>'; pending = null; return; }
    box.innerHTML = '<h4>מה ישתנה</h4><table class="se-diff"><thead><tr><th>מה</th><th>היום</th><th>אחרי</th></tr></thead><tbody>' +
      rows.map(([k, a, b]) => '<tr><td>' + esc(k) + '</td><td>' + (a ? esc(clean(a, 120)) : '') + '</td><td>' + (String(b).startsWith('<i') ? b : esc(b)) + '</td></tr>').join('') + '</tbody></table>' +
      (plan.notes.length ? '<p class="fine-print">' + esc(plan.notes.join(' ')) + '</p>' : '') +
      '<div class="ecommerce-settings-actions"><button type="button" class="primary" id="seApply">אשר והחל</button><button type="button" class="secondary" id="seCancel">ביטול</button></div>';
    proposalId += 1; plan.__pid = proposalId; pending = plan; proposedFor = store;
  }

  async function loadState() {
    const r = await auth().listEcommerceProducts();
    return { store: r.store, products: r.products || [] };
  }

  $('seForm').addEventListener('click', e => { const c = e.target.closest('[data-say]'); if (c) { $('seInput').value = c.dataset.say; $('seForm').requestSubmit(); } });
  $('seForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('seInput').value.trim();
    if (text.length < 3) { setStatus('כתוב מה לשנות.', true); return; }
    if (!auth()?.getCurrentUser?.()) { setStatus('צריך להתחבר כדי לערוך את החנות.', true); return; }
    working = true; $('seGo').disabled = true; setStatus('מכין את השינויים…'); $('sePreview').hidden = true;
    try {
      const { store, products } = await loadState();
      let plan = localPlan(text, store, products);
      if (!plan) {
        setStatus('ה‑AI מכין הצעה…');
        try { plan = await aiPlan(text, store, products); }
        catch (err) { setStatus(err.message === 'busy' ? 'מנוע ה‑AI עמוס כרגע. נסה בעוד כמה דקות, או ניסוח כמו „יותר יוקרתי”, „צבע כחול”, „הוסף קטגוריה טבעות”.' : (err.message || 'לא הצלחנו להכין שינוי.'), true); return; }
      }
      showPreview(plan, store); setStatus(pending ? 'בדוק את השינויים ואשר.' : '');
    } catch (err) { setStatus(err.message || 'לא הצלחנו לטעון את החנות.', true); }
    finally { working = false; $('seGo').disabled = false; }
  });

  $('sePreview').addEventListener('click', async e => {
    if (e.target.id === 'seCancel') { pending = null; $('sePreview').hidden = true; setStatus('בוטל. לא שונה כלום.'); return; }
    if (e.target.id !== 'seApply' || !pending) return;
    working = true; e.target.disabled = true; setStatus('שומר…');
    try {
      const { store, products } = await loadState();
      const before = { theme: { ...(store.theme || {}) }, name: store.name, description: store.description, return_policy: store.return_policy, products: [] };
      const storePatch = { ...pending.store };
      if (Object.keys(pending.theme).length) storePatch.theme = { ...(store.theme || {}), ...pending.theme };
      if (Object.keys(storePatch).length) await auth().updateEcommerceStore(storePatch);
      for (const ch of pending.products) {
        const p = products.find(x => x.id === ch.id); if (!p) continue;
        before.products.push({ ...p });
        await auth().saveEcommerceProduct({ ...p, description: ch.description ?? p.description, category: ch.category ?? p.category });
      }
      undo = before; $('seUndo').hidden = false;
      pending = null; $('sePreview').hidden = true; $('seInput').value = '';
      setStatus('השינויים נשמרו. פתח את קישור החנות כדי לראות אותם.');
      document.querySelector('.nav-item[data-view="store"]')?.click();
    } catch (err) { setStatus(err.message || 'השמירה נכשלה.', true); e.target.disabled = false; }
    finally { working = false; }
  });

  // The store bot (store-bot.js) uses the same proposal, approval and undo.
  const settled = async () => { do { await new Promise(r => setTimeout(r, 60)); } while (working); };
  const colour = v => (/^#[0-9a-f]{6}$/i.test(v) ? Object.keys(COLORS).find(k => COLORS[k] === v) || '\u200e' + v + '\u200e' : v);
  window.NovaStoreEditor = {
    async propose(text) { pending = null; $('seInput').value = text; $('seForm').requestSubmit(); await settled();
      return { id: pending ? pending.__pid : 0, rows: pending ? describe(pending, proposedFor).map(([k, a, b]) => [k, colour(clean(a, 120)), String(b).startsWith('<i') ? colour(pending.theme.accent) : clean(b, 200)]) : [], notes: pending ? pending.notes.join(' ') : '', message: pending ? '' : ($('seStatus').textContent || $('sePreview').textContent) }; },
    async apply(id) { if (!pending) throw new Error('ההצעה כבר לא בתוקף. בקשו שוב.'); if (id != null && pending.__pid !== id) throw new Error('ההצעה הזו כבר אינה העדכנית. בקשו שוב ואשרו את ההצעה החדשה.'); $('seApply').click(); await settled(); if (pending) throw new Error($('seStatus').textContent); },
    async undo() { $('seUndo').click(); await settled(); if (undo) throw new Error($('seStatus').textContent); },
    cancel() { $('seCancel')?.click(); }
  };

  $('seUndo').addEventListener('click', async () => {
    if (!undo) return; working = true;
    $('seUndo').disabled = true; setStatus('מחזיר את המצב הקודם…');
    try {
      await auth().updateEcommerceStore({ theme: undo.theme, name: undo.name, description: undo.description, return_policy: undo.return_policy });
      for (const p of undo.products) await auth().saveEcommerceProduct(p);
      undo = null; $('seUndo').hidden = true; setStatus('השינוי האחרון בוטל.');
      document.querySelector('.nav-item[data-view="store"]')?.click();
    } catch (err) { setStatus(err.message || 'הביטול נכשל.', true); }
    finally { working = false; $('seUndo').disabled = false; }
  });
})();
