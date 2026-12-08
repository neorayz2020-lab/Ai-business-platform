/* NovaBuild AI: media library for the Design Studio. Saves the finished logo / ad image (the canvas)
   to Supabase Storage bucket "media" under <user_id>/, lists the user's saved images, and lets them
   download, delete, or use an image as the hero picture of their website. Storage RLS: owner's folder only. */
(() => {
  const canvas = document.getElementById('creativeCanvas');
  const download = document.getElementById('downloadCreative');
  const view = document.getElementById('view-creative');
  if (!canvas || !download || !view) return;
  const auth = () => window.NovaBuildAuth;
  const client = () => auth()?.getClient?.();
  const user = () => auth()?.getCurrentUser?.();
  const BUCKET = 'media';

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().filter(Boolean).forEach(k => n.append(k));
    return n;
  };

  // "Save to library" button next to the PNG download button
  const save = el('button', { class: 'secondary', type: 'button', id: 'saveCreativeToLibrary', text: 'שמירה לספרייה' });
  save.disabled = true;
  download.after(save);
  new MutationObserver(() => { save.disabled = download.disabled; }).observe(download, { attributes: true, attributeFilter: ['disabled'] });
  const status = el('p', { class: 'fine-print', role: 'status', 'aria-live': 'polite' });
  save.after(status);

  const panel = el('div', { class: 'panel media-library hidden', id: 'mediaLibrary' });
  view.append(panel);

  const publicUrl = path => client().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  // Upload photos straight from the phone (camera roll / camera). Resized in the browser to max 2000px JPEG
  // (this also converts iPhone HEIC photos), saved in the owner's own folder.
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('לא הצלחתי לקרוא את התמונה. נסה תמונה אחרת.')); i.src = url; });
      const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * scale); cv.height = Math.round(img.naturalHeight * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.84));
      if (!blob || blob.size > 4.8 * 1024 * 1024) throw new Error('התמונה גדולה מדי.');
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }
  const fileInput = el('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  fileInput.multiple = true;
  document.body.append(fileInput);
  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files].slice(0, 10); fileInput.value = '';
    const u = user(), c = client();
    if (!files.length) return;
    if (!u || !c?.storage) { render('צריך להתחבר לחשבון כדי להעלות תמונות.'); return; }
    let done = 0, err = '';
    for (const f of files) {
      render('מעלה תמונה ' + (done + 1) + ' מתוך ' + files.length + '…');
      try {
        const blob = await shrink(f);
        const path = u.id + '/upload-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
        const { error } = await c.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
        if (error) throw error;
        done++;
      } catch (e) { err = e.message || String(e); }
    }
    render(done ? done + ' תמונות הועלו לספרייה ✓' + (err ? ' (חלק נכשלו: ' + err + ')' : '') : 'ההעלאה נכשלה: ' + err);
  });
  function addToGallery(url) {
    const field = document.getElementById('siteGallery'); if (!field) return;
    let list = []; try { list = JSON.parse(field.value || '[]'); } catch (_) {}
    if (!Array.isArray(list)) list = [];
    if (list.includes(url)) { render('התמונה כבר בגלריה של האתר.'); return; }
    if (list.length >= 8) { render('בגלריה יש כבר 8 תמונות (המקסימום).'); return; }
    field.value = JSON.stringify([...list, url]); field.dispatchEvent(new Event('input', { bubbles: true }));
    render('נוספה לגלריית האתר ✓ (תופיע אחרי "צור אתר" או בתצוגה)');
  }

  async function render(message) {
    const u = user(), c = client();
    if (!u || !c?.storage) { panel.classList.add('hidden'); return; }
    let files = [];
    try {
      const { data, error } = await c.storage.from(BUCKET).list(u.id, { limit: 60, sortBy: { column: 'created_at', order: 'desc' } });
      if (error) throw error;
      files = (data || []).filter(f => f.name && !f.name.startsWith('.'));
    } catch (e) { message = 'לא הצלחתי לטעון את הספרייה: ' + (e.message || e); }
    panel.classList.remove('hidden');
    panel.replaceChildren(...[
      el('div', { class: 'section-heading' }, el('div', {}, el('h3', { text: 'ספריית המדיה שלי' }),
        el('p', { class: 'muted', text: files.length ? 'לוגואים ותמונות ששמרת. אפשר להוריד, למחוק או להשתמש בתמונה כתמונה הראשית של האתר.' : 'עוד אין תמונות שמורות. אחרי שיוצרים עיצוב, לוחצים "שמירה לספרייה".' }))),
      el('div', { class: 'ml-upload' }, el('button', { class: 'primary', type: 'button', text: '⬆ העלאת תמונות מהטלפון', onclick: () => fileInput.click() }), el('span', { class: 'muted', text: 'עד 10 בכל פעם · לוגו, מוצרים, עבודות' })),
      files.length ? el('div', { class: 'ml-grid' }, files.map(f => {
        const path = u.id + '/' + f.name, url = publicUrl(path);
        return el('figure', { class: 'ml-item' },
          el('img', { src: url, alt: 'עיצוב שמור', loading: 'lazy' }),
          el('figcaption', {},
            el('a', { href: url, download: f.name, target: '_blank', rel: 'noopener', text: 'הורדה' }),
            el('button', { type: 'button', text: 'ראשית', title: 'להשתמש כתמונה הראשית של האתר', onclick: () => useOnSite(url) }),
            el('button', { type: 'button', text: 'לגלריה', title: 'להוסיף לגלריית העבודות באתר', onclick: () => addToGallery(url) }),
            el('button', { type: 'button', class: 'ml-delete', text: 'מחק', onclick: () => remove(path) })));
      })) : null,
      message ? el('p', { class: 'fine-print', role: 'status', text: message }) : null
    ].filter(Boolean));
  }

  function useOnSite(url) {
    const field = document.getElementById('siteImage');
    if (!field) return;
    field.value = url;
    document.querySelector('.nav-item[data-view="builder"]')?.click();
    const adv = document.getElementById('nb-advanced-settings'); if (adv && 'open' in adv) adv.open = true;
    setTimeout(() => { field.scrollIntoView({ behavior: 'smooth', block: 'center' }); field.dispatchEvent(new Event('input', { bubbles: true })); }, 200);
  }

  async function remove(path) {
    if (!window.confirm('למחוק את התמונה מהספרייה? אם היא כבר משמשת באתר שפורסם, היא תיעלם גם משם.')) return;
    const { error } = await client().storage.from(BUCKET).remove([path]);
    render(error ? 'המחיקה נכשלה: ' + error.message : 'התמונה נמחקה.');
  }

  save.addEventListener('click', async () => {
    const u = user(), c = client();
    if (!u || !c?.storage) { status.textContent = 'צריך להתחבר לחשבון כדי לשמור לספרייה.'; return; }
    save.disabled = true; status.textContent = 'שומר…';
    try {
      const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
      if (!blob) throw new Error('לא הצלחתי להכין את התמונה.');
      const mode = document.getElementById('creativeMode')?.value === 'logo' ? 'logo' : 'post';
      const path = u.id + '/' + Date.now() + '-' + mode + '.png';
      const { error } = await c.storage.from(BUCKET).upload(path, blob, { contentType: 'image/png', upsert: false });
      if (error) throw error;
      status.textContent = 'נשמר בספרייה.';
      render();
    } catch (e) { status.textContent = 'השמירה נכשלה: ' + (e.message || e); }
    finally { save.disabled = download.disabled; }
  });

  window.addEventListener('novabuild:subscription', () => render());
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="creative"]')) setTimeout(() => render(), 50); });
  setTimeout(() => render(), 1300);
})();
