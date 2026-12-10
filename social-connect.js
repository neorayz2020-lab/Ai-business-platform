/* NovaBuild AI: connect a customer's Facebook Page / Instagram Business account through Meta's official login,
   then publish ONLY posts the owner explicitly approves. No tokens ever reach the browser. */
(() => {
  const root = document.getElementById('socialConnect');
  if (!root) return;
  const client = () => window.NovaBuildAuth?.getClient?.();
  const user = () => window.NovaBuildAuth?.getCurrentUser?.();
  let connections = [], message = '', busy = false;
  let photo = { url: '', preview: '', status: '' }; // picture for the next post (uploaded to the owner's own media folder)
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
  // Every server call gives up after 45s, so the screen can never stay stuck on "working…".
  async function call(body, ms = 45000) {
    let timer;
    const timeout = new Promise((_, bad) => { timer = setTimeout(() => bad(new Error('השרת לא ענה בזמן. בדוק את החיבור לאינטרנט ונסה שוב.')), ms); });
    const { data, error } = await Promise.race([client().functions.invoke('social-meta', { body }), timeout]).finally(() => clearTimeout(timer));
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
      message = 'משלים את החיבור באופן מאובטח…'; render();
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
    const { error } = await client().from('social_connections').delete().eq('id', id);
    message = error ? '✗ הניתוק נכשל: ' + error.message : '✓ החשבון נותק.';
    load();
  }
  // Turn any picture into a clean JPEG (max 2048px). This also drops hidden photo data such as GPS location.
  async function toJpeg(file) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    return await new Promise((ok, bad) => cv.toBlob(b => b ? ok(b) : bad(new Error('ההמרה נכשלה')), 'image/jpeg', 0.9));
  }
  async function uploadPhoto(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif|heic|heif)$/i.test(file.type)) { photo = { url: '', preview: '', status: '✗ אפשר להעלות רק תמונה (JPG, PNG, WEBP).' }; return render(); }
    if (file.size > 15 * 1024 * 1024) { photo = { url: '', preview: '', status: '✗ התמונה גדולה מדי (עד 15MB).' }; return render(); }
    const u = user(), c = client();
    if (!u || !c?.storage) { photo = { url: '', preview: '', status: '✗ צריך להתחבר לחשבון כדי להעלות תמונה.' }; return render(); }
    photo = { url: '', preview: '', status: 'מעלה תמונה…' }; busy = true; render();
    try {
      const blob = await toJpeg(file);
      const path = u.id + '/social-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      const { error } = await c.storage.from('media').upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (error) throw error;
      const url = c.storage.from('media').getPublicUrl(path).data.publicUrl;
      photo = { url, preview: URL.createObjectURL(blob), status: '✓ התמונה מוכנה לפוסט' };
    } catch (e) { photo = { url: '', preview: '', status: '✗ העלאת התמונה נכשלה: ' + (e.message || 'שגיאה') }; }
    busy = false; render();
  }
  const label = c => (c.platform === 'instagram' ? 'Instagram ' : 'Facebook ') + c.account_name;
  async function publish(form) {
    const f = new FormData(form);
    const targets = connections.filter(c => f.getAll('targets').includes(c.id));
    const text = String(f.get('text') || '').trim();
    const imageUrl = photo.url || String(f.get('imageUrl') || '').trim();
    if (!targets.length) { message = 'בחר לפחות חשבון אחד לפרסום.'; return render(); }
    if (!text) { message = 'כתוב טקסט לפוסט.'; return render(); }
    if (!imageUrl && targets.some(c => c.platform === 'instagram')) { message = 'באינסטגרם חובה תמונה. העלה תמונה או בטל את הסימון של אינסטגרם.'; return render(); }
    if (!f.get('approved')) { message = 'כדי לפרסם צריך לסמן אישור מפורש.'; return render(); }
    busy = true;
    const results = [];
    for (const [i, c] of targets.entries()) {
      message = 'מפרסם ב-' + label(c) + '… (' + (i + 1) + ' מתוך ' + targets.length + ')'; render();
      try {
        const r = await call({ action: 'publish', approved: true, connectionId: c.id, text, imageUrl }, 90000);
        results.push('✓ ' + label(c) + ': פורסם' + (imageUrl ? ' עם תמונה' : '') + (r.externalId ? ' (מזהה ' + r.externalId + ')' : ''));
      } catch (e) { results.push('✗ ' + label(c) + ': ' + e.message); }
    }
    const allOk = results.every(r => r.startsWith('✓'));
    message = results.join('\n');
    if (allOk) { photo = { url: '', preview: '', status: '' }; const t = root.querySelector('#socialText'); if (t) t.value = ''; const l = root.querySelector('#socialImage'); if (l) l.value = ''; }
    busy = false; render();
  }
  function render() {
    // Keep what the owner already typed when the panel redraws (for example after a picture upload).
    const boxes = [...root.querySelectorAll('input[name=targets]')];
    const draft = { targets: boxes.length ? boxes.filter(b => b.checked).map(b => b.value) : null, text: root.querySelector('#socialText')?.value, link: root.querySelector('#socialImage')?.value };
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
        el('fieldset', { class: 'sc-targets' }, el('legend', { text: 'לאן לפרסם? (אפשר לבחור כמה)' }),
          connections.map((c, i) => el('label', { class: 'check-row' }, el('input', { type: 'checkbox', name: 'targets', value: c.id, checked: draft.targets ? draft.targets.includes(c.id) : i === 0 }), ' ' + label(c)))),
        el('label', { for: 'socialText', text: 'טקסט הפוסט' }), el('textarea', { id: 'socialText', name: 'text', rows: '4', maxlength: '2000', required: true, placeholder: 'כתוב את הפוסט, או הדבק טיוטה שה-AI הכין' }),
        el('label', { for: 'socialPhoto', text: 'תמונה לפוסט (חובה באינסטגרם, לא חובה בפייסבוק)' }),
        el('div', { class: 'sc-photo' },
          photo.preview ? el('img', { src: photo.preview, alt: 'תצוגה מקדימה של התמונה' }) : null,
          el('label', { class: 'secondary sc-photo-btn', for: 'socialPhoto', text: photo.url ? 'החלף תמונה' : '📷 העלה תמונה' }),
          el('input', { id: 'socialPhoto', type: 'file', accept: 'image/*', hidden: true, style: 'display:none', onchange: e => uploadPhoto(e.target.files?.[0]) }),
          photo.url ? el('button', { class: 'secondary', type: 'button', onclick: () => { photo = { url: '', preview: '', status: '' }; render(); }, text: 'הסר' }) : null),
        photo.status ? el('p', { class: 'fine-print', text: photo.status }) : null,
        photo.url ? null : el('details', { class: 'sc-photo-link' }, el('summary', { text: 'או הדבק קישור לתמונה' }), el('input', { id: 'socialImage', name: 'imageUrl', type: 'url', placeholder: 'https://…', 'aria-label': 'קישור לתמונה' })),
        el('label', { class: 'check-row' }, el('input', { type: 'checkbox', name: 'approved' }), ' אני מאשר/ת לפרסם את הפוסט הזה עכשיו'),
        el('button', { class: 'primary', type: 'submit', disabled: busy, text: 'פרסם' }));
      root.append(form);
      if (draft.text) form.querySelector('#socialText').value = draft.text;
      if (draft.link && form.querySelector('#socialImage')) form.querySelector('#socialImage').value = draft.link;
    }
    if (message) root.append(el('p', { class: 'gh-msg', style: 'white-space:pre-line', role: 'status', text: message }));
  }
  window.addEventListener('novabuild:subscription', load);
  window.addEventListener('novabuild:cn-ready', paintCards);
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="account"],[data-view="connections"]')) setTimeout(load, 50); });
  // Coming back from Meta's login: open the connections page so the result message is visible, then clean the address bar.
  if (returnedStatus) setTimeout(() => {
    if (typeof window.showView === 'function') window.showView('connections');
    else document.querySelector('[data-view="connections"]')?.click();
  }, 300);
  // Coming back with the browser's Back button from Meta: the page is restored as it was, so unlock the buttons.
  window.addEventListener('pageshow', e => { if (e.persisted) { busy = false; render(); load(); } });
  render(); setTimeout(load, 800);
})();
