/* NovaBuild AI — "AI Design Learning".
   The owner teaches the site builder their taste (text, images/screenshots, links to public websites, or manual rules),
   reviews what the AI understood, and saves ONLY what they approve. Saved preferences are stored in
   public.design_preferences (Row Level Security: each user sees only their own rows; platform rules only admins)
   and are sent as instructions to the existing AI engine when a new site is built. Nothing is retrained.

   Scopes (most specific wins, per category):  project/client  >  my personal taste  >  platform rule (admin).
   After a site is generated the owner can approve it, reject it or ask for a change. A change is planned by the AI,
   shown as a preview first, and applied only after approval through the builder's normal edit + save path.
   Uses: NovaBuildAuth.getClient() (owner session), NovaBuildSite (builder state), Edge Function "design-learning". */
(() => {
  if (window.NovaBuildDesignLearning) return;
  const auth = () => window.NovaBuildAuth;
  const site = () => window.NovaBuildSite || {};
  const client = () => auth()?.getClient?.() || null;
  const user = () => auth()?.getCurrentUser?.() || null;
  const en = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') === 'en';
  const t = (he, eng) => (en() ? eng : he);

  const CATEGORIES = [
    ['layout', 'מבנה ופריסה', 'Layout'], ['colors', 'צבעים', 'Colors'], ['typography', 'טיפוגרפיה', 'Typography'],
    ['spacing', 'ריווחים', 'Spacing'], ['imagery', 'תמונות', 'Imagery'], ['navigation', 'תפריטים וניווט', 'Navigation'],
    ['product_cards', 'כרטיסי מוצרים', 'Product cards'], ['animation', 'אנימציות', 'Animation'],
    ['content', 'תוכן וטון', 'Content & tone'], ['general', 'כללי', 'General']
  ];
  const TOKENS = {
    fontPair: [['serif', 'כותרות סריף קלאסיות'], ['sans', 'כותרות נקיות ומודרניות']],
    density: [['airy', 'ריווח אוורירי'], ['balanced', 'ריווח מאוזן'], ['compact', 'ריווח צפוף']],
    corners: [['sharp', 'פינות חדות'], ['soft', 'פינות מעוגלות קלות'], ['round', 'פינות עגולות']],
    motion: [['none', 'בלי אנימציות'], ['subtle', 'אנימציות עדינות'], ['lively', 'אנימציות חיות']],
    nav: [['glass', 'תפריט שקוף'], ['solid', 'תפריט אטום']],
    productColumns: [[2, '2 מוצרים בשורה'], [3, '3 מוצרים בשורה'], [4, '4 מוצרים בשורה']],
    theme: [['noir', 'שחור וזהב'], ['bronze', 'בז׳ וברונזה'], ['sage', 'ירוק מרווה'], ['blush', 'ורוד עדין'], ['ink', 'כחול טכנולוגי'], ['terracotta', 'טרקוטה חמה'], ['emerald', 'ירוק אמרלד'], ['copper', 'כהה ונחושת'], ['aurora', 'כהה מודרני'], ['sunrise', 'כתום בהיר'], ['mint', 'מנטה רעננה'], ['nova-lavender', 'סגול לבנדר']]
  };
  const TOKEN_NAMES = { fontPair: 'כותרות', density: 'ריווח', corners: 'פינות', motion: 'תנועה', nav: 'תפריט', productColumns: 'מוצרים בשורה', theme: 'צבעים' };
  const catName = c => (CATEGORIES.find(x => x[0] === c) || CATEGORIES[9])[en() ? 2 : 1];
  const tokenLabel = (k, v) => (TOKENS[k]?.find(x => String(x[0]) === String(v)) || [v, String(v)])[1];
  const cleanTokens = obj => {
    const out = {};
    for (const [k, v] of Object.entries(obj && typeof obj === 'object' ? obj : {})) {
      const val = k === 'productColumns' ? Number(v) : v;
      if (TOKENS[k] && TOKENS[k].some(x => x[0] === val)) out[k] = val;
    }
    return out;
  };

  // ---- tiny DOM helper (text is always set with textContent: nothing user- or AI-written becomes HTML) ----
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  }
  const select = (options, value, attrs = {}) => {
    const s = el('select', attrs);
    for (const [v, label] of options) { const o = el('option', { value: String(v), text: label }); if (String(v) === String(value)) o.selected = true; s.append(o); }
    return s;
  };
  const say = (node, msg, error = false) => { if (node) { node.textContent = msg || ''; node.dataset.kind = error ? 'error' : 'info'; } };

  async function invoke(body) {
    const c = client();
    if (!c || !user()) throw new Error(t('צריך להתחבר לחשבון כדי ללמד את ה-AI.', 'Sign in to teach the AI.'));
    const { data, error } = await c.functions.invoke('design-learning', { body });
    if (error) {
      let msg = error.message || 'Request failed';
      try { const b = await error.context?.json?.(); if (b?.error) msg = b.error; } catch (_) { /* keep */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  // ---- data access (owner session + RLS) -------------------------------------------------------------------
  const db = {
    async list() {
      const { data, error } = await client().from('design_preferences')
        .select('id,scope,project_kind,project_id,category,sentiment,statement,tokens,source,source_ref,is_active,updated_at')
        .order('updated_at', { ascending: false }).limit(300);
      if (error) throw new Error(error.message);
      return data || [];
    },
    async add(rows) {
      const { data, error } = await client().from('design_preferences').insert(rows.map(r => ({ ...r, owner_id: user().id }))).select('id');
      if (error) throw new Error(/limit 300/.test(error.message) ? t('הגעת למקסימום של 300 העדפות. מחק כמה ונסה שוב.', 'You reached 300 preferences. Delete some first.') : error.message);
      return data || [];
    },
    async update(id, patch) { const { error } = await client().from('design_preferences').update(patch).eq('id', id); if (error) throw new Error(error.message); },
    async remove(id) { const { error } = await client().from('design_preferences').delete().eq('id', id); if (error) throw new Error(error.message); },
    async settings() {
      const { data } = await client().from('design_learning_settings').select('remember_approved,use_in_generation').maybeSingle();
      return data || { remember_approved: 'ask', use_in_generation: true };
    },
    async saveSettings(s) {
      const { error } = await client().from('design_learning_settings').upsert({ owner_id: user().id, ...s }, { onConflict: 'owner_id' });
      if (error) throw new Error(error.message);
    },
    async feedback(row) {
      const { data, error } = await client().from('design_feedback').insert({ owner_id: user().id, ...row }).select('id').single();
      if (error) { console.warn('design feedback not recorded', error.message); return null; }
      return data?.id || null;
    },
    async decide(id, decision, prefId) {
      if (!id) return;
      const { error } = await client().from('design_feedback').update({ decision, decided_at: new Date().toISOString(), ...(prefId ? { saved_preference_id: prefId } : {}) }).eq('id', id);
      if (error) console.warn('design feedback update failed', error.message);
    }
  };
  let adminCache = null;
  async function isAdmin() {
    if (adminCache !== null) return adminCache;
    try { const { data } = await client().rpc('is_app_admin'); adminCache = data === true; } catch (_) { adminCache = false; }
    return adminCache;
  }
  async function myStore() { try { return await auth()?.getOrCreateEcommerceStore?.(); } catch (_) { return null; } }

  // Scope -> row fields. Project/store scopes need a saved project; the database checks ownership again.
  async function scopeFields(scope) {
    if (scope === 'user') return { scope: 'user' };
    if (scope === 'platform') return { scope: 'platform' };
    if (scope === 'project') {
      const id = await waitForProjectId();
      if (!id) throw new Error(t('קודם שמור את האתר בחשבון (או המתן לשמירה האוטומטית), ואז אפשר לשמור העדפה רק לפרויקט הזה.', 'Save the site first to store a project-only preference.'));
      return { scope: 'project', project_kind: 'website', project_id: id };
    }
    if (scope === 'store') {
      const s = await myStore();
      if (!s?.id) throw new Error(t('לא נמצאה חנות בחשבון.', 'No store found.'));
      return { scope: 'project', project_kind: 'store', project_id: s.id };
    }
    throw new Error('bad scope');
  }
  async function waitForProjectId(ms = 7000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const id = site().getProjectId?.(); if (id) return id; await new Promise(r => setTimeout(r, 400)); }
    return site().getProjectId?.() || '';
  }
  async function scopeOptions(includeProject = true) {
    const opts = [['user', t('כל האתרים והחנויות שלי (טעם אישי)', 'All my sites (personal taste)')]];
    if (includeProject) opts.push(['project', t('רק האתר שפתוח עכשיו (לקוח/פרויקט)', 'Only the open site (client/project)')]);
    opts.push(['store', t('רק החנות שלי', 'Only my store')]);
    if (await isAdmin()) opts.push(['platform', t('כלל פלטפורמה לכל המשתמשים (מנהל)', 'Platform rule for everyone (admin)')]);
    return opts;
  }

  // Which project's saved preferences to use for the NEXT generation. Default: none (only personal + platform),
  // so one client's wishes are never applied to another client's new site by accident.
  let genTarget = { kind: '', id: '' };
  const api = {
    generationTarget: () => (genTarget.id ? { designProjectKind: genTarget.kind, designProjectId: genTarget.id } : {}),
    openManager: () => openManager()
  };
  window.NovaBuildDesignLearning = api;

  // ---- suggestions review (shared by text / image / url) ---------------------------------------------------
  function suggestionCard(sg) {
    const check = el('input', { type: 'checkbox', checked: true, 'aria-label': t('לשמור את ההעדפה הזו', 'Save this preference') });
    const statement = el('textarea', { rows: '2', maxlength: '400' }); statement.value = sg.statement;
    const cat = select(CATEGORIES.map(c => [c[0], c[en() ? 2 : 1]]), sg.category);
    const sent = select([['like', t('אוהב ✓', 'Like ✓')], ['dislike', t('לא אוהב ✕', 'Dislike ✕')]], sg.sentiment);
    const tokens = cleanTokens(sg.tokens);
    const chips = el('div', { class: 'dl-chips' }, Object.entries(tokens).map(([k, v]) => el('span', { class: 'dl-chip', text: TOKEN_NAMES[k] + ': ' + tokenLabel(k, v) })));
    const card = el('div', { class: 'dl-suggestion' }, el('label', { class: 'dl-check' }, check, t('לשמור', 'Save')), el('div', { class: 'dl-row' }, cat, sent), statement, chips);
    card.read = () => check.checked ? { category: cat.value, sentiment: sent.value, statement: statement.value.trim(), tokens } : null;
    return card;
  }
  function reviewBox(result, source, onSaved) {
    const box = el('div', { class: 'dl-review' });
    const status = el('p', { class: 'auth-message', role: 'status' });
    const cards = (result.suggestions || []).map(suggestionCard);
    const scope = select([], 'user'); scopeOptions(Boolean(site().getProjectId?.())).then(o => { scope.replaceChildren(...o.map(([v, l]) => el('option', { value: v, text: l }))); });
    const save = el('button', { class: 'primary', type: 'button', text: t('שמור את מה שסימנתי', 'Save selected') });
    const discard = el('button', { class: 'secondary', type: 'button', text: t('בטל, לא לשמור כלום', 'Discard') });
    save.addEventListener('click', async () => {
      const picked = cards.map(c => c.read()).filter(x => x && x.statement.length >= 3);
      if (!picked.length) { say(status, t('לא סומנה אף העדפה.', 'Nothing selected.'), true); return; }
      save.disabled = true; say(status, t('שומר…', 'Saving…'));
      try {
        const fields = await scopeFields(scope.value);
        await db.add(picked.map(p => ({ ...fields, ...p, source, source_ref: String(result.sourceRef || '').slice(0, 500) })));
        say(status, t('נשמרו ' + picked.length + ' העדפות. הן ישמשו ביצירת האתרים הבאים.', picked.length + ' preferences saved.'));
        box.querySelectorAll('button').forEach(b => { b.disabled = true; });
        onSaved?.();
      } catch (e) { say(status, e.message, true); save.disabled = false; }
    });
    discard.addEventListener('click', () => box.remove());
    box.append(
      el('h4', { text: t('מה ה-AI הבין', 'What the AI understood') }),
      result.summary ? el('p', { class: 'muted', text: result.summary }) : '',
      el('p', { class: 'fine-print', text: t('שום דבר עוד לא נשמר. ערוך, בטל סימון למה שלא מתאים, בחר למי זה שייך ושמור.', 'Nothing is saved yet. Edit, untick, choose the scope and save.') }),
      ...cards, el('label', { class: 'dl-scope' }, t('למי ההעדפות שייכות?', 'Who are these for?'), scope),
      el('div', { class: 'builder-actions' }, save, discard), status);
    return box;
  }

  // ---- image helper: phones produce big screenshots; shrink to <= 1600px JPEG before upload ------------------
  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { reject(new Error(t('בחר קובץ תמונה (PNG, JPG, WEBP).', 'Choose an image file.'))); return; }
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas'); canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const data = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ imageBase64: data.split(',')[1], mimeType: 'image/jpeg', preview: data });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('לא הצלחתי לקרוא את התמונה.', 'Could not read the image.'))); };
      img.src = url;
    });
  }

  // ---- the teaching panel in the website builder --------------------------------------------------------------
  function buildPanel() {
    const anchor = document.getElementById('siteOutput');
    if (!anchor || document.getElementById('dlPanel')) return;
    const panel = el('details', { class: 'dl-panel', id: 'dlPanel' });
    const status = el('p', { class: 'auth-message', role: 'status' });
    const results = el('div', { class: 'dl-results' });
    const tabs = el('div', { class: 'dl-tabs', role: 'tablist' });
    const body = el('div', { class: 'dl-tab-body' });
    const run = async (btn, payload, source) => {
      btn.disabled = true; say(status, t('ה-AI מנתח… (עד חצי דקה)', 'The AI is analysing…')); results.replaceChildren();
      try { const r = await invoke({ action: 'analyze', ...payload }); say(status, ''); results.append(reviewBox(r, source)); }
      catch (e) { say(status, e.message, true); }
      finally { btn.disabled = false; }
    };
    const sentimentSel = () => select([['like', t('אני אוהב את זה', 'I like this')], ['dislike', t('אני לא אוהב את זה', "I don't like this")]], 'like');
    const views = {
      text() {
        const ta = el('textarea', { rows: '4', maxlength: '3000', placeholder: t('למשל: אני אוהב אתרים כהים ויוקרתיים עם הרבה אוויר, כותרות גדולות ודקות, תמונות מוצר גדולות על רקע נקי. לא אוהב צבעים צעקניים ואנימציות קופצות.', 'e.g. I like dark, airy, luxurious sites…') });
        const go = el('button', { class: 'primary', type: 'button', text: t('נתח והצע העדפות', 'Analyse') });
        go.addEventListener('click', () => run(go, { source: 'text', text: ta.value }, 'text'));
        return [el('label', {}, t('תאר במילים מה אתה אוהב ומה לא', 'Describe what you like and dislike'), ta), go];
      },
      image() {
        const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
        const prev = el('img', { class: 'dl-img-preview', alt: '', hidden: true });
        const sent = sentimentSel(); const note = el('input', { maxlength: '500', placeholder: t('מה בדיוק מושך אותך כאן? (לא חובה)', 'What exactly do you like? (optional)') });
        let picked = null;
        file.addEventListener('change', async () => { try { picked = await readImage(file.files[0]); prev.src = picked.preview; prev.hidden = false; say(status, ''); } catch (e) { picked = null; say(status, e.message, true); } });
        const go = el('button', { class: 'primary', type: 'button', text: t('נתח את התמונה', 'Analyse image') });
        go.addEventListener('click', () => { if (!picked) { say(status, t('בחר תמונה או צילום מסך.', 'Choose an image.'), true); return; } run(go, { source: 'image', imageBase64: picked.imageBase64, mimeType: picked.mimeType, sentiment: sent.value, note: note.value }, 'image'); });
        return [el('label', {}, t('צילום מסך או תמונה של עיצוב', 'Screenshot or design image'), file), prev, el('div', { class: 'dl-row' }, sent, note), go,
          el('p', { class: 'fine-print', text: t('התמונה נשלחת לניתוח בלבד ולא נשמרת. נשמרות רק ההעדפות שתאשר.', 'The image is only analysed, not stored.') })];
      },
      url() {
        const input = el('input', { type: 'url', inputmode: 'url', maxlength: '500', placeholder: 'https://example.com', dir: 'ltr' });
        const sent = sentimentSel(); const note = el('input', { maxlength: '500', placeholder: t('מה מושך אותך באתר הזה? (לא חובה)', 'What do you like about it? (optional)') });
        const go = el('button', { class: 'primary', type: 'button', text: t('נתח את האתר', 'Analyse site') });
        go.addEventListener('click', () => run(go, { source: 'url', url: input.value.trim(), sentiment: sent.value, note: note.value }, 'url'));
        return [el('label', {}, t('קישור לאתר ציבורי שאתה אוהב (או לא)', 'Link to a public website'), input), el('div', { class: 'dl-row' }, sent, note), go,
          el('p', { class: 'fine-print', text: t('נקרא רק דף ציבורי שמותר לבוטים לקרוא (robots.txt). לומדים עקרונות עיצוב בלבד — לא מעתיקים טקסטים, לוגואים או מיתוג.', 'Only public pages allowed by robots.txt. Principles only — no copying.') })];
      },
      manual() {
        const cat = select(CATEGORIES.map(c => [c[0], c[en() ? 2 : 1]]), 'colors');
        const sent = select([['like', t('אוהב ✓', 'Like ✓')], ['dislike', t('לא אוהב ✕', 'Dislike ✕')]], 'like');
        const st = el('textarea', { rows: '2', maxlength: '400', placeholder: t('למשל: כפתורים מעוגלים וצבע זהב עדין', 'e.g. rounded buttons, soft gold') });
        const tokenSels = Object.entries(TOKENS).map(([k, opts]) => [k, select([['', '— ' + TOKEN_NAMES[k] + ' —'], ...opts], '')]);
        const scope = select([], 'user'); scopeOptions(Boolean(site().getProjectId?.())).then(o => scope.replaceChildren(...o.map(([v, l]) => el('option', { value: v, text: l }))));
        const go = el('button', { class: 'primary', type: 'button', text: t('שמור העדפה', 'Save preference') });
        go.addEventListener('click', async () => {
          if (st.value.trim().length < 3) { say(status, t('כתוב את ההעדפה במשפט.', 'Write the preference.'), true); return; }
          const tokens = {}; for (const [k, s] of tokenSels) if (s.value) tokens[k] = k === 'productColumns' ? Number(s.value) : s.value;
          go.disabled = true;
          try { await db.add([{ ...(await scopeFields(scope.value)), category: cat.value, sentiment: sent.value, statement: st.value.trim(), tokens, source: 'manual' }]); st.value = ''; say(status, t('ההעדפה נשמרה.', 'Saved.')); }
          catch (e) { say(status, e.message, true); } finally { go.disabled = false; }
        });
        return [el('div', { class: 'dl-row' }, cat, sent), st, el('details', { class: 'dl-tokens' }, el('summary', { text: t('הגדרות עיצוב מדויקות (לא חובה)', 'Exact design knobs (optional)') }), el('div', { class: 'dl-grid' }, tokenSels.map(x => x[1]))), el('label', { class: 'dl-scope' }, t('למי?', 'For whom?'), scope), go];
      }
    };
    const names = [['text', t('טקסט', 'Text')], ['image', t('תמונה / צילום מסך', 'Image')], ['url', t('קישור לאתר', 'Website link')], ['manual', t('ידני', 'Manual')]];
    const show = key => {
      tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
      body.replaceChildren(...views[key]()); results.replaceChildren(); say(status, '');
    };
    names.forEach(([k, label]) => tabs.append(el('button', { type: 'button', role: 'tab', class: 'dl-tab', 'data-tab': k, text: label, onclick: () => show(k) })));

    // Which saved project preferences to use for the next AI build.
    const target = select([['', t('רק הטעם האישי שלי (ברירת מחדל)', 'Only my personal taste (default)')]], '', { id: 'dlTarget' });
    target.addEventListener('focus', fillTargets);
    target.addEventListener('change', () => { const [kind, id] = target.value.split(':'); genTarget = { kind: kind || '', id: id || '' }; });
    async function fillTargets() {
      if (target.dataset.filled || !user()) return; target.dataset.filled = '1';
      try {
        const [projects, prefs] = await Promise.all([auth().listWebsiteProjects(), db.list()]);
        const withPrefs = new Set(prefs.filter(p => p.scope === 'project').map(p => p.project_kind + ':' + p.project_id));
        projects.filter(p => withPrefs.has('website:' + p.id)).forEach(p => target.append(el('option', { value: 'website:' + p.id, text: t('+ העדפות הפרויקט: ', '+ project: ') + p.name })));
        const store = prefs.find(p => p.project_kind === 'store'); if (store) target.append(el('option', { value: 'store:' + store.project_id, text: t('+ העדפות החנות שלי', '+ my store preferences') }));
      } catch (_) { /* optional */ }
    }
    const manage = el('button', { class: 'secondary', type: 'button', text: t('ההעדפות השמורות שלי', 'My saved preferences'), onclick: () => openManager() });
    panel.append(
      el('summary', {}, el('strong', { text: '🎓 AI Design Learning' }), ' ', el('span', { class: 'muted', text: t('— למד את ה-AI את הטעם שלך', '— teach the AI your taste') })),
      el('p', { class: 'fine-print', text: t('ה-AI לא מאומן מחדש: ההעדפות שתאשר נשמרות בחשבון ומצורפות כהנחיות בכל יצירת אתר או חנות. העדפה של פרויקט או לקוח גוברת על הטעם האישי, שגובר על כללי הפלטפורמה.', 'The AI is not retrained: approved preferences become instructions. Project beats personal beats platform.') }),
      tabs, body, status, results,
      el('label', { class: 'dl-scope' }, t('ביצירת האתר הבא, להשתמש גם בהעדפות של:', 'For the next build, also use:'), target), manage);
    anchor.after(panel);
    show('text');
  }

  // ---- manager: browse, edit, disable, delete; learning rules ---------------------------------------------------
  let managerOpen = null;
  async function openManager() {
    if (managerOpen) return;
    const overlay = el('div', { class: 'dl-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ההעדפות השמורות', 'Saved preferences') });
    const card = el('div', { class: 'dl-modal-card' });
    const close = () => { overlay.remove(); managerOpen = null; };
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    const status = el('p', { class: 'auth-message', role: 'status' });
    const list = el('div', { class: 'dl-list' });
    card.append(el('div', { class: 'dl-modal-head' }, el('h3', { text: t('ההעדפות שה-AI למד ממך', 'What the AI learned from you') }), el('button', { class: 'secondary', type: 'button', text: '✕', 'aria-label': t('סגור', 'Close'), onclick: close })), status);
    if (!user()) { overlay.append(card); document.body.append(overlay); managerOpen = overlay; say(status, t('צריך להתחבר לחשבון כדי לראות את ההעדפות.', 'Sign in to see your preferences.'), true); return; }
    // learning rules
    const settings = await db.settings().catch(() => ({ remember_approved: 'ask', use_in_generation: true }));
    const remember = select([['ask', t('לשאול אותי כל פעם (מומלץ)', 'Ask me every time')], ['project', t('לשמור אוטומטית רק לפרויקט ששיניתי', 'Auto-save for that project only')], ['user', t('לשמור אוטומטית לכל האתרים שלי', 'Auto-save for all my sites')], ['never', t('אף פעם לא לשמור משינויים', 'Never')]], settings.remember_approved);
    const use = el('input', { type: 'checkbox', checked: settings.use_in_generation !== false });
    const saveRules = async () => { try { await db.saveSettings({ remember_approved: remember.value, use_in_generation: use.checked }); say(status, t('הכללים נשמרו.', 'Saved.')); } catch (e) { say(status, e.message, true); } };
    remember.addEventListener('change', saveRules); use.addEventListener('change', saveRules);
    card.append(el('div', { class: 'dl-rules' },
      el('label', {}, t('כשאני מאשר שינוי שה-AI הציע, מה לעשות עם ההעדפה שהוא למד?', 'When I approve a change, the learned preference should be:'), remember),
      el('label', { class: 'dl-check' }, use, t('להשתמש בהעדפות האישיות שלי ביצירת אתרים חדשים', 'Use my preferences when building new sites'))), list);
    overlay.append(card); document.body.append(overlay); managerOpen = overlay;

    let projects = [];
    try { projects = await auth().listWebsiteProjects(); } catch (_) { projects = []; }
    const pname = p => p.project_kind === 'store' ? t('החנות שלי', 'My store') : ((projects.find(x => x.id === p.project_id) || {}).name || t('פרויקט', 'Project'));
    async function render() {
      list.replaceChildren(el('p', { class: 'muted', text: t('טוען…', 'Loading…') }));
      let rows;
      try { rows = await db.list(); } catch (e) { say(status, e.message, true); list.replaceChildren(); return; }
      if (!rows.length) { list.replaceChildren(el('p', { class: 'muted', text: t('עוד אין העדפות שמורות. אפשר ללמד את ה-AI בבונה האתרים.', 'No saved preferences yet.') })); return; }
      const groups = [['project', t('פרויקטים ולקוחות (גובר על הכול)', 'Projects & clients (highest)')], ['user', t('הטעם האישי שלי', 'My personal taste')], ['platform', t('כללי פלטפורמה (מנהל)', 'Platform rules (admin)')]];
      list.replaceChildren(...groups.map(([scope, title]) => {
        const items = rows.filter(r => r.scope === scope);
        if (!items.length) return '';
        return el('section', { class: 'dl-group' }, el('h4', { text: title + ' · ' + items.length }), ...items.map(row));
      }));
    }
    function row(p) {
      const ta = el('textarea', { rows: '2', maxlength: '400' }); ta.value = p.statement;
      const active = el('input', { type: 'checkbox', checked: p.is_active });
      const chips = Object.entries(cleanTokens(p.tokens)).map(([k, v]) => el('span', { class: 'dl-chip', text: TOKEN_NAMES[k] + ': ' + tokenLabel(k, v) }));
      const save = el('button', { class: 'secondary', type: 'button', text: t('שמור', 'Save') });
      const del = el('button', { class: 'secondary dl-danger', type: 'button', text: t('מחק', 'Delete') });
      save.addEventListener('click', async () => { try { await db.update(p.id, { statement: ta.value.trim(), is_active: active.checked }); say(status, t('עודכן.', 'Updated.')); } catch (e) { say(status, e.message, true); } });
      active.addEventListener('change', async () => { try { await db.update(p.id, { is_active: active.checked }); } catch (e) { say(status, e.message, true); } });
      del.addEventListener('click', async () => {
        if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = t('בטוח? לחץ שוב', 'Sure? Tap again'); return; }
        try { await db.remove(p.id); render(); } catch (e) { say(status, e.message, true); }
      });
      return el('div', { class: 'dl-item' + (p.is_active ? '' : ' dl-off') },
        el('div', { class: 'dl-item-meta' }, el('span', { class: 'tag', text: catName(p.category) }), el('span', { class: 'tag ' + (p.sentiment === 'like' ? 'green-tag' : ''), text: p.sentiment === 'like' ? t('אוהב', 'Like') : t('לא אוהב', 'Dislike') }), p.scope === 'project' ? el('span', { class: 'muted', text: pname(p) }) : '', p.source !== 'manual' ? el('span', { class: 'muted', text: '· ' + ({ text: t('מטקסט', 'from text'), image: t('מתמונה', 'from image'), url: t('מאתר', 'from website'), feedback: t('ממשוב', 'from feedback') }[p.source] || '') }) : ''),
        ta, chips.length ? el('div', { class: 'dl-chips' }, chips) : '',
        el('div', { class: 'dl-row' }, el('label', { class: 'dl-check' }, active, t('פעילה', 'Active')), save, del));
    }
    render();
  }

  // ---- feedback after a site is generated + change requests with preview ----------------------------------------
  function feedbackBar(detail) {
    const holder = document.getElementById('nbEditorBar') || document.querySelector('.preview-frame-wrap');
    if (!holder || !user()) return;
    document.getElementById('dlFeedback')?.remove();
    const status = el('p', { class: 'auth-message', role: 'status' });
    const area = el('div', { class: 'dl-feedback-area' });
    const applied = detail?.designProfile?.applied || 0;
    const bar = el('div', { class: 'dl-feedback', id: 'dlFeedback' },
      el('div', { class: 'dl-row' }, el('strong', { text: t('איך יצא העיצוב?', 'How is the design?') }),
        el('button', { class: 'secondary', type: 'button', text: t('👍 מתאים', '👍 Good'), onclick: () => liked() }),
        el('button', { class: 'primary', type: 'button', text: t('✏️ בקש שינוי', '✏️ Request change'), onclick: () => change() }),
        el('button', { class: 'secondary', type: 'button', text: t('👎 לא מתאים', '👎 Not good'), onclick: () => disliked() })),
      applied ? el('p', { class: 'fine-print', text: t('הוחלו ' + applied + ' העדפות שלמדתי ממך.', applied + ' learned preferences applied.') }) : '',
      area, status);
    holder.before(bar);
    const project = () => { const id = site().getProjectId?.(); return id ? { project_kind: 'website', project_id: id } : {}; };

    async function liked() {
      const fid = await db.feedback({ ...project(), request: t('העיצוב אושר', 'Design approved'), decision: 'approved' });
      area.replaceChildren(rememberForm(t('רוצה שה-AI יזכור מה אהבת? כתוב במשפט (לא חובה):', 'Want the AI to remember what you liked?'), 'like', fid, ''));
    }
    async function disliked() {
      const fid = await db.feedback({ ...project(), request: t('העיצוב נדחה', 'Design rejected'), decision: 'rejected' });
      area.replaceChildren(rememberForm(t('מה לא אהבת? ה-AI יימנע מזה בפעם הבאה (רק אם תשמור):', "What didn't you like?"), 'dislike', fid, ''),
        el('button', { class: 'secondary', type: 'button', text: t('או בקש שינוי לאתר הזה', 'Or request a change'), onclick: () => change() }));
    }
    function change() {
      const ta = el('textarea', { rows: '3', maxlength: '1000', placeholder: t('למשל: תהפוך את עמוד הבית ליוקרתי יותר, כהה יותר, עם יותר אוויר וכותרות נקיות', 'e.g. make the home page more luxurious and airy') });
      const go = el('button', { class: 'primary', type: 'button', text: t('תכנן את השינוי', 'Plan the change') });
      go.addEventListener('click', async () => {
        const design = site().getDesign?.();
        if (!design) { say(status, t('השינוי החכם עובד על אתר שנוצר עם AI. צור אתר עם AI ונסה שוב.', 'Works on AI-built sites.'), true); return; }
        go.disabled = true; say(status, t('ה-AI מבין את הבקשה ומכין תוכנית… (עד חצי דקה)', 'Planning…'));
        try {
          const pid = site().getProjectId?.() || '';
          const plan = await invoke({ action: 'plan_change', request: ta.value, design, siteType: site().getSiteType?.() || '', projectKind: pid ? 'website' : '', projectId: pid });
          say(status, '');
          if (plan.empty) { say(status, plan.limitations || t('לא מצאתי שינוי מתאים.', 'No applicable change.'), true); return; }
          const fid = await db.feedback({ ...project(), request: ta.value.slice(0, 1000), intent: String(plan.intent || '').slice(0, 400), plan: { patch: plan.patch, tokens: plan.tokens, steps: plan.steps }, decision: 'pending' });
          showPlan(plan, fid);
        } catch (e) { say(status, e.message, true); } finally { go.disabled = false; }
      });
      area.replaceChildren(el('label', {}, t('מה לשנות באתר?', 'What should change?'), ta), go);
    }
    function showPlan(plan, fid) {
      const overlay = el('div', { class: 'dl-modal', role: 'dialog', 'aria-modal': 'true' });
      const frame = el('iframe', { class: 'dl-preview', title: t('תצוגה מקדימה של השינוי', 'Change preview'), sandbox: '' });
      frame.srcdoc = site().previewDesign?.(plan.patch, plan.tokens) || '';
      const approve = el('button', { class: 'primary', type: 'button', text: t('אשר והחל על האתר', 'Approve & apply') });
      const reject = el('button', { class: 'secondary', type: 'button', text: t('דחה', 'Reject') });
      const close = () => overlay.remove();
      approve.addEventListener('click', async () => {
        approve.disabled = reject.disabled = true;
        if (!site().applyDesign?.(plan.patch, plan.tokens)) { say(status, t('לא הצלחתי להחיל את השינוי.', 'Could not apply.'), true); close(); return; }
        close(); say(status, t('השינוי הוחל ונשמר באתר (בתהליך השמירה הרגיל).', 'Applied and saved.'));
        await db.decide(fid, 'approved');
        await afterApprove(plan, fid);
      });
      reject.addEventListener('click', async () => { close(); await db.decide(fid, 'rejected'); say(status, t('השינוי נדחה. לא שונה ולא נשמר כלום.', 'Rejected. Nothing changed.')); });
      overlay.append(el('div', { class: 'dl-modal-card dl-plan' },
        el('h3', { text: t('תוכנית השינוי', 'Change plan') }),
        plan.intent ? el('p', {}, el('strong', { text: t('הבנתי: ', 'Understood: ') }), plan.intent) : '',
        plan.steps?.length ? el('ol', {}, plan.steps.map(s => el('li', { text: s }))) : '',
        plan.limitations ? el('p', { class: 'fine-print', text: t('מגבלות: ', 'Limits: ') + plan.limitations }) : '',
        el('p', { class: 'fine-print', text: t('תצוגה מקדימה — האתר עצמו עוד לא השתנה:', 'Preview — the site has not changed yet:') }), frame,
        el('div', { class: 'builder-actions' }, approve, reject)));
      document.body.append(overlay);
    }
    async function afterApprove(plan, fid) {
      const rem = plan.remember;
      if (!rem || !rem.statement) return;
      const settings = await db.settings().catch(() => ({ remember_approved: 'ask' }));
      if (settings.remember_approved === 'never') return;
      if (settings.remember_approved === 'project' || settings.remember_approved === 'user') {
        try {
          const [row] = await db.add([{ ...(await scopeFields(settings.remember_approved)), category: rem.category, sentiment: rem.sentiment, statement: rem.statement, tokens: cleanTokens(rem.tokens), source: 'feedback' }]);
          await db.decide(fid, 'approved', row?.id);
          say(status, t('השינוי הוחל, וההעדפה נשמרה לפי הכלל שהגדרת: „', 'Applied; preference saved by your rule: "') + rem.statement + '”');
        } catch (e) { say(status, e.message, true); }
        return;
      }
      area.replaceChildren(rememberForm(t('לזכור את זה לעתיד?', 'Remember this for the future?'), rem.sentiment, fid, rem.statement, rem.category, rem.tokens));
    }
    function rememberForm(label, sentiment, fid, text = '', category = 'general', tokens = {}) {
      const ta = el('textarea', { rows: '2', maxlength: '400' }); ta.value = text;
      const cat = select(CATEGORIES.map(c => [c[0], c[en() ? 2 : 1]]), category);
      const box = el('div', { class: 'dl-remember' });
      const saveAs = scope => async () => {
        if (ta.value.trim().length < 3) { say(status, t('כתוב במשפט מה לזכור.', 'Write what to remember.'), true); return; }
        try {
          const [row] = await db.add([{ ...(await scopeFields(scope)), category: cat.value, sentiment, statement: ta.value.trim(), tokens: cleanTokens(tokens), source: 'feedback' }]);
          await db.decide(fid, sentiment === 'dislike' ? 'rejected' : 'approved', row?.id);
          box.replaceChildren(el('p', { class: 'auth-message', text: scope === 'user' ? t('נשמר לכל האתרים שלך.', 'Saved for all your sites.') : t('נשמר לפרויקט הזה בלבד.', 'Saved for this project only.') }));
        } catch (e) { say(status, e.message, true); }
      };
      box.append(el('label', {}, label, ta), el('div', { class: 'dl-row' }, cat,
        el('button', { class: 'secondary', type: 'button', text: t('לא לזכור', "Don't remember"), onclick: () => box.remove() }),
        el('button', { class: 'secondary', type: 'button', text: t('לזכור רק לאתר הזה', 'This site only'), onclick: saveAs('project') }),
        el('button', { class: 'primary', type: 'button', text: t('לזכור לכל האתרים שלי', 'All my sites'), onclick: saveAs('user') })));
      return box;
    }
  }

  // ---- settings screen entry -------------------------------------------------------------------------------------
  function settingsEntry() {
    const host = document.getElementById('appSettings');
    if (!host || document.getElementById('dlSettingsEntry')) return;
    host.append(el('div', { class: 'dl-settings-entry', id: 'dlSettingsEntry' },
      el('strong', { text: '🎓 AI Design Learning' }),
      el('p', { class: 'muted', text: t('לעיין, לערוך ולמחוק את העדפות העיצוב שה-AI למד ממך, ולהגדיר מתי ללמוד.', 'Browse, edit and delete what the AI learned, and set learning rules.') }),
      el('button', { class: 'secondary', type: 'button', text: t('ניהול העדפות העיצוב', 'Manage design preferences'), onclick: () => openManager() })));
  }

  const init = () => { buildPanel(); settingsEntry(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('novabuild:site-generated', e => feedbackBar(e.detail || {}));
})();
