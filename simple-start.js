/* NovaBuild AI: one-step start. Two short fields -> opens the website builder pre-filled and starts the AI. */
(() => {
  const form = document.getElementById('simpleStartForm');
  if (!form) return;
  const go = view => document.querySelector('.nav-item[data-view="' + view + '"]')?.click();
  const msg = document.getElementById('ssMsg');
  try { const b = localStorage.getItem('nb-biz-name'); const f = document.getElementById('ssName'); if (b && f && !f.value) f.value = b; } catch (_) {}
  const say = (t, kind) => { msg.textContent = t; msg.dataset.kind = kind || 'info'; };

  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = document.getElementById('ssName').value.trim();
    const what = document.getElementById('ssWhat').value.trim();
    if (!name && !what) { say('כתוב לפחות שם עסק או כמה מילים על מה שאתה עושה.', 'error'); return; }
    if (!window.NovaBuildAuth?.getCurrentUser?.()) {
      say('כדי לבנות אתר צריך להתחבר. עובר לדף ההתחברות…', 'error');
      setTimeout(() => go('account'), 900); return;
    }
    go('builder');
    document.getElementById('siteName').value = name;
    document.getElementById('siteBrief').value = what;
    document.getElementById('siteName').dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(() => {
      document.getElementById('makeAIWebsite')?.click();
      document.getElementById('sitePreview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
  });
  document.querySelectorAll('.simple-card[data-go]').forEach(button => button.addEventListener('click', () => {
    const target = button.dataset.go;
    if (target === 'help') document.getElementById('nb-help-launcher')?.click(); else go(target);
  }));
  document.getElementById('sxAsk')?.addEventListener('click', () => document.getElementById('nb-help-launcher')?.click());
  // keep the "more tools" group open when one of its pages is active
  document.querySelectorAll('.nav-more .nav-item').forEach(b => b.addEventListener('click', () => { document.querySelector('.nav-more')?.setAttribute('open', ''); }));
})();
