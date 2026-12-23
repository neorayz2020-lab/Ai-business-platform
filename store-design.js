/* NovaBuild: "עיצוב ותוכן החנות" — the owner sets the store's look and its home-page and information-page texts.
   Colours (light or dark), logo, announcement bar, hero (image, headline, button), brand story, why us,
   newsletter texts, Instagram, and pages: about, shipping, warranty, care, FAQ, privacy, terms, contact.
   Saved through NovaBuildAuth.updateEcommerceStore (validated there); the public store escapes every text.
   Also lists newsletter sign-ups (owner only, RLS) with a CSV download. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeDesign')) return;
  const auth = () => window.NovaBuildAuth;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const field = (id, label, type = 'text', extra = '') => '<label>' + label + (type === 'textarea' ? '<textarea id="' + id + '" rows="3" ' + extra + '></textarea>' : '<input id="' + id + '" type="' + type + '" ' + extra + '>') + '</label>';
  const wide = (id, label, rows = 4, extra = '') => '<label class="ecommerce-wide">' + label + '<textarea id="' + id + '" rows="' + rows + '" ' + extra + '></textarea></label>';
  const PAGES = [['about', 'אודות'], ['shipping', 'משלוחים (מחיר, זמני אספקה, איסוף)'], ['warranty', 'אחריות'], ['care', 'טיפול במוצר'], ['faq', 'שאלות ותשובות (שורה „ש: …” ושורה „ת: …”)'], ['privacy', 'מדיניות פרטיות: מטרות, נמענים, בחירת מסירה, שמירה וזכויות'], ['terms', 'תנאי שימוש ומכר מרחוק (תשלום, ביטול ואספקה)'], ['accessibility','מידע נגישות בפועל ומגבלות, איש קשר/רכז אם נדרש'], ['contact', 'שם משפטי, מספר עסק אם נדרש, כתובת ופרטי קשר']];

  const panel = document.createElement('details');
  panel.className = 'panel store-design'; panel.id = 'storeDesign';
  panel.innerHTML = '<summary><strong>עיצוב ותוכן החנות</strong><span class="muted"> · צבעים, לוגו, דף הבית ועמודי מידע</span></summary>' +
    '<form id="sdForm" class="ecommerce-settings-form">' +
    '<h4 class="ecommerce-wide sd-h">צבעים וסגנון</h4><div id="sdRecipes" class="ecommerce-wide"></div>' +
    '<label>מצב<select id="sdMode"><option value="">לפי סוג החנות</option><option value="light">בהיר</option><option value="dark">כהה</option></select></label>' +
    '<label>סגנון<select id="sdStyle"><option value="">לפי סוג החנות</option><option value="boutique">בוטיק — תמונה גדולה וקטגוריות עם תמונות</option><option value="luxury">יוקרתי</option><option value="minimal">מינימליסטי</option><option value="classic">קלאסי</option><option value="bold">נועז</option><option value="playful">צבעוני</option></select></label>' +
    '<label>גופן<select id="sdFont"><option value="">ברירת מחדל</option><option value="serif">קלאסי עם סריפים</option><option value="sans">מודרני נקי</option><option value="rounded">מעוגל ורך</option></select></label>' +
    '<div class="ecommerce-wide sd-colors">' + [['sdBg', 'רקע'], ['sdSurface', 'כרטיסים'], ['sdText', 'טקסט'], ['sdAccent', 'צבע מוביל']].map(([id, l]) => '<label class="sd-color">' + l + '<input id="' + id + '" type="color"><input id="' + id + 'Hex" class="sd-hex" maxlength="7" dir="ltr" placeholder="#000000"></label>').join('') + '</div>' +
    '<h4 class="ecommerce-wide sd-h">לוגו ופס הודעה</h4>' +
    field('sdLogoText', 'שם בלוגו', 'text', 'maxlength="40" placeholder="AVÉRA"') + field('sdLogoSub', 'שורה שנייה בלוגו', 'text', 'maxlength="40" placeholder="JEWELRY"') +
    field('sdLogoUrl', 'תמונת לוגו (לא חובה)', 'url', 'maxlength="2000" placeholder="https://..."') +
    '<div class="ecommerce-upload"><label class="secondary ecommerce-upload-btn" for="sdLogoFile">העלאת לוגו</label><input id="sdLogoFile" type="file" accept="image/*" hidden></div>' +
    field('sdAnnounce', 'פס הודעה עליון (ריק = משלוח חינם לפי ההגדרה)', 'text', 'maxlength="140"') +
    '<h4 class="ecommerce-wide sd-h">תמונת פתיחה</h4>' +
    field('sdHeroTitle', 'כותרת', 'text', 'maxlength="120"') + field('sdHeroSub', 'כותרת משנה', 'text', 'maxlength="300"') + field('sdHeroCta', 'טקסט הכפתור', 'text', 'maxlength="40" placeholder="לרכישת הקולקציה"') +
    field('sdHeroImg', 'תמונה', 'url', 'maxlength="2000" placeholder="https://..."') +
    '<div class="ecommerce-upload"><label class="secondary ecommerce-upload-btn" for="sdHeroFile">העלאת תמונת פתיחה</label><input id="sdHeroFile" type="file" accept="image/*" hidden><span id="sdUploadStatus" class="auth-message" role="status"></span></div>' +
    '<h4 class="ecommerce-wide sd-h">דף הבית</h4>' +
    field('sdStoryTitle', 'כותרת סיפור המותג', 'text', 'maxlength="120"') + wide('sdStoryText', 'סיפור המותג', 3, 'maxlength="1500"') +
    wide('sdWhy', '„למה לבחור בנו” — שורה לכל סיבה (רק דברים נכונים)', 4, 'maxlength="1200"') +
    field('sdNewsTitle', 'כותרת הרשמה לעדכונים', 'text', 'maxlength="120"') + field('sdNewsText', 'טקסט הרשמה', 'text', 'maxlength="300"') +
    field('sdInstagram', 'קישור לאינסטגרם', 'url', 'maxlength="200" placeholder="https://instagram.com/..."') +
    '<h4 class="ecommerce-wide sd-h">עמודי מידע</h4>' +
    PAGES.map(([k, l]) => wide('sdPage_' + k, l, k === 'faq' ? 6 : 4, 'maxlength="8000"')).join('') +
    '<p class="fine-print ecommerce-wide">הזינו מידע אמיתי בלבד ואשרו אותו לפני פרסום. אין בתבניות אישור משפטי או נגישות. במדיניות פרטיות יש לפרט גם מדידת כניסות אופציונלית, ספקים, תקופת שמירה וזכויות. מדיניות החזרות נערכת בפרטי החנות למעלה. עמוד ריק לא יופיע.</p>' +
    '<div class="ecommerce-settings-actions"><button class="primary" type="submit" id="sdSave">שמור עיצוב ותוכן</button><span id="sdStatus" class="auth-message" role="status"></span></div>' +
    '</form>' +
    '<div class="sd-subs"><h4 class="sd-h">נרשמים לעדכונים</h4><p id="sdSubs" class="muted">—</p><button type="button" class="secondary" id="sdSubsCsv" hidden>הורדת רשימה (CSV)</button></div>';
  const editor = $('storeAiEditor');
  editor ? editor.after(panel) : view.append(panel);

  const setStatus = (id, m, err) => { const s = $(id); if (s) { s.textContent = m || ''; s.dataset.kind = err ? 'error' : 'info'; } };
  let store = null, subs = [], designRecipe = null;
  const DS=window.NovaBuildDesignSystem; const rv=$('sdRecipes');
  if(DS && rv){const btn=document.createElement('button'), grid=document.createElement('div');btn.type='button';btn.className='secondary';btn.textContent='הפתע אותי / עוד 3 סגנונות';grid.style='display:flex;gap:8px;flex-wrap:wrap;margin:8px 0';rv.append(btn,grid);let shown=[];
    const draw=()=>{grid.replaceChildren(...shown.map(r=>{const c=DS.colors(r),b=document.createElement('button');b.type='button';b.style='background:'+c.dark+';color:'+DS.fg(c.dark)+';border:3px solid '+c.accent+';padding:12px;border-radius:10px;flex:1 1 120px';b.textContent=DS.heroes[r.hero]+' · '+r.palette;b.onclick=()=>{designRecipe=r;const colors={sdBg:c.paper,sdSurface:c.surface,sdText:c.ink,sdAccent:c.accent};for(const [id,v] of Object.entries(colors)){$(id).value=v;$(id+'Hex').value=v;}setStatus('sdStatus','הסגנון נבחר; שמרו עיצוב ותוכן כדי להחיל.');};return b;}));};
    btn.onclick=()=>{const next=[];for(let i=0;i<3;i++)next.push(DS.pick({account:auth()?.getCurrentUser?.()?.id||'',exclude:[...shown,...next]}));shown=next;draw();};shown=DS.descriptors.slice(0,3);draw();
  }
  const colorPairs = [['sdBg', 'bg'], ['sdSurface', 'surface'], ['sdText', 'text'], ['sdAccent', 'accent']];
  colorPairs.forEach(([id]) => {
    $(id).addEventListener('input', () => { $(id + 'Hex').value = $(id).value; });
    $(id + 'Hex').addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test($(id + 'Hex').value)) $(id).value = $(id + 'Hex').value; });
  });

  function fill() {
    const th = store?.theme || {}; designRecipe=th.recipe||null; const c = store?.content || {}, pg = c.pages || {};
    $('sdMode').value = th.mode || ''; $('sdFont').value = th.font || ''; $('sdStyle').value = th.style || '';
    colorPairs.forEach(([id, k]) => { $(id + 'Hex').value = th[k] || ''; if (th[k]) $(id).value = th[k]; });
    $('sdLogoText').value = th.logo_text || ''; $('sdLogoSub').value = th.logo_sub || ''; $('sdLogoUrl').value = th.logo_url || '';
    $('sdAnnounce').value = th.announcement || ''; $('sdHeroTitle').value = th.hero_title || ''; $('sdHeroSub').value = th.hero_subtitle || '';
    $('sdHeroCta').value = th.hero_cta || ''; $('sdHeroImg').value = th.hero_image || '';
    $('sdStoryTitle').value = c.story_title || ''; $('sdStoryText').value = c.story_text || ''; $('sdWhy').value = (c.why_us || []).join('\n');
    $('sdNewsTitle').value = c.news_title || ''; $('sdNewsText').value = c.news_text || ''; $('sdInstagram').value = c.instagram || '';
    PAGES.forEach(([k]) => { $('sdPage_' + k).value = pg[k] || ''; });
  }
  async function load() {
    if (!auth()?.getCurrentUser?.()) return;
    try { store = (await auth().listEcommerceProducts()).store; fill(); } catch (_) {}
    try {
      const c = auth().getClient(); const { data } = await c.from('store_subscribers').select('email,created_at').eq('store_id', store.id).order('created_at', { ascending: false }).limit(5000);
      subs = data || []; $('sdSubs').textContent = subs.length ? subs.length + ' נרשמים. האחרונים: ' + subs.slice(0, 3).map(x => x.email).join(', ') : 'עדיין אין נרשמים.'; $('sdSubsCsv').hidden = !subs.length;
    } catch (_) { $('sdSubs').textContent = 'לא הצלחנו לטעון את רשימת הנרשמים.'; }
  }
  async function upload(file, target) {
    const c = auth()?.getClient?.(), u = auth()?.getCurrentUser?.();
    if (!c || !u || !file) return;
    if (!/^image\//.test(file.type) || file.size > 8 * 1024 * 1024) { setStatus('sdUploadStatus', 'צריך קובץ תמונה עד 8MB.', true); return; }
    setStatus('sdUploadStatus', 'מעלה…');
    const path = u.id + '/store-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.' + ((file.type.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'jpg');
    const { error } = await c.storage.from('media').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' });
    if (error) { setStatus('sdUploadStatus', 'ההעלאה נכשלה: ' + (error.message || ''), true); return; }
    $(target).value = c.storage.from('media').getPublicUrl(path).data.publicUrl;
    setStatus('sdUploadStatus', 'הועלה. לחץ „שמור עיצוב ותוכן”.');
  }
  $('sdLogoFile').addEventListener('change', e => { upload(e.target.files[0], 'sdLogoUrl'); e.target.value = ''; });
  $('sdHeroFile').addEventListener('change', e => { upload(e.target.files[0], 'sdHeroImg'); e.target.value = ''; });
  $('sdSubsCsv').addEventListener('click', () => {
    const csv = '﻿email,created_at\n' + subs.map(s => '"' + String(s.email).replace(/"/g, '""') + '",' + s.created_at).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'subscribers.csv'; document.body.append(a); a.click(); a.remove();
  });
  $('sdForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!auth()?.getCurrentUser?.()) { setStatus('sdStatus', 'צריך להתחבר.', true); return; }
    $('sdSave').disabled = true; setStatus('sdStatus', 'שומר…');
    try {
      if (!store) store = (await auth().listEcommerceProducts()).store;
      const theme = { ...(store.theme || {}) };
      const set = (k, v) => { if (v) theme[k] = v; else delete theme[k]; };
      if(designRecipe) {theme.recipe=designRecipe; DS?.remember(auth()?.getCurrentUser?.()?.id,designRecipe);}
      set('mode', $('sdMode').value); set('font', $('sdFont').value); set('style', $('sdStyle').value);
      colorPairs.forEach(([id, k]) => set(k, /^#[0-9a-f]{6}$/i.test($(id + 'Hex').value) ? $(id + 'Hex').value : ''));
      [['logo_text', 'sdLogoText'], ['logo_sub', 'sdLogoSub'], ['logo_url', 'sdLogoUrl'], ['announcement', 'sdAnnounce'], ['hero_title', 'sdHeroTitle'], ['hero_subtitle', 'sdHeroSub'], ['hero_cta', 'sdHeroCta'], ['hero_image', 'sdHeroImg']]
        .forEach(([k, id]) => set(k, $(id).value.trim()));
      const content = { story_title: $('sdStoryTitle').value, story_text: $('sdStoryText').value, why_us: $('sdWhy').value.split('\n'), news_title: $('sdNewsTitle').value, news_text: $('sdNewsText').value, instagram: $('sdInstagram').value.trim(), pages: {} };
      PAGES.forEach(([k]) => { content.pages[k] = $('sdPage_' + k).value; });
      if ($('sdInstagram').value.trim() && !/^https:\/\/(www\.)?instagram\.com\//.test($('sdInstagram').value.trim())) throw new Error('קישור האינסטגרם צריך להתחיל ב‑https://instagram.com/');
      store = await auth().updateEcommerceStore({ theme, content });
      fill(); setStatus('sdStatus', 'נשמר. פתח את קישור החנות כדי לראות.');
    } catch (err) { setStatus('sdStatus', err.message || 'השמירה נכשלה.', true); }
    finally { $('sdSave').disabled = false; }
  });
  panel.addEventListener('toggle', () => { if (panel.open) load(); });
  window.addEventListener('novabuild:auth-state', () => { if (panel.open) load(); });
})();
