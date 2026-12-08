/* NovaBuild AI: real photos of the business in the website builder.
   The owner picks photos straight from the phone (camera roll or camera) for the hero, "about", background
   and a gallery of up to 8 photos. Each photo is resized in the browser (max 2000px, JPEG, also converts
   iPhone HEIC), saved in the owner's own folder of the "media" bucket (same as the media library), and its
   public https URL is written into the builder fields, so the preview and the published site use it.
   Real photos always win over AI-generated ones. */
function novaBuildSitePhotos() {
  const heroField = document.getElementById('siteImage');
  const galleryField = document.getElementById('siteGallery');
  if (!heroField || !galleryField || document.querySelector('.photo-panel')) return;
  const BUCKET = 'media', MAX_GALLERY = 8;
  const auth = () => window.NovaBuildAuth;
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const isHttps = u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || ''));
  const gallery = () => { try { const a = JSON.parse(galleryField.value || '[]'); return Array.isArray(a) ? a.filter(isHttps).slice(0, MAX_GALLERY) : []; } catch (_) { return []; } };
  const fire = field => field.dispatchEvent(new Event('input', { bubbles: true }));

  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('לא הצלחתי לקרוא את התמונה. נסה תמונה אחרת.')); i.src = url; });
      const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.84));
      if (!blob) throw new Error('לא הצלחתי לעבד את התמונה.');
      if (blob.size > 4.8 * 1024 * 1024) throw new Error('התמונה גדולה מדי גם אחרי כיווץ.');
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }
  async function upload(file, name) {
    const u = auth()?.getCurrentUser?.(), c = auth()?.getClient?.();
    if (!u || !c?.storage) throw new Error('כדי להעלות תמונות צריך להתחבר לחשבון.');
    if (!/^image\//.test(file.type || 'image/')) throw new Error('אפשר להעלות רק תמונות.');
    const blob = await shrink(file);
    const path = u.id + '/photo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '-' + name + '.jpg';
    const { error } = await c.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
    if (error) throw new Error(error.message || 'ההעלאה נכשלה.');
    return c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  const status = el('p', { class: 'fine-print', role: 'status', 'aria-live': 'polite' });
  const say = t => { status.textContent = t; };
  function picker(multiple, onFiles) {
    const input = el('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
    if (multiple) input.multiple = true;
    input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; if (files.length) onFiles(files); });
    document.body.append(input); // kept out of the layout (forms style inputs at full width)
    return input;
  }

  const slots = [
    { field: heroField, key: 'hero', label: 'תמונה ראשית', hint: 'החזית, החלל או העבודה הכי יפה שלכם (לרוחב)' },
    { field: document.getElementById('siteImageAbout'), key: 'about', label: 'תמונת "אודות"', hint: 'אתם בעבודה, הצוות או פרט מקרוב (לאורך)' },
    { field: document.getElementById('siteImageAmbience'), key: 'ambience', label: 'תמונת רקע', hint: 'אווירה רגועה לסוף האתר' },
  ].filter(s => s.field);

  function slotCard(s) {
    const thumb = el('div', { class: 'photo-thumb' });
    const input = picker(false, async ([file]) => {
      btn.disabled = true; say('מעלה את ה' + s.label + '…');
      try { s.field.value = await upload(file, s.key); fire(s.field); say(s.label + ' נוספה לאתר ✓'); }
      catch (e) { say(e.message); } finally { btn.disabled = false; render(); }
    });
    const btn = el('button', { class: 'secondary', type: 'button', onclick: () => input.click() });
    const clear = el('button', { class: 'text-action', type: 'button', text: 'הסר', onclick: () => { s.field.value = ''; fire(s.field); render(); } });
    // The AI photo in this spot is wrong (e.g. unrelated)? Make a new one, or remove it.
    const redo = el('button', { class: 'text-action', type: 'button', text: '✨ תמונת AI אחרת', onclick: async () => {
      redo.disabled = true; try { await window.NovaBuildSite?.regenerateImage?.(s.key, status); } finally { redo.disabled = false; } } });
    const drop = el('button', { class: 'text-action', type: 'button', text: 'בלי תמונה', title: 'להסיר את תמונת ה-AI מהמקום הזה', onclick: () => {
      if (window.NovaBuildSite?.removeImage?.(s.key)) say('תמונת ה-AI הוסרה מה' + s.label + '.'); else say('אין כאן תמונת AI להסרה.'); } });
    function render() {
      const url = isHttps(s.field.value) ? s.field.value : '';
      thumb.replaceChildren(url ? el('img', { src: url, alt: s.label }) : el('span', { text: '📷' }));
      btn.textContent = url ? 'החלפה' : 'העלאה מהטלפון';
      clear.hidden = !url;
    }
    s.field.addEventListener('input', render); s.render = render; render();
    return el('div', { class: 'photo-slot' }, thumb, el('div', {}, el('strong', { text: s.label }), el('small', { class: 'muted', text: s.hint }), el('div', { class: 'photo-actions' }, btn, clear, redo, drop)));
  }

  const grid = el('div', { class: 'photo-gallery' });
  const galleryInput = picker(true, async files => {
    const room = MAX_GALLERY - gallery().length;
    if (room <= 0) { say('אפשר עד ' + MAX_GALLERY + ' תמונות בגלריה.'); return; }
    const list = files.slice(0, room); let done = 0;
    addBtn.disabled = true;
    for (const f of list) {
      say('מעלה תמונה ' + (done + 1) + ' מתוך ' + list.length + '…');
      try { const url = await upload(f, 'gallery'); galleryField.value = JSON.stringify([...gallery(), url]); done++; renderGallery(); }
      catch (e) { say(e.message); }
    }
    addBtn.disabled = false; fire(galleryField);
    if (done) say(done + ' תמונות נוספו לגלריה ✓' + (files.length > room ? ' (נכנסו רק ' + room + ', המקסימום ' + MAX_GALLERY + ')' : ''));
  });
  const addBtn = el('button', { class: 'secondary', type: 'button', text: 'הוספת תמונות לגלריה', onclick: () => galleryInput.click() });
  const aiStatus = el('p', { class: 'fine-print', role: 'status', 'aria-live': 'polite' });
  const aiBtn = el('button', { class: 'secondary ai-photos-btn', type: 'button', text: '✨ ה-AI ייצור תמונות לאתר', onclick: async () => {
    aiBtn.disabled = true;
    try { await window.NovaBuildSite?.generateAiImages?.(aiStatus); } finally { aiBtn.disabled = false; }
  } });
  function renderGallery() {
    grid.replaceChildren(...gallery().map((url, i) => el('figure', {}, el('img', { src: url, alt: 'תמונה ' + (i + 1) + ' בגלריה' }),
      el('button', { type: 'button', class: 'photo-remove', 'aria-label': 'הסרת תמונה ' + (i + 1), text: '×', onclick: () => { const g = gallery(); g.splice(i, 1); galleryField.value = JSON.stringify(g); fire(galleryField); renderGallery(); } }))));
  }
  galleryField.addEventListener('input', renderGallery);

  const panel = el('details', { class: 'photo-panel', open: true }, // open by default so owners see the upload buttons
    el('summary', { text: '📸 העלאת תמונות של העסק לאתר' }),
    el('p', { class: 'muted', text: 'אפשר ליצור תמונות AI לאזורים הראשיים של האתר ולהעלות תמונות אמיתיות מהטלפון — הן מחליפות את תמונות ה-AI באותו מקום, ובגלריה מופיעות ראשונות. השתמשו רק בתמונות שלכם או כאלה שיש לכם רשות לפרסם.' }),
    el('div', { class: 'photo-ai' }, aiBtn, aiStatus),
    slots.map(slotCard),
    el('div', { class: 'photo-services' }, el('strong', { text: 'תמונות השירותים (AI)' }), el('small', { class: 'muted', text: 'תמונה לא מתאימה? צרו חדשה לשירות:' }),
      el('div', { class: 'photo-actions' }, [1, 2, 3].map(n => { const b = el('button', { class: 'secondary', type: 'button', text: '✨ שירות ' + n, onclick: async () => {
        b.disabled = true; try { await window.NovaBuildSite?.regenerateImage?.('service' + n, status); } finally { b.disabled = false; } } }); return b; }))),
    el('div', { class: 'photo-gallery-head' }, el('strong', { text: 'גלריית עבודות (עד ' + MAX_GALLERY + ')' }), addBtn),
    grid, status);
  // Place it in the simple 3-step builder, just before step 3 ("press and wait"); otherwise above the build buttons.
  const quick = document.getElementById('nb-quickstart');
  const steps = quick ? quick.querySelectorAll('.nb-q') : [];
  const before = steps.length ? steps[steps.length - 1] : document.querySelector('#view-builder .builder-actions');
  if (!before) return;
  before.parentNode.insertBefore(panel, before);
  renderGallery();
  // When a saved project is opened, the fields are filled by app.js — refresh the thumbnails.
  window.addEventListener('novabuild:project-loaded', () => { slots.forEach(s => s.render()); renderGallery(); });
}
// friendly-mode.js builds the 3-step builder on DOMContentLoaded, so wait for it.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(novaBuildSitePhotos, 0)); else setTimeout(novaBuildSitePhotos, 0);