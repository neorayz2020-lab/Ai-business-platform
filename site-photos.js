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
  let contextEpoch=0;
  const scope=()=>({id:auth()?.getCurrentUser?.()?.id,epoch:contextEpoch});
  const sameScope=before=>before.id===auth()?.getCurrentUser?.()?.id&&before.epoch===contextEpoch;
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
    ...[1,2,3].map(i => ({field:document.getElementById('siteImageService'+i),key:'service'+i,label:'תמונה לשירות '+i,hint:'העלו תמונה שממחישה רק את השירות הזה.',title:document.getElementById('service'+i+'Title'),assigned:document.getElementById('siteImageService'+i+'For')}))
  ].filter(s => s.field);

  function slotCard(s) {
    const thumb = el('div', { class: 'photo-thumb' });let slotRun=0,pending=false;
    const input = picker(false, async ([file]) => {
      const title=s.title?.value.trim()||'',before=scope(),run=++slotRun;
      if(s.title&&!title){say('יש להגדיר תחילה את שם השירות.');return;}
      pending=true;btn.disabled = true; say('מעלה את ה' + s.label + '…');
      try { const url=await upload(file,s.key);if(!sameScope(before)||run!==slotRun)return;if(s.assigned)s.assigned.value=title;s.field.value=url;fire(s.field);say(s.label+' נוספה לאתר ✓'); }
      catch (e) { if(run===slotRun&&sameScope(before))say(e.message); } finally { if(run===slotRun){pending=false;render();} }
    });
    const btn = el('button', { class: 'secondary', type: 'button', onclick: () => input.click() });
    const clear = el('button', { class: 'text-action', type: 'button', text: 'הסר', onclick: () => { slotRun++;pending=false;s.field.value = ''; if(s.assigned)s.assigned.value='';fire(s.field); render(); } });
    const heading=el('strong',{text:s.label}), hint=el('small',{class:'muted',text:s.hint});
    function render() {
      const title=s.title?.value.trim()||'';
      const match=!s.assigned||window.NovaBuildImagePolicy?.serviceMatch(s.assigned.value,title);
      const url=isHttps(s.field.value)&&match?s.field.value:'';
      thumb.replaceChildren(url ? el('img', { src: url, alt: title||s.label }) : el('span', { text: '📷' }));
      heading.textContent=title?s.label+' — '+title:s.label;
      hint.textContent=s.title&&!title?'יש להגדיר שם לשירות בהגדרות האתר.':s.assigned&&!match&&s.field.value?'שם השירות השתנה. התמונה הקודמת לא תוצג עד להעלאה מתאימה.':s.hint;
      btn.textContent = url ? 'החלפה' : 'העלאה מהטלפון';btn.disabled=pending||Boolean(s.title&&!title);
      clear.hidden = !s.field.value;
    }
    s.field.addEventListener('input', render); s.title?.addEventListener('input',render);s.render = render; render();
    return el('div', { class: 'photo-slot' }, thumb, el('div', {}, heading,hint,el('div', { class: 'photo-actions' }, btn, clear)));
  }

  const grid = el('div', { class: 'photo-gallery' });
  const galleryInput = picker(true, async files => {
    const room = MAX_GALLERY - gallery().length, before=scope();
    if (room <= 0) { say('אפשר עד ' + MAX_GALLERY + ' תמונות בגלריה.'); return; }
    const list = files.slice(0, room); let done = 0;
    addBtn.disabled = true;
    for (const f of list) {
      say('מעלה תמונה ' + (done + 1) + ' מתוך ' + list.length + '…');
      try { const url = await upload(f, 'gallery'); if(!sameScope(before))break;galleryField.value = JSON.stringify([...gallery(), url]); done++; renderGallery(); }
      catch (e) { say(e.message); }
    }
    addBtn.disabled = false; if(!sameScope(before))return;fire(galleryField);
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

  const panel = el('details', { class: 'photo-panel' },
    el('summary', { text: '📸 תמונות לאתר: AI ותמונות שלכם' }),
    el('p', { class: 'muted', text: 'אפשר ליצור תמונות AI לאזורים הראשיים של האתר ולהעלות תמונות אמיתיות מהטלפון — הן מחליפות את תמונות ה-AI באותו מקום, ובגלריה מופיעות ראשונות. השתמשו רק בתמונות שלכם או כאלה שיש לכם רשות לפרסם.' }),
    el('div', { class: 'photo-ai' }, aiBtn, aiStatus),
    slots.map(slotCard),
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
  const refresh=()=>{slots.forEach(s=>s.render());renderGallery();};
  window.addEventListener('novabuild:project-loaded',()=>{contextEpoch++;refresh();});window.addEventListener('novabuild:site-generated',refresh);
  window.addEventListener('novabuild:auth-state',()=>{contextEpoch++;refresh();});
}
// friendly-mode.js builds the 3-step builder on DOMContentLoaded, so wait for it.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(novaBuildSitePhotos, 0)); else setTimeout(novaBuildSitePhotos, 0);