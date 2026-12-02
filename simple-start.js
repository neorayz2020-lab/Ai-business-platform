/* NovaBuild AI: home hub. One free-text box. Simple keyword routing (no AI call here) sends the request to the right tool;
   website requests open the builder pre-filled and start the AI. Also lists the user's published sites (real data only). */
(() => {
  const form = document.getElementById('quickPrompt');
  const text = document.getElementById('quickPromptText');
  if (!form || !text) return;
  const go = view => document.querySelector('.nav-item[data-view="' + view + '"]')?.click();
  const msg = document.getElementById('ssMsg');
  const say = (t, kind) => { if (msg) { msg.textContent = t; msg.dataset.kind = kind || 'info'; } };
  const ROUTES = [
    [/לוגו|פוסט|תמונה|עיצוב גרפי|באנר|logo|post\b|image|banner/i, 'creative'],
    [/איפה.*(לפרסם|כדאי)|פרסום|קמפיין|תקציב|מודעות|ads?\b|campaign|advertis/i, 'adstrategy'],
    [/לידים|לקוחות פוטנציאליים|crm|leads?\b/i, 'crm'],
    [/אבטחה|סייבר|security/i, 'security'],
    [/וואטסאפ|whatsapp|בוט לקוחות/i, 'leadbot']
  ];
  const BUILD = /אתר|דף נחיתה|חנות|website|site\b|landing|store|shop/i;

  // Capture phase: runs before the older manager-AI handler, which stays untouched for other pages.
  document.addEventListener('submit', event => {
    if (event.target !== form) return;
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    const value = text.value.trim();
    if (value.length < 3) { say('כתוב כמה מילים על מה שאתה צריך.', 'error'); return; }
    const route = !BUILD.test(value) && ROUTES.find(([re]) => re.test(value));
    if (route) { say('', 'info'); go(route[1]); return; }
    if (!window.NovaBuildAuth?.getCurrentUser?.()) { say('כדי לבנות אתר צריך להתחבר. עובר לדף ההתחברות…', 'error'); setTimeout(() => go('account'), 900); return; }
    go('builder');
    const brief = document.getElementById('siteBrief'), name = document.getElementById('siteName');
    if (brief) brief.value = value;
    if (name) { name.value = ''; name.dispatchEvent(new Event('input', { bubbles: true })); }
    setTimeout(() => { document.getElementById('makeAIWebsite')?.click(); document.getElementById('sitePreview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 250);
  }, true);

  document.querySelectorAll('.sx-chip').forEach(b => b.addEventListener('click', () => { text.value = b.dataset.text || ''; text.focus(); }));
  document.getElementById('sxAsk')?.addEventListener('click', () => document.getElementById('nb-help-launcher')?.click());

  // My work: published sites of the signed-in user.
  const sec = document.getElementById('myWork'), list = document.getElementById('myWorkList');
  async function loadWork() {
    const c = window.NovaBuildAuth?.getClient?.();
    if (!sec || !list || !c || !window.NovaBuildAuth?.getCurrentUser?.()) { if (sec) sec.hidden = true; return; }
    const { data } = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(6);
    list.replaceChildren();
    (data || []).forEach(s => {
      const a = document.createElement('a'); a.className = 'sx-work-item'; a.href = location.origin + '/s/' + s.slug; a.target = '_blank'; a.rel = 'noopener';
      const t = document.createElement('b'); t.textContent = s.title || s.slug;
      const u = document.createElement('span'); u.textContent = '/s/' + s.slug; u.dir = 'ltr';
      a.append(t, u); list.append(a);
    });
    sec.hidden = !(data || []).length;
  }
  let last = null; setInterval(() => { const id = window.NovaBuildAuth?.getCurrentUser?.()?.id || null; if (id !== last) { last = id; loadWork(); } }, 1500);
  window.addEventListener('novabuild:subscription', loadWork);
  document.querySelectorAll('.nav-more .nav-item').forEach(b => b.addEventListener('click', () => { document.querySelector('.nav-more')?.setAttribute('open', ''); }));
})();
