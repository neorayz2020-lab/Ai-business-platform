/* NovaBuild: home "command center" — greeting, the six main actions and the owner's recent projects.
   Placed right under the existing "מה תרצה לבנות היום?" prompt. Recent projects are real rows from the owner's own
   website_projects, published_sites and ecommerce_stores (RLS: owner only). Nothing is invented: signed out or
   empty shows a clear empty state. Opening a project uses the app's existing screens and loaders. */
(() => {
  const home = document.getElementById('view-overview');
  const hero = home?.querySelector('.sx-hero');
  if (!home || !hero || document.getElementById('homeCenter')) return;
  const auth = () => window.NovaBuildAuth;
  const en = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') === 'en';
  const t = (h, e) => (en() ? e : h);
  const ic = (n, s) => window.NovaBuildIcons?.svg(n, s || 22) || '';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = v => { const b = document.querySelector('#sidebar .nav-item[data-view="' + v + '"]'); b ? b.click() : window.showView?.(v); window.scrollTo({ top: 0 }); };

  const ACTIONS = [
    ['builder', 'layout', 'בניית אתר', 'Build a website', 'אתר יוקרתי מכמה מילים', 'A premium site from a few words'],
    ['store', 'store', 'בניית חנות אונליין', 'Build an online store', 'בוט החנות בונה מוצרים ותמונות', 'The store bot writes products and photos'],
    ['creative', 'sparkle', 'מודעה ותוכן', 'Ads & content', 'לוגו, פוסטים ותמונות', 'Logos, posts and images'],
    ['crm', 'users', 'לקוחות ולידים', 'Customers & leads', 'פניות מהאתר ומהחנות', 'Inquiries from your site and store'],
    ['promote', 'megaphone', 'נוכחות דיגיטלית', 'Online presence', 'קידום ופרסום ברשתות', 'Promotion across networks'],
    ['projects', 'file', 'פרויקט קיים', 'Open a project', 'המשך מאיפה שעצרת', 'Pick up where you left off']
  ];

  const box = document.createElement('section');
  box.id = 'homeCenter'; box.className = 'home-center';
  hero.after(box);
  // Business data stays open on the home screen — a plain section, no collapse.
  let hcIdentityEl = null;
  const dashboard=document.getElementById('homeDash');if(dashboard){const sec=document.createElement('section');sec.className='panel hc-data';const h=document.createElement('h2');h.className='hc-data-title';h.textContent=t('נתוני העסק','Business data');sec.append(h);hcIdentityEl=document.createElement('div');hcIdentityEl.className='hc-identity';hcIdentityEl.hidden=true;sec.append(hcIdentityEl);dashboard.before(sec);sec.append(dashboard);dashboard.style.display='block';}

  // Show the business identity (logo + name + field) so the home screen reflects the saved profile
  // everywhere. Reads the cached profile; refreshes whenever the profile is saved.
  function updateIdentity() {
    if (!hcIdentityEl) return;
    const p = auth()?.getBusinessProfileCached?.();
    const name = String(p?.business_name || '').trim();
    if (!name || p?.onboarding_skipped) { hcIdentityEl.hidden = true; hcIdentityEl.replaceChildren(); return; }
    const industry = String(p?.industry || '').trim(), logo = String(p?.logo_url || '').trim();
    hcIdentityEl.replaceChildren();
    if (logo) { const img = document.createElement('img'); img.className = 'hc-identity-logo'; img.src = logo; img.alt = ''; img.loading = 'lazy'; hcIdentityEl.append(img); }
    else { const ph = document.createElement('span'); ph.className = 'hc-identity-logo hc-identity-ph'; ph.textContent = (name[0] || '★').toUpperCase(); hcIdentityEl.append(ph); }
    const txt = document.createElement('div'); txt.className = 'hc-identity-txt';
    const nm = document.createElement('strong'); nm.textContent = name; txt.append(nm);
    if (industry) { const ind = document.createElement('span'); ind.textContent = industry; txt.append(ind); }
    hcIdentityEl.append(txt); hcIdentityEl.hidden = false;
  }
  window.addEventListener('novabuild:business-profile', updateIdentity);
  const greet = document.createElement('p');
  greet.className = 'hc-greet';
  hero.prepend(greet);

  const state = { loading: false, items: [], signedIn: false, error: '' };
  const when = iso => { try { return new Date(iso).toLocaleDateString(en() ? 'en-US' : 'he-IL', { day: 'numeric', month: 'short' }); } catch (_) { return ''; } };

  function greeting() {
    const h = new Date().getHours();
    const part = h < 5 ? t('לילה טוב', 'Good night') : h < 12 ? t('בוקר טוב', 'Good morning') : h < 17 ? t('צהריים טובים', 'Good afternoon') : h < 21 ? t('ערב טוב', 'Good evening') : t('לילה טוב', 'Good night');
    const name = String(auth()?.getCurrentUser?.()?.user_metadata?.full_name || auth()?.getCurrentUser?.()?.user_metadata?.name || '').trim().split(/\s+/)[0];
    greet.textContent = part + (name ? ', ' + name : '');
  }

  function render() {
    greeting();
    updateIdentity();
    const tiles = ACTIONS.map(([v, icon, he, enT, dh, de]) =>
      '<button type="button" class="hc-tile" data-go="' + v + '"><span class="hc-ico">' + ic(icon) + '</span><strong>' + esc(t(he, enT)) + '</strong><small>' + esc(t(dh, de)) + '</small></button>').join('');
    let recent;
    if (!state.signedIn) recent = '<p class="hc-empty">' + esc(t('התחבר כדי לראות את הפרויקטים שלך.', 'Sign in to see your projects.')) + '</p>';
    else if (state.loading && !state.items.length) recent = '<p class="hc-empty">' + esc(t('טוען פרויקטים…', 'Loading projects…')) + '</p>';
    else if (state.error) recent = '<p class="hc-empty" data-kind="error">' + esc(state.error) + '</p>';
    else if (!state.items.length) recent = '<p class="hc-empty">' + esc(t('עדיין אין פרויקטים. בחר פעולה למעלה כדי להתחיל.', 'No projects yet. Pick an action above to start.')) + '</p>';
    else recent = '<ul class="hc-list">' + state.items.map((p, i) =>
      '<li><button type="button" class="hc-row" data-i="' + i + '"><span class="hc-ico sm">' + ic(p.icon, 18) + '</span><span class="hc-row-main"><strong>' + esc(p.name) + '</strong><small>' + esc(p.kind) + (p.date ? ' · ' + esc(when(p.date)) : '') + '</small></span>' +
      (p.badge ? '<span class="tag' + (p.live ? ' green-tag' : '') + '">' + esc(p.badge) + '</span>' : '') + '</button></li>').join('') + '</ul>';
    box.innerHTML =
      '<section class="panel hc-recent" id="hcRecent"><h2 class="hc-recent-title">' + esc(t('פרויקטים אחרונים', 'Recent projects')) + '</h2>' + recent + '</section>';
  }

  async function load() {
    const c = auth()?.getClient?.(), u = auth()?.getCurrentUser?.();
    state.signedIn = Boolean(c && u); state.error = '';
    if (!state.signedIn) { state.items = []; render(); return; }
    state.loading = true; render();
    try {
      const [projects, sites, stores] = await Promise.all([
        c.from('website_projects').select('id,name,updated_at,created_at').order('updated_at', { ascending: false }).limit(5),
        c.from('published_sites').select('slug,title,updated_at').order('updated_at', { ascending: false }).limit(5),
        c.from('ecommerce_stores').select('slug,name,status,updated_at').eq('owner_id', u.id).order('updated_at', { ascending: false }).limit(3)
      ]);
      const live = new Set((sites.data || []).map(s => s.title));
      const items = [];
      (stores.data || []).forEach(s => items.push({ type: 'store', icon: 'store', name: s.name || t('החנות שלי', 'My store'), kind: t('חנות אונליין', 'Online store'), date: s.updated_at, badge: s.status === 'published' ? t('מפורסמת', 'Live') : t('טיוטה', 'Draft'), live: s.status === 'published' }));
      (projects.data || []).forEach(p => items.push({ type: 'site', id: p.id, icon: 'layout', name: p.name || t('אתר ללא שם', 'Untitled site'), kind: t('אתר', 'Website'), date: p.updated_at || p.created_at, badge: live.has(p.name) ? t('באוויר', 'Live') : t('טיוטה', 'Draft'), live: live.has(p.name) }));
      items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      state.items = items.slice(0, 6);
      if (projects.error && sites.error && stores.error) state.error = t('לא הצלחנו לטעון פרויקטים. נסה לרענן.', 'Could not load projects. Try refreshing.');
    } catch (_) { state.error = t('לא הצלחנו לטעון פרויקטים. נסה לרענן.', 'Could not load projects. Try refreshing.'); }
    state.loading = false; render();
  }

  box.addEventListener('click', async e => {
    const tile = e.target.closest('.hc-tile');
    if (tile) {
      if (tile.dataset.go === 'projects') { document.getElementById('hcRecent')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      go(tile.dataset.go); return;
    }
    const row = e.target.closest('.hc-row'); if (!row) return;
    const p = state.items[Number(row.dataset.i)]; if (!p) return;
    if (p.type === 'store') { go('store'); return; }
    go('builder');
    try {
      const project = await auth().getWebsiteProject(p.id);
      if (window.NovaBuildSite?.load?.(project)) setTimeout(() => document.querySelector('.builder-preview-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    } catch (_) { /* the builder's own "My websites" list still offers the project */ }
  });
  window.addEventListener('novabuild:auth-state', load);
  window.addEventListener('novabuild:projects-changed', load);
  window.addEventListener('novabuild:language', render);
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="overview"],[data-tab="overview"]')) setTimeout(load, 60); });
  render(); load();
})();
