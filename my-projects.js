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

  let busy = false;
  let latestRender = 0;
  async function render(message) {
    const request = ++latestRender;
    const user = auth()?.getCurrentUser?.();
    if (!user || !auth()?.listWebsiteProjects) {
      panel.classList.add('hidden');
      panel.replaceChildren();
      return;
    }
    let projects = [];
    let loadFailed = false;
    try { projects = await auth().listWebsiteProjects(); }
    catch (_) { loadFailed = true; }
    if (request !== latestRender || auth()?.getCurrentUser?.()?.id !== user.id) return;
    panel.classList.remove('hidden');
    panel.replaceChildren(...[
      el('div', { class: 'section-heading' }, el('div', {}, el('h3', { text: t('האתרים שלי', 'My websites') }),
        el('p', { class: 'muted', text: loadFailed ? t('לא הצלחנו לטעון את האתרים השמורים. אפשר לנסות שוב.', 'Could not load your saved websites. Please try again.') : projects.length ? t('פתח אתר שמור כדי להמשיך לערוך, לפרסם או להוריד.', 'Open a saved site to keep editing, publish or download it.') : t('עוד אין אתרים שמורים. אחרי שבונים אתר, לוחצים "שמירה לחשבון".', 'No saved websites yet. After building a site, tap "Save to account".') }))),
      loadFailed ? el('button', { class: 'secondary', type: 'button', text: t('נסו שוב', 'Try again'),
        onclick: async event => {
          const button = event.currentTarget;
          button.disabled = true;
          try { await render(); }
          finally { if (button.isConnected) button.disabled = false; }
        } }) : null,
      projects.length ? el('ul', { class: 'mp-list' }, projects.map(p => el('li', { class: 'mp-row' },
        el('div', { class: 'mp-info' }, el('strong', { text: p.name || t('אתר ללא שם', 'Untitled website') }), el('small', { text: when(p.updated_at || p.created_at) })),
        el('div', { class: 'mp-actions' },
          el('button', { class: 'secondary', type: 'button', text: t('פתח', 'Open'), onclick: () => open(p.id) }),
          el('button', { class: 'mp-delete', type: 'button', text: t('מחק', 'Delete'), 'aria-label': t('מחק את ', 'Delete ') + (p.name || ''), onclick: () => remove(p) }))))) : null,
      message ? el('p', { class: 'fine-print', role: 'status', text: message }) : null
    ].filter(Boolean));
  }
  async function open(id) {
    if (busy) return; busy = true;
    try {
      const project = await auth().getWebsiteProject(id);
      if (!window.NovaBuildSite?.load?.(project)) throw new Error(t('האתר השמור ריק.', 'The saved site is empty.'));
      document.querySelector('.builder-preview-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { render(e.message); }
    busy = false;
  }
  async function remove(p) {
    if (!window.confirm(t('למחוק את "' + (p.name || '') + '"? אתר שכבר פורסם באינטרנט לא יימחק.', 'Delete "' + (p.name || '') + '"? A site that is already published stays online.'))) return;
    try { await auth().deleteWebsiteProject(p.id); render(t('האתר נמחק.', 'Deleted.')); }
    catch (e) { render(e.message); }
  }

  window.addEventListener('novabuild:projects-changed', () => render());
  window.addEventListener('novabuild:subscription', () => render());
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="builder"]')) setTimeout(() => render(), 50); });
  setTimeout(() => render(), 1200);
})();
