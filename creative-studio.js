/* NovaBuild AI Creative Studio: authenticated server-side image generation + local text composition. */
(() => {
  const form = document.getElementById('creativeForm');
  if (!form) return;
  const modeInput = document.getElementById('creativeMode');
  const postFields = document.getElementById('creativePostFields');
  const status = document.getElementById('creativeStatus');
  const generateButton = document.getElementById('generateCreative');
  const downloadButton = document.getElementById('downloadCreative');
  const canvas = document.getElementById('creativeCanvas');
  const ctx = canvas.getContext('2d');
  const empty = document.getElementById('creativeEmpty');
  let sourceImage = null;
  let lastMime = 'image/png';
  // Several AI options (4 logo concepts); the owner picks one and can keep editing its text.
  let variants = [];
  let chosen = 0;
  const variantsBox = document.createElement('div');
  variantsBox.className = 'creative-variants';
  variantsBox.id = 'creativeVariants';
  variantsBox.hidden = true;
  variantsBox.setAttribute('role', 'radiogroup');
  variantsBox.setAttribute('aria-label', 'בחר אחת מההצעות');
  canvas.closest('.creative-canvas-wrap')?.after(variantsBox);
  function paintVariants() {
    variantsBox.replaceChildren();
    variantsBox.hidden = variants.length < 2;
    variants.forEach((v, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'creative-variant' + (i === chosen ? ' active' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(i === chosen));
      b.setAttribute('aria-label', 'הצעה ' + (i + 1));
      const img = document.createElement('img');
      img.src = v.img.src || v.img.toDataURL('image/png'); img.alt = '';
      b.append(img);
      b.addEventListener('click', () => { chosen = i; sourceImage = v.img; lastMime = v.mime; paintVariants(); renderComposition(); });
      variantsBox.append(b);
    });
  }

  const value = id => document.getElementById(id)?.value?.trim() || '';
  const setStatus = message => { status.textContent = message; };
  const setMode = mode => {
    modeInput.value = mode;
    document.querySelectorAll('[data-creative-mode]').forEach(button => {
      const active = button.dataset.creativeMode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    postFields.hidden = mode === 'logo';
    document.getElementById('creativeFormat').disabled = mode === 'logo';
    if (mode === 'logo') setStatus('תיאור קצר של העסק יעזור ל-AI ליצור סמל מותג ייחודי.');
    else setStatus('כתוב כותרת אמיתית וקצרה שתופיע על גבי הפוסט.');
    if (sourceImage) renderComposition();
  };
  document.querySelectorAll('[data-creative-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.creativeMode)));

  function makeBackdrop(w, h, seed) {
    const pairs = [['#14264a','#c9a45c'],['#2b1f17','#b4825a'],['#0f2a20','#7fb99a'],['#3a2327','#d99aa2'],['#1d1a19','#b0653a'],['#0f1d36','#6fa0e8']];
    let n = 0; for (const ch of String(seed || 'x')) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    const [dark, light] = pairs[n % pairs.length];
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const base = g.createLinearGradient(0, 0, w, h); base.addColorStop(0, light); base.addColorStop(.55, dark); base.addColorStop(1, '#0a0d18');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * .75, h * .2, 10, w * .75, h * .2, w * .8); glow.addColorStop(0, 'rgba(255,255,255,.35)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2;
    for (let i = 1; i <= 4; i++) { g.beginPath(); g.arc(w * .8, h * .18, w * .14 * i, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.strokeRect(w * .06, h * .05, w * .88, h * .9);
    c.naturalWidth = w; c.naturalHeight = h;
    return c;
  }
  // Logo concepts drawn in code: used when no AI image engine can answer, so the owner still gets 4 real choices.
  const LOGO_PALETTES = {
    'dark blue and violet': ['#f4f2ff', '#3b2f8f', '#7a6cf0'], 'black and gold': ['#0f0f12', '#d4af6a', '#f3e2b5'],
    'white and charcoal': ['#ffffff', '#23262d', '#6b7280'], 'emerald and cream': ['#f6f1e4', '#0f5a43', '#3f8f6f'],
    'warm earth tones': ['#f5ede3', '#8a4b2a', '#c07a4a'], 'vivid colorful': ['#fff8f0', '#e2366b', '#ff9f1c']
  };
  function initialsOf(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || 'N').slice(0, 2);
    return /[a-z]/i.test(letters) ? letters.toUpperCase() : letters;
  }
  function logoConcept(i, name, paletteKey) {
    const [bg, main, accent] = LOGO_PALETTES[paletteKey] || LOGO_PALETTES['black and gold'];
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const ini = initialsOf(name), cx = S / 2, cy = S / 2;
    const letters = (size, color, font = '800 ' + size + 'px "Heebo","Rubik",Arial,sans-serif') => { g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = /[\u0590-\u05ff]/.test(ini) ? 'rtl' : 'ltr'; g.fillText(ini, cx, cy + size * .04); };
    if (i === 0) { // ring monogram
      g.strokeStyle = main; g.lineWidth = 26; g.beginPath(); g.arc(cx, cy, 300, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = accent; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 250, 0, Math.PI * 2); g.stroke();
      letters(ini.length > 1 ? 230 : 300, main, '700 ' + (ini.length > 1 ? 230 : 300) + 'px Georgia,"Frank Ruhl Libre",serif');
    } else if (i === 1) { // solid tile
      const grad = g.createLinearGradient(212, 212, 812, 812); grad.addColorStop(0, accent); grad.addColorStop(1, main);
      g.fillStyle = grad; roundedRect(g, 212, 212, 600, 600, 140); g.fill();
      letters(ini.length > 1 ? 250 : 320, bg);
    } else if (i === 2) { // diamond outline
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.strokeStyle = main; g.lineWidth = 22; roundedRect(g, -250, -250, 500, 500, 40); g.stroke(); g.restore();
      g.fillStyle = accent; g.beginPath(); g.arc(cx, cy - 395, 22, 0, Math.PI * 2); g.fill();
      letters(ini.length > 1 ? 200 : 260, main);
    } else { // spark + orbit, like a premium star mark
      g.save(); g.translate(cx, cy); g.rotate(-0.5); g.strokeStyle = accent; g.lineWidth = 14; g.globalAlpha = .7; g.beginPath(); g.ellipse(0, 0, 360, 140, 0, 0, Math.PI * 2); g.stroke(); g.restore();
      g.fillStyle = main; g.beginPath(); g.moveTo(cx, cy - 330); g.bezierCurveTo(cx + 25, cy - 120, cx + 120, cy - 25, cx + 330, cy); g.bezierCurveTo(cx + 120, cy + 25, cx + 25, cy + 120, cx, cy + 330); g.bezierCurveTo(cx - 25, cy + 120, cx - 120, cy + 25, cx - 330, cy); g.bezierCurveTo(cx - 120, cy - 25, cx - 25, cy - 120, cx, cy - 330); g.fill();
    }
    c.naturalWidth = S; c.naturalHeight = S; c.isLogoMark = true;
    return c;
  }
  function roundedRect(context, x, y, w, h, r) {
    context.beginPath(); context.moveTo(x+r,y); context.arcTo(x+w,y,x+w,y+h,r); context.arcTo(x+w,y+h,x,y+h,r); context.arcTo(x,y+h,x,y,r); context.arcTo(x,y,x+w,y,r); context.closePath();
  }
  function coverImage(image, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sw = width / scale, sh = height / scale;
    const sx = (image.naturalWidth - sw) / 2, sy = (image.naturalHeight - sh) / 2;
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  }
  function wrapText(text, maxWidth, font) {
    ctx.font = font;
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const word of words) {
      const candidate = line ? line + ' ' + word : word;
      if (line && ctx.measureText(candidate).width > maxWidth) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
    return lines;
  }
  function drawText(text, x, y, maxWidth, font, lineHeight, color, align='right') {
    if (!text) return y;
    const lines = wrapText(text, maxWidth, font);
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top'; ctx.direction = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr';
    lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight, maxWidth));
    return y + lines.length * lineHeight;
  }
  function renderComposition() {
    if (!sourceImage) return;
    const mode = modeInput.value;
    const format = mode === 'logo' ? '1:1' : value('creativeFormat') || '4:5';
    const dims = format === '1:1' ? [1080,1080] : format === '9:16' ? [1080,1920] : format === '16:9' ? [1920,1080] : [1080,1350];
    canvas.width = dims[0]; canvas.height = dims[1];
    const w = canvas.width, h = canvas.height;
    if (mode === 'logo' && (!(sourceImage instanceof HTMLCanvasElement) || sourceImage.isLogoMark)) { renderLogo(w, h); return; }
    coverImage(sourceImage, canvas.width, canvas.height);
    const palette = value('creativePalette');
    const gradient = ctx.createLinearGradient(0, h * (mode === 'logo' ? .35 : .25), 0, h);
    gradient.addColorStop(0, 'rgba(7,10,22,0.03)');
    gradient.addColorStop(.35, 'rgba(7,10,22,0.30)');
    gradient.addColorStop(1, 'rgba(7,10,22,0.92)');
    ctx.fillStyle = gradient; ctx.fillRect(0,0,w,h);
    ctx.direction = 'rtl'; ctx.textAlign = 'right';
    if (mode === 'logo') {
      // Luxury typography: elegant serif in a gold gradient, and a fine gold rule.
      const title = value('creativeBusiness');
      const serif = '"Frank Ruhl Libre","Cormorant Garamond","Playfair Display",Georgia,serif';
      const nameFont = '600 ' + Math.round(w*.072) + 'px ' + serif;
      if (document.fonts && !renderComposition.fontsAsked) { renderComposition.fontsAsked = true; Promise.all([document.fonts.load(nameFont, title || 'א'), document.fonts.load('600 20px "Cormorant Garamond"')]).then(() => renderComposition()).catch(() => {}); }
      const gold = ctx.createLinearGradient(w*.2, 0, w*.8, 0);
      gold.addColorStop(0, '#b8893d'); gold.addColorStop(.45, '#f4dc9b'); gold.addColorStop(.55, '#fff1c7'); gold.addColorStop(1, '#a87a32');
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000c'; ctx.shadowBlur = 22;
      drawText(title, w/2, h*.77, w*.84, nameFont, Math.round(w*.085), gold, 'center');
      ctx.shadowBlur = 0;
      ctx.fillStyle = gold; ctx.fillRect(w*.42, h*.835, w*.16, Math.max(2, Math.round(w*.002)));

    } else {
      const pad = Math.round(w*.085);
      let y = h*.62;
      const business = value('creativeBusiness');
      if (business) {
        ctx.fillStyle = '#ffffff'; roundedRect(ctx,pad,y,w*.48,Math.round(w*.055),Math.round(w*.025)); ctx.fill();
        ctx.fillStyle = '#182039'; ctx.font = '700 '+Math.round(w*.027)+'px Arial,sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(business.slice(0,38),pad+w*.24,y+w*.0275,w*.43); y+=h*.085;
      }
      y = drawText(value('creativeHeadline'), w-pad, y, w-pad*2, '800 '+Math.round(w*.075)+'px Arial, sans-serif', Math.round(w*.092), '#ffffff');
      y += Math.round(w*.025);
      y = drawText(value('creativeSubline'), w-pad, y, w-pad*2, '500 '+Math.round(w*.033)+'px Arial, sans-serif', Math.round(w*.047), '#f0f2ff');
      const cta = value('creativeCta');
      if (cta) {
        const buttonY = Math.min(y + Math.round(w*.05), h - Math.round(w*.14));
        const buttonW = Math.min(w*.70, Math.max(w*.36, ctx.measureText(cta).width + w*.12));
        const buttonX = w-pad-buttonW;
        ctx.fillStyle = '#ffffff'; roundedRect(ctx,buttonX,buttonY,buttonW,Math.round(w*.085),Math.round(w*.025)); ctx.fill();
        ctx.fillStyle = '#11182b'; ctx.font = '700 '+Math.round(w*.032)+'px Arial,sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(cta,buttonX+buttonW/2,buttonY+w*.0425,buttonW-w*.05);
      }
    }
    empty.classList.add('hidden');
    downloadButton.disabled = false;
  }
  // Logo: the AI mark keeps its own clean background; the business name is set underneath in a matching colour.
  function renderLogo(w, h) {
    const probe = document.createElement('canvas'); probe.width = probe.height = 4;
    const pc = probe.getContext('2d'); pc.drawImage(sourceImage, 0, 0, 4, 4);
    const [r, g, b] = pc.getImageData(0, 0, 1, 1).data;
    ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')'; ctx.fillRect(0, 0, w, h);
    const size = Math.round(w * .74);
    ctx.drawImage(sourceImage, (w - size) / 2, Math.round(h * .04), size, size);
    const light = (r * 299 + g * 587 + b * 114) / 1000 > 140;
    const title = value('creativeBusiness');
    ctx.shadowBlur = 0;
    drawText(title, w / 2, Math.round(h * .80), w * .86, '700 ' + Math.round(w * .068) + 'px "Heebo","Assistant",Arial,sans-serif', Math.round(w * .08), light ? '#111522' : '#ffffff', 'center');
    empty.classList.add('hidden');
    downloadButton.disabled = false;
  }
  // Luxury directions (gold foil, engraving, art deco, seal). The brand name is set in elegant type by the app, not by the AI.
  const LOGO_DIRECTIONS = [
    'an ornate luxury monogram crest in embossed gold foil, fine engraved filigree and a delicate symbol of what the business does, heraldic elegance, on deep black',
    'a refined art-deco emblem with perfectly symmetrical fine gold linework framing a central symbol of the business, on rich deep navy',
    'a minimal haute-couture house mark: one exquisite golden line-art symbol of the business with generous negative space, on matte charcoal',
    'a luxurious round seal with a thin laurel wreath around a central pictogram of the business, polished metallic gold on black velvet'
  ];
  async function tryWorkerImages(mode, businessName, description) {
    if (!window.NovaBuildAuth?.imageViaWorker) return false;
    setStatus(mode === 'logo' ? 'מנסים מנוע AI נוסף ליצירת 4 לוגואים…' : 'מנסים מנוע AI נוסף ליצירת התמונה…');
    const style = value('creativeStyle') || 'premium', palette = value('creativePalette') || 'black and gold';
    const base = 'Business: ' + businessName + ' — ' + description + '. Style: ' + style + '. Colour palette: ' + palette + '.';
    const prompts = mode === 'logo'
      ? LOGO_DIRECTIONS.map(d => 'Luxury brand logo mark: ' + d + '. Ultra-premium luxury brand identity by a world-class design studio: metallic gold foil with subtle emboss and letterpress depth, impeccable symmetry, razor-sharp detail, soft studio lighting, timeless and expensive. Perfectly centered square composition with calm margins. No letters, words, numbers, initials, mockup, business card or watermark. ' + base)
      : ['Premium social media advertising photograph that clearly shows this business\'s real product or service, calm uncluttered lower third for a headline, no text in the image. ' + base];
    const done = await Promise.allSettled(prompts.map(p => window.NovaBuildAuth.imageViaWorker(p).then(r => imageFromBase64(r).then(img => ({ img, mime: r.mimeType || 'image/jpeg' })))));
    const ok = done.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!ok.length) return false;
    variants = ok; chosen = 0; sourceImage = ok[0].img; lastMime = ok[0].mime;
    paintVariants(); renderComposition();
    setStatus(ok.length > 1 ? 'מוכן! נוצרו ' + ok.length + ' הצעות. לחץ על הצעה כדי לבחור אותה, או צור שוב לקבלת הצעות חדשות.' : 'העיצוב מוכן. אפשר לערוך את הטקסט ולהוריד קובץ PNG.');
    return true;
  }
  function imageFromBase64(data) {
    return new Promise((resolve,reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('התמונה התקבלה אך לא הצלחנו להציג אותה.'));
      img.src = 'data:' + (data.mimeType || 'image/png') + ';base64,' + data.imageBase64;
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const profile=window.NovaBuildAuth?.getGenerationProfileCached?.();
    const businessName = value('creativeBusiness') || profile?.business_name || '';
    const description = value('creativeDescription') || [profile?.description,profile?.services].filter(Boolean).join(' · ');
    if (!businessName || !description) { setStatus('מלא את שם העסק ותיאור קצר לפני היצירה.'); return; }
    if (!window.NovaBuildAuth?.generateCreativeWithAI) { setStatus('שירות החשבון עדיין נטען. רענן את העמוד ונסה שוב.'); return; }
    const mode = modeInput.value;
    if (mode === 'post' && !value('creativeHeadline')) { setStatus('הוסף כותרת לפוסט כדי שנוכל לעצב אותה בתמונה.'); document.getElementById('creativeHeadline').focus(); return; }
    generateButton.disabled = true; downloadButton.disabled = true;
    generateButton.textContent = 'ה-AI מעצב את התמונה…';
    setStatus(mode === 'logo' ? 'יוצרים 4 הצעות לוגו שונות. זה עשוי לקחת כחצי דקה.' : 'יוצרים תמונה ייחודית. זה עשוי לקחת כחצי דקה.');
    try {
      const result = await window.NovaBuildAuth.generateCreativeWithAI({
        mode, businessName, description, variants: mode === 'logo' ? 4 : 1, allowStock: false,
        style: value('creativeStyle'),
        palette: value('creativePalette'),
        format: mode === 'logo' ? '1:1' : value('creativeFormat'),
        headline: mode === 'post' ? value('creativeHeadline') : '',
        subline: mode === 'post' ? value('creativeSubline') : '',
        callToAction: mode === 'post' ? value('creativeCta') : ''
      });
      const list = Array.isArray(result.images) && result.images.length ? result.images : [result];
      const loaded = await Promise.allSettled(list.map(item => imageFromBase64(item).then(img => ({ img, mime: item.mimeType || 'image/png' }))));
      variants = loaded.filter(r => r.status === 'fulfilled').map(r => r.value);
      if (!variants.length) throw new Error('התמונה התקבלה אך לא הצלחנו להציג אותה.');
      chosen = 0; sourceImage = variants[0].img; lastMime = variants[0].mime;
      paintVariants();
      renderComposition();
      setStatus(variants.length > 1
        ? 'מוכן! נוצרו ' + variants.length + ' הצעות. לחץ על הצעה כדי לבחור אותה, או צור שוב לקבלת הצעות חדשות.'
        : 'העיצוב מוכן. אפשר לערוך את הטקסט ולהוריד קובץ PNG.');
    } catch (error) {
      // Daily image quota reached: say so plainly (the other engine counts against the same quota, so don't try it).
      const quotaMsg = /המכסה היומית|DAILY_QUOTA/.test(error?.message || '') ? error.message : '';
      if (quotaMsg) {
        if (mode === 'logo') {
          variants = [0, 1, 2, 3].map(i => ({ img: logoConcept(i, value('creativeBusiness'), value('creativePalette')), mime: 'image/png' }));
          chosen = 0; sourceImage = variants[0].img; lastMime = 'image/png'; paintVariants(); renderComposition();
        } else {
          sourceImage = makeBackdrop(1080, 1350, value('creativePalette') + value('creativeBusiness'));
          lastMime = 'image/png'; variants = []; paintVariants(); renderComposition();
        }
        setStatus(quotaMsg.replace(/\.$/, '') + '. בינתיים הכנו עיצוב בלי תמונת AI, שאפשר לערוך ולהוריד.');
        return;
      }
      // Second AI engine: Cloudflare Workers AI through the app's own Worker. Only if that fails too, the designs below are drawn in code.
      if (await tryWorkerImages(mode, businessName, description)) return;
      // Posts: a real stock photo background is better than none.
      if (mode === 'post') {
        try {
          const stock = await window.NovaBuildAuth.generateCreativeWithAI({ mode, businessName, description, style: value('creativeStyle'), palette: value('creativePalette'), format: value('creativeFormat'), headline: value('creativeHeadline'), subline: value('creativeSubline'), callToAction: value('creativeCta') });
          sourceImage = await imageFromBase64(stock); lastMime = stock.mimeType || 'image/jpeg'; variants = []; paintVariants(); renderComposition();
          setStatus('העיצוב מוכן עם תמונת רקע אמיתית ממאגר תמונות חופשי. אפשר לערוך את הטקסט ולהוריד PNG.');
          return;
        } catch (_) { /* fall through to the typographic design */ }
      }
      const msg = error?.message || '';
      if (/מכסת|quota|rate|עמוס|לא זמין|לא מחובר|מנוע|AI_|IMAGE_|התחבר למנוע/i.test(msg) || (modeInput.value === 'logo' && !/להתחבר לחשבון|חשבון חינמי/.test(msg))) {
        // Image AI unavailable (e.g. Google free-tier image quota is 0): still deliver a designed result without an AI picture.
        if (mode === 'logo') {
          variants = [0, 1, 2, 3].map(i => ({ img: logoConcept(i, value('creativeBusiness'), value('creativePalette')), mime: 'image/png' }));
          chosen = 0; sourceImage = variants[0].img; lastMime = 'image/png'; paintVariants(); renderComposition();
          setStatus('מנוע התמונות של ה-AI לא זמין כרגע, אז עיצבתי 4 לוגואים מקצועיים לפי שם העסק והצבעים שבחרת. לחץ על הצעה כדי לבחור.');
          return;
        }
        sourceImage = makeBackdrop(1080, 1350, value('creativePalette') + value('creativeBusiness'));
        lastMime = 'image/png'; variants = []; paintVariants();
        renderComposition();
        setStatus('מנוע התמונות לא זמין כרגע (' + msg.replace(/\.$/, '') + '). בינתיים יצרתי עיצוב טיפוגרפי שאפשר לערוך ולהוריד. נסה שוב בעוד כמה דקות.');
      } else {
        setStatus(msg || 'לא הצלחנו ליצור את העיצוב. בדוק את החיבור ונסה שוב.');
      }
    } finally {
      generateButton.disabled = false;
      generateButton.textContent = 'צור עיצוב עם AI ✦';
    }
  });

  ['creativeBusiness','creativeHeadline','creativeSubline','creativeCta','creativeFormat'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => { if (sourceImage) renderComposition(); });
    document.getElementById(id)?.addEventListener('change', () => { if (sourceImage) renderComposition(); });
  });
  downloadButton.addEventListener('click', () => {
    if (!sourceImage) return;
    canvas.toBlob(blob => {
      if (!blob) { setStatus('לא הצלחנו להכין את קובץ ההורדה. נסה שוב.'); return; }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = (modeInput.value === 'logo' ? 'novabuild-logo' : 'novabuild-ad-post') + '.png';
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('קובץ ה-PNG מוכן. בדוק אותו לפני פרסום.');
    }, lastMime);
  });
  setMode('post');
})();
