/* NovaBuild AI: Waze-style easy navigation on phones and tablets (up to 900px wide).
   - A bottom tab bar, always under your thumb: Home · Websites · [Bots, big gold button in the middle] · Promotion · Leads.
   - The middle button opens the bots search (bots-search.js).
   - The top bar stays clean: menu ☰, a big search bar, and the settings gear (account lives in Settings).
   - The floating help button moves up so it never covers the bar. */
(() => {
  const en = () => (document.documentElement.lang || '').startsWith('en');
  const t = (he, e) => en() ? e : he;
  const P = {
    overview: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    builder: 'M3 5h18v14H3zM3 9h18M7 7h.01',
    promote: 'M4 13h3l8 5V6L7 11H4zM18 9a4 4 0 0 1 0 6',
    crm: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0',
    bots: 'M12 3v3M5 9h14v10H5zM9 14h.01M15 14h.01M2 13v3M22 13v3'
  };
  // [view, he, en]
  const TABS = [['overview', 'בית', 'Home'], ['builder', 'אתרים', 'Websites'], ['bots', 'בוטים', 'Bots'], ['promote', 'קידום', 'Promote'], ['crm', 'לידים', 'Leads']];
  const svg = (d, s) => '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';

  const style = document.createElement('style');
  style.textContent = `
.mn-bar{display:none}
@media (max-width:900px){
  .mn-bar{position:fixed;inset-inline:0;bottom:0;z-index:900;display:grid;grid-template-columns:repeat(5,1fr);align-items:end;padding:6px 6px calc(6px + env(safe-area-inset-bottom,0px));background:rgba(11,14,20,.94);backdrop-filter:blur(16px);border-top:1px solid rgba(212,175,106,.22);box-shadow:0 -10px 30px rgba(0,0,0,.35)}
  .mn-tab{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;border:0;border-radius:14px;background:transparent;color:#8a93a8;font:inherit;font-size:11.5px;font-weight:650;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color .15s,transform .15s}
  .mn-tab:active{transform:scale(.94)}
  .mn-tab.on{color:#e3c58a}
  .mn-tab.on svg{filter:drop-shadow(0 0 8px rgba(212,175,106,.45))}
  .mn-mid{position:relative;top:-14px;gap:5px;color:#e3c58a}
  .mn-mid span.mn-orb{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;background:linear-gradient(140deg,#c9a45c,#f0d79c);color:#16120a;border:4px solid #0b0e14;box-shadow:0 10px 26px rgba(201,164,92,.45)}
  body{padding-bottom:calc(80px + env(safe-area-inset-bottom,0px))!important}
  .footer{margin-bottom:8px}
  #nb-help-launcher{bottom:calc(92px + env(safe-area-inset-bottom,0px))!important}
  #nb-help-panel{bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;height:min(600px,calc(100dvh - 150px))!important}
  .topbar .account-quick.is-connected,.topbar .status-dot,.topbar .status-text{display:none!important}
  .bs-trigger{height:44px!important;border-radius:999px!important;font-size:14.5px!important;padding:0 16px!important}
  html body .content{padding-bottom:24px}
  html body button.primary,html body button.secondary{min-height:44px}
}
body.bs-open .mn-bar{display:none}`;
  document.head.append(style);

  const bar = document.createElement('nav');
  bar.className = 'mn-bar';
  TABS.forEach(([view]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.tab = view;
    if (view === 'bots') {
      b.className = 'mn-tab mn-mid';
      b.innerHTML = '<span class="mn-orb">' + svg(P.bots, 26) + '</span><i style="font-style:normal"></i>';
      b.addEventListener('click', () => window.NovaBuildBotsSearch?.open());
    } else {
      b.className = 'mn-tab';
      b.innerHTML = svg(P[view], 24) + '<i style="font-style:normal"></i>';
      b.addEventListener('click', () => window.showView?.(view));
    }
    bar.append(b);
  });
  document.body.append(bar);

  function labels() {
    bar.setAttribute('aria-label', t('ניווט ראשי', 'Main navigation'));
    bar.querySelectorAll('.mn-tab').forEach(b => { const tab = TABS.find(x => x[0] === b.dataset.tab); b.querySelector('i').textContent = t(tab[1], tab[2]); });
  }
  function sync() {
    const active = document.querySelector('.view.active')?.id?.replace('view-', '') || '';
    bar.querySelectorAll('.mn-tab').forEach(b => { const on = b.dataset.tab === active; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  const mo = new MutationObserver(sync);
  document.querySelectorAll('.view').forEach(v => mo.observe(v, { attributes: true, attributeFilter: ['class'] }));
  window.addEventListener('novabuild:language', labels);
  labels(); sync();
})();
