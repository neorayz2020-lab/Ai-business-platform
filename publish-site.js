/* NovaBuild AI: publish the generated website to a live link (/s/<slug>), list and remove published sites.
   Sites are stored in Supabase table `published_sites` (RLS: owner only; public read of published rows via the Worker). */
(() => {
  const btn = document.getElementById('publishLiveBtn'), panel = document.getElementById('publishPanel');
  if (!btn || !panel) return;
  const auth = () => window.NovaBuildAuth;
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const link = slug => location.origin + '/s/' + slug;
  const slugOf = (name) => { const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24); return (base.length >= 3 ? base : 'site') + '-' + Math.random().toString(36).slice(2, 6); };
  const state = { sites: [], msg: '', kind: 'info', busy: false, slug: '' };
  const say = (m, k) => { state.msg = m; state.kind = k || 'info'; render(); };

  async function loadSites() {
    const c = auth()?.getClient?.(); if (!c || !auth()?.getCurrentUser?.()) { state.sites = []; return; }
    const { data } = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(20);
    state.sites = data || [];
  }
  async function publish() {
    const html = window.NovaBuildSite?.getHtml?.();
    if (!html) { panel.classList.remove('hidden'); say('קודם צריך לבנות אתר. כתוב שם ותחום ולחץ "צור אתר".', 'error'); return; }
    if (!auth()?.getCurrentUser?.()) { panel.classList.remove('hidden'); say('כדי לפרסם צריך להתחבר לחשבון (חינם).', 'error'); document.querySelector('.nav-item[data-view="account"]')?.click(); return; }
    panel.classList.remove('hidden');
    if (!state.slug) state.slug = slugOf(window.NovaBuildSite.getName());
    await loadSites(); say('בחר כתובת לאתר ולחץ "פרסם עכשיו".', 'info');
  }
  async function confirmPublish() {
    const c = auth().getClient(), user = auth().getCurrentUser();
    const slug = state.slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) { say('הכתובת: 3 עד 40 תווים באנגלית קטנה, מספרים ומקף.', 'error'); return; }
    const html = window.NovaBuildSite.getHtml(); if (!html || html.length > 400000) { say('האתר גדול מדי או ריק.', 'error'); return; }
    const title = (/<title>([^<]{1,160})<\/title>/i.exec(html)?.[1] || window.NovaBuildSite.getName() || slug).replace(/&amp;/g, '&').slice(0, 160);
    state.busy = true; say('מפרסם…', 'info');
    try {
      const mine = state.sites.find(s => s.slug === slug);
      const res = mine ? await c.from('published_sites').update({ html, title, published: true }).eq('slug', slug) : await c.from('published_sites').insert({ user_id: user.id, slug, html, title, published: true });
      if (res.error) {
        const m = res.error.message || '';
        throw new Error(/duplicate|unique/i.test(m) ? 'הכתובת הזו תפוסה. נסה כתובת אחרת.' : /limit/i.test(m) ? 'אפשר לפרסם עד 10 אתרים. הסר אחד קודם.' : 'הפרסום נכשל. נסה שוב.');
      }
      await loadSites(); state.busy = false; state.done = slug; say('האתר באוויר! אפשר לשלוח את הקישור לכל אחד.', 'ok');
    } catch (e) { state.busy = false; say(e.message, 'error'); }
  }
  async function remove(slug) {
    if (!confirm('להסיר את האתר מהאינטרנט? הקישור יפסיק לעבוד.')) return;
    const { error } = await auth().getClient().from('published_sites').delete().eq('slug', slug);
    if (error) { say('ההסרה נכשלה. נסה שוב.', 'error'); return; }
    await loadSites(); state.done = ''; say('האתר הוסר.', 'info');
  }
  async function copy(text) { try { await navigator.clipboard.writeText(text); say('הקישור הועתק.', 'ok'); } catch (_) { say(text, 'info'); } }

  function render() {
    panel.replaceChildren();
    const input = el('input', { value: state.slug, maxlength: '40', dir: 'ltr', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'כתובת האתר', oninput: e => { state.slug = e.target.value; } });
    panel.append(el('h3', { text: 'פרסום האתר באינטרנט' }),
      el('p', { class: 'muted', text: 'האתר יקבל קישור אמיתי שאפשר לשלוח ללקוחות, לשים בפרופיל באינסטגרם ובוואטסאפ.' }),
      el('div', { class: 'pub-row' }, el('span', { class: 'pub-prefix', dir: 'ltr', text: location.host + '/s/' }), input,
        el('button', { class: 'primary', type: 'button', disabled: state.busy, onclick: confirmPublish, text: 'פרסם עכשיו' })),
      state.msg ? el('p', { class: 'pub-msg ' + state.kind, role: 'status', text: state.msg }) : null,
      state.done ? el('div', { class: 'pub-done' }, el('a', { href: link(state.done), target: '_blank', rel: 'noopener', dir: 'ltr', text: link(state.done) }), el('button', { class: 'secondary', type: 'button', onclick: () => copy(link(state.done)), text: 'העתק קישור' })) : null,
      state.sites.length ? el('div', { class: 'pub-list' }, el('h4', { text: 'האתרים שלי' }), state.sites.map(s => el('div', { class: 'pub-item' },
        el('a', { href: link(s.slug), target: '_blank', rel: 'noopener', dir: 'ltr', text: '/s/' + s.slug }), el('span', { class: 'muted', text: s.title }),
        el('button', { class: 'secondary', type: 'button', onclick: () => copy(link(s.slug)), text: 'העתק' }),
        el('button', { class: 'secondary', type: 'button', onclick: () => remove(s.slug), text: 'הסר' })))) : null);
  }
  btn.addEventListener('click', async () => { await publish(); render(); });
})();
