/* NovaBuild AI: connect a customer's Facebook Page / Instagram Business account through Meta's official login,
   then publish ONLY posts the owner explicitly approves. No tokens ever reach the browser. */
(() => {
  const root = document.getElementById('socialConnect');
  if (!root) return;
  const client = () => window.NovaBuildAuth?.getClient?.();
  const user = () => window.NovaBuildAuth?.getCurrentUser?.();
  let connections = [], message = '', busy = false;
  // Coming back from Meta: read the one-time claim from the address fragment and remove it from the address bar right away.
  const returnedStatus = new URLSearchParams(location.search).get('social');
  const claimMatch = /(?:^#|&)claim=([A-Za-z0-9_-]{40,60})(?:&|$)/.exec(location.hash || '');
  let pendingClaim = returnedStatus === 'review' && claimMatch ? claimMatch[1] : '';
  if (returnedStatus) history.replaceState(null, '', location.pathname);

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(k => k && n.append(k.nodeType ? k : document.createTextNode(String(k))));
    return n;
  };
  async function call(body) {
    const { data, error } = await client().functions.invoke('social-meta', { body });
    if (error) {
      let msg = error.message || 'שגיאה';
      try { const j = await error.context.json(); msg = j.error || msg; } catch (_) {}
      throw new Error(msg);
    }
    return data;
  }
  let serverReady = null; // null = unknown, true/false = answer from the server's ping
  // Show the REAL status on the Facebook / Instagram cards of the connections page.
  function paintCards() {
    document.querySelectorAll('.cn-card[data-net]').forEach(card => {
      const mine = connections.filter(c => c.platform === card.dataset.net);
      const em = card.querySelector('em');
      card.classList.remove('cn-live', 'cn-off', 'cn-wait');
      if (mine.length) { card.classList.add('cn-live'); em.textContent = '✓ מחובר · ' + mine.map(c => c.account_name).join(', '); }
      else if (serverReady === false) { card.classList.add('cn-wait'); em.textContent = 'עוד לא הופעל'; }
      else { card.classList.add('cn-off'); em.textContent = 'לא מחובר · לחץ לחיבור'; }
      // The Facebook / Instagram cards are buttons: they start Meta's official login (the same as the button in the panel below).
      if (!card.dataset.cnClickable) {
        card.dataset.cnClickable = '1';
        card.setAttribute('role', 'button'); card.tabIndex = 0; card.style.cursor = 'pointer';
        const go = () => {
          if (!user()) { message = 'התחבר לחשבון כדי לחבר רשתות חברתיות.'; render(); root.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
          if (serverReady === false) { root.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
          if (!busy) connect();
        };
        card.addEventListener('click', go);
        card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      }
      card.setAttribute('aria-label', (card.dataset.net === 'instagram' ? 'Instagram' : 'Facebook') + ': ' + em.textContent);
    });
  }
  async function load() {
    if (!client() || !user()) { connections = []; paintCards(); return render(); }
    const { data } = await client().from('social_connections').select('id,platform,account_name,status').eq('status', 'active').order('created_at');
    connections = data || [];
    if (pendingClaim) {
      const claim = pendingClaim; pendingClaim = '';
      try {
        const r = await call({ action: 'finalize', claim });
        message = '✓ חובר בהצלחה: ' + (r.accounts || []).join(', ');
        const fresh = await client().from('social_connections').select('id,platform,account_name,status').eq('status', 'active').order('created_at');
        connections = fresh.data || connections;
      } catch (e) { message = '✗ ' + e.message; }
    }
    if (serverReady === null) { try { serverReady = !!(await call({ action: 'ping' })).configured; } catch (_) { serverReady = null; } }
    paintCards(); render();
  }
  async function connect() {
    busy = true; message = ''; render();
    try { const { url } = await call({ action: 'start' }); window.location.href = url; return; }
    catch (e) { message = e.message; }
    busy = false; render();
  }
  async function disconnect(id) {
    if (!window.confirm('לנתק את החשבון? הפרסום באמצעותו ייפסק.')) return;
    await client().from('social_connections').delete().eq('id', id); load();
  }
  async function publish(form) {
    const f = new FormData(form);
    if (!f.get('approved')) { message = 'כדי לפרסם צריך לסמן אישור מפורש.'; return render(); }
    busy = true; message = 'מפרסם…'; render();
    try {
      const r = await call({ action: 'publish', approved: true, connectionId: f.get('connectionId'), text: f.get('text'), imageUrl: f.get('imageUrl') });
      message = '✓ פורסם בהצלחה (מזהה ' + r.externalId + ').';
    } catch (e) { message = '✗ ' + e.message; }
    busy = false; render();
  }
  function render() {
    root.replaceChildren();
    root.append(el('p', { class: 'muted', text: 'חבר את דף הפייסבוק או חשבון האינסטגרם העסקי דרך ההתחברות הרשמית של Meta. שום פוסט לא יפורסם בלי אישור מפורש שלך על כל פוסט.' }));
    if (!user()) { root.append(el('p', { class: 'fine-print', text: 'התחבר לחשבון כדי לחבר רשתות חברתיות.' })); return; }
    const flash = {
      review: pendingClaim ? 'משלים את החיבור באופן מאובטח…' : '',
      denied: 'ביטלת את האישור ב-Meta.',
      failed: 'החיבור נכשל. נסה שוב.',
      expired: 'תוקף החיבור פג או שכבר נוצל. לחץ שוב על "חבר".',
      no_pages: 'Meta לא החזיר אף עמוד פייסבוק. לחץ שוב על "חבר" וודא שסימנת את העמודים שלך במסך של Meta.',
    }[returnedStatus];
    if (flash && !message) root.append(el('p', { class: 'auth-message', text: flash }));
    if (serverReady === false) root.append(el('p', { class: 'fine-print', text: 'החיבור לפייסבוק ואינסטגרם עוד לא הופעל במערכת. נעדכן כאן ברגע שהוא יהיה זמין.' }));
    else root.append(el('div', { class: 'gh-actions' }, el('button', { class: 'primary', type: 'button', disabled: busy, onclick: connect, text: 'חבר פייסבוק / אינסטגרם' })));
    if (connections.length) {
      root.append(el('ul', { class: 'sc-list' }, connections.map(c => el('li', { class: 'sc-row sc-ok' }, el('span', { class: 'sc-icon', text: '✓' }), el('div', {}, el('strong', { text: (c.platform === 'instagram' ? 'Instagram ' : 'Facebook ') + c.account_name })), el('button', { class: 'secondary', type: 'button', onclick: () => disconnect(c.id), text: 'נתק' })))));
      const form = el('form', { onsubmit: e => { e.preventDefault(); publish(e.target); } },
        el('label', { for: 'socialTarget', text: 'לאן לפרסם?' }),
        el('select', { id: 'socialTarget', name: 'connectionId' }, connections.map(c => el('option', { value: c.id, text: (c.platform === 'instagram' ? 'Instagram ' : 'Facebook ') + c.account_name }))),
        el('label', { for: 'socialText', text: 'טקסט הפוסט' }), el('textarea', { id: 'socialText', name: 'text', rows: '4', maxlength: '2000', required: true, placeholder: 'כתוב את הפוסט, או הדבק טיוטה שה-AI הכין' }),
        el('label', { for: 'socialImage', text: 'כתובת תמונה (חובה באינסטגרם, https)' }), el('input', { id: 'socialImage', name: 'imageUrl', type: 'url', placeholder: 'https://…' }),
        el('label', { class: 'check-row' }, el('input', { type: 'checkbox', name: 'approved' }), ' אני מאשר/ת לפרסם את הפוסט הזה עכשיו'),
        el('button', { class: 'primary', type: 'submit', disabled: busy, text: 'פרסם' }));
      root.append(form);
    }
    if (message) root.append(el('p', { class: 'gh-msg', text: message }));
  }
  window.addEventListener('novabuild:subscription', load);
  window.addEventListener('novabuild:cn-ready', paintCards);
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="account"],[data-view="connections"]')) setTimeout(load, 50); });
  // Coming back from Meta's login: open the connections page so the result message is visible, then clean the address bar.
  if (returnedStatus) setTimeout(() => {
    if (typeof window.showView === 'function') window.showView('connections');
    else document.querySelector('[data-view="connections"]')?.click();
  }, 300);
  render(); setTimeout(load, 800);
})();
