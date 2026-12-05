/* NovaBuild AI: "My websites" — the signed-in user's saved website projects, shown at the top of the
   website builder. Open one to keep editing / publish it again, or delete it. Data: website_projects (RLS: owner only). */
(() => {
  const view = document.getElementById('view-builder');
  if (!view) return;
  const auth = () => window.NovaBuildAuth;
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
  const t = (h, e) => he() ? h : e;

  const panel = document.createElement('div');
  panel.className = 'panel my-projects hidden';
  panel.id = 'myProjects';
  const heading = view.querySelector('.page-heading');
  if (heading) heading.after(panel); else view.prepend(panel);

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().forEach(k => k && n.append(k));
    return n;
  };
  const when = iso => { try { return new Date(iso).toLocaleDateString(he() ? 'he-IL' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return ''; } };

  let busy = false, highlightId = '';
  const isHttps = u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || ''));
  const thumbOf = st => {
    const i = (st && st.images) || {}, d = (st && st.design && st.design.images) || {};
    return [i.hero, d.hero, ...(Array.isArray(i.gallery) ? i.gallery : []), ...(Array.isArray(d.gallery) ? d.gallery : []), d.about].find(isHttps) || '';
  };
  function card(p) {
    const st = p.settings || {}, slug = typeof st.publishedSlug === 'string' ? st.publishedSlug : '';
    const thumb = thumbOf(st), name = p.name || t('אתר ללא שם', 'Untitled website');
    const current = window.NovaBuildSite?.getProjectId?.() === p.id;
    return el('li', { class: 'mp-card' + (p.id === highlightId ? ' mp-new' : '') + (current ? ' mp-current' : '') },
      el('button', { class: 'mp-thumb', type: 'button', 'aria-label': t('פתח לעריכה: ', 'Open to edit: ') + name, onclick: () => open(p.id) },
        thumb ? el('img', { src: thumb, alt: '', loading: 'lazy' }) : el('span', { class: 'mp-mono', text: (name.trim()[0] || 'N').toUpperCase() }),
        el('span', { class: 'mp-badge ' + (slug ? 'live' : 'draft'), text: slug ? t('● באוויר', '● Live') : t('טיוטה', 'Draft') }),
        p.id === highlightId ? el('span', { class: 'mp-badge new', text: t('חדש ✓', 'New ✓') }) : null),
      el('div', { class: 'mp-body' },
        el('strong', { text: name }),
        el('small', { class: 'muted', text: (current ? t('פתוח עכשיו · ', 'Open now · ') : '') + t('עודכן ', 'Updated ') + when(p.updated_at || p.created_at) }),
        el('div', { class: 'mp-actions' },
          el('button', { class: 'primary mp-open', type: 'button', text: t('פתח לעריכה', 'Open & edit'), onclick: () => open(p.id) }),
          slug ? el('a', { class: 'secondary mp-view', href: '/s/' + slug, target: '_blank', rel: 'noopener', text: t('צפה באתר', 'View site') }) : null,
          el('button', { class: 'mp-delete', type: 'button', text: t('מחק', 'Delete'), 'aria-label': t('מחק את ', 'Delete ') + name, onclick: () => remove(p) }))));
  }
  async function render(message) {
    const user = auth()?.getCurrentUser?.();
    if (!user || !auth()?.listWebsiteProjects) { panel.classList.add('hidden'); return; }
    let projects = [];
    try { projects = await auth().listWebsiteProjects(); }
    catch (e) { message = t('לא הצלחתי לטעון את האתרים השמורים: ', 'Could not load your saved websites: ') + e.message; }
    panel.classList.remove('hidden');
    panel.replaceChildren(...[
      el('div', { class: 'mp-head' },
        el('h2', { text: t('🗂️ האתרים שלי', '🗂️ My websites') + (projects.length ? ' (' + projects.length + ')' : '') }),
        el('p', { class: 'muted', text: projects.length ? t('כל אתר שנבנה נשמר כאן אוטומטית. לחצו על אתר כדי להמשיך לערוך, לפרסם או לעדכן אותו.', 'Every site you build is saved here automatically. Tap one to keep editing, publish or update it.') : t('עוד אין אתרים. האתר הראשון שתבנו יישמר כאן אוטומטית.', 'No websites yet. Your first one will be saved here automatically.') })),
      projects.length ? el('ul', { class: 'mp-grid' }, projects.map(card)) : null,
      message ? el('p', { class: 'fine-print', role: 'status', text: message }) : null
    ].filter(Boolean));
  }
  async function open(id) {
    if (busy) return; busy = true;
    try {
      const project = await auth().getWebsiteProject(id);
      if (!window.NovaBuildSite?.load?.(project)) throw new Error(t('האתר השמור ריק.', 'The saved site is empty.'));
      document.querySelector('.builder-preview-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      render();
    } catch (e) { render(e.message); }
    busy = false;
  }
  async function remove(p) {
    if (!window.confirm(t('למחוק את "' + (p.name || '') + '"? אתר שכבר פורסם באינטרנט לא יימחק.', 'Delete "' + (p.name || '') + '"? A site that is already published stays online.'))) return;
    try { await auth().deleteWebsiteProject(p.id); render(t('האתר נמחק.', 'Deleted.')); }
    catch (e) { render(e.message); }
  }

  window.addEventListener('novabuild:projects-changed', e => { if (e.detail?.isNew) { highlightId = e.detail.id; setTimeout(() => { highlightId = ''; }, 60000); } render(); });
  window.addEventListener('novabuild:subscription', () => render());
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="builder"]')) setTimeout(() => render(), 50); });
  setTimeout(() => render(), 1200);
})();
