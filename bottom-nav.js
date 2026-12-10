/* NovaBuild: bottom tab bar on phones (≤820px). Five thumb-reachable tabs; "עוד" opens the full side menu.
   It only calls the app's own showView() / menu button and mirrors the side menu's active screen, so every
   screen, link and redirect keeps working exactly as before. Hidden on desktop (side menu stays). */
(() => {
  if (document.getElementById('nbTabBar')) return;
  const TABS = [
    ['overview', 'home', 'בית', 'Home'],
    ['promote', 'megaphone', 'קידום', 'Promote'],
    ['builder', 'layout', 'אתרים', 'Sites'],
    ['store', 'store', 'חנות', 'Store'],
    ['more', 'menu', 'עוד', 'More']
  ];
  const en = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') === 'en';
  const icon = n => window.NovaBuildIcons?.svg(n, 22) || '';
  const bar = document.createElement('nav');
  bar.id = 'nbTabBar'; bar.className = 'nb-tabbar'; bar.setAttribute('aria-label', 'ניווט מהיר');
  bar.innerHTML = TABS.map(([v, ic]) => '<button type="button" class="nb-tab" data-tab="' + v + '">' + icon(ic) + '<span></span></button>').join('');
  document.body.append(bar);
  document.body.classList.add('has-tabbar');

  const label = () => {
    bar.querySelectorAll('.nb-tab').forEach(b => { const t = TABS.find(x => x[0] === b.dataset.tab); b.querySelector('span').textContent = en() ? t[3] : t[2]; b.setAttribute('aria-label', en() ? t[3] : t[2]); });
    bar.setAttribute('aria-label', en() ? 'Quick navigation' : 'ניווט מהיר');
  };
  const sync = () => {
    const active = document.querySelector('.view.active')?.id?.replace('view-', '') || 'overview';
    const tab = ({ seo: 'builder', leadbot: 'crm', adstrategy: 'promote', connections: 'promote', growth: 'promote', marketing: 'promote', ads: 'promote' })[active] || active;
    const known = TABS.some(t => t[0] === tab);
    bar.querySelectorAll('.nb-tab').forEach(b => { const on = known ? b.dataset.tab === tab : b.dataset.tab === 'more'; b.classList.toggle('active', on); b.toggleAttribute('aria-current', on); });
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('.nb-tab'); if (!b) return;
    if (b.dataset.tab === 'more') { document.getElementById('menuToggle')?.click(); return; }
    // Same path as the side menu, so every screen's own "opened" handlers run too.
    const nav = document.querySelector('#sidebar .nav-item[data-view="' + b.dataset.tab + '"]');
    if (nav) nav.click(); else window.showView?.(b.dataset.tab);
    document.getElementById('sidebar')?.classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
  // Follow screen changes made anywhere (menu, search, assistant, links).
  new MutationObserver(sync).observe(document.querySelector('.content') || document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('novabuild:language', label);
  label(); sync();
})();
