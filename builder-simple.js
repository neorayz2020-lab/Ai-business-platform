/* NovaBuild AI: simpler site-builder flow. One main button, a "thinking" state, then the finished site;
   save / publish / download appear only once a site exists. Also renders the all-networks connections page. */
(() => {
  const $ = id => document.getElementById(id);
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';

  // ---- Builder: thinking overlay + result actions
  const make = $('makeAIWebsite'), dl = $('downloadSite'), actions = $('resultActions'), wrap = document.querySelector('.preview-frame-wrap');
  if (make && wrap) {
    const ov = document.createElement('div');
    ov.className = 'think-overlay hidden'; ov.setAttribute('role', 'status'); ov.setAttribute('aria-live', 'polite');
    ov.innerHTML = '<div class="think-orb"></div><strong></strong><small></small>';
    wrap.style.position = 'relative'; wrap.append(ov);
    const steps = () => he() ? ['מנתח את העסק…', 'בוחר סגנון וצבעים…', 'כותב את התוכן…', 'בונה את האתר…'] : ['Analyzing your business…', 'Choosing style and colors…', 'Writing the content…', 'Building the site…'];
    let timer = null;
    const stop = () => { clearInterval(timer); timer = null; ov.classList.add('hidden'); };
    const start = () => {
      let i = 0; const s = steps();
      ov.querySelector('strong').textContent = he() ? 'ה-AI חושב' : 'The AI is thinking'; ov.querySelector('small').textContent = s[0];
      ov.classList.remove('hidden'); clearInterval(timer);
      timer = setInterval(() => { i = (i + 1) % s.length; ov.querySelector('small').textContent = s[i]; }, 2200);
      wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    new MutationObserver(() => { make.disabled ? start() : stop(); }).observe(make, { attributes: true, attributeFilter: ['disabled'] });
    const sync = () => { const has = dl && !dl.disabled; actions?.classList.toggle('hidden', !has); if (!has) $('publishPanel')?.classList.add('hidden'); };
    if (dl) new MutationObserver(sync).observe(dl, { attributes: true, attributeFilter: ['disabled'] });
    sync();
    // after a build, bring the finished site into view
    if (dl) new MutationObserver(() => { if (!dl.disabled) setTimeout(() => wrap.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }).observe(dl, { attributes: true, attributeFilter: ['disabled'] });

    // ---- Clean result view: once a site exists, the long form/tips fold away and the site fills the panel.
    // A bottom bar brings the form back ("בצע שינויים") or clears it for a fresh one ("אתר חדש").
    const section = document.getElementById('view-builder'), previewPanel = document.querySelector('.builder-preview-panel');
    if (section && previewPanel && dl) {
      const bar = document.createElement('div');
      bar.id = 'builderAgain'; bar.className = 'builder-again';
      bar.innerHTML = '<button class="secondary" type="button" data-again="edit"></button><button class="primary" type="button" data-again="new"></button>';
      previewPanel.append(bar);
      const label = () => { const h = he();
        bar.querySelector('[data-again="edit"]').textContent = h ? '✎ בצע שינויים' : '✎ Make changes';
        bar.querySelector('[data-again="new"]').textContent = h ? '+ אתר חדש' : '+ New site'; };
      label(); window.addEventListener('novabuild:language', label);
      const enter = () => { if (!dl.disabled) section.classList.add('has-result'); };
      const exit = reset => {
        section.classList.remove('has-result');
        if (reset) $('clearSite')?.click();
        setTimeout(() => { (document.querySelector('.builder-form') || section).scrollIntoView({ behavior: 'smooth', block: 'start' }); (reset ? $('siteName') : $('siteBrief'))?.focus?.(); }, 60);
      };
      bar.addEventListener('click', e => { const b = e.target.closest('[data-again]'); if (b) exit(b.dataset.again === 'new'); });
      new MutationObserver(() => { dl.disabled ? section.classList.remove('has-result') : enter(); }).observe(dl, { attributes: true, attributeFilter: ['disabled'] });
      new MutationObserver(() => { if (!make.disabled && !dl.disabled) enter(); }).observe(make, { attributes: true, attributeFilter: ['disabled'] });
      enter();
    }
  }


  // ---- One entry point for "build me a site": used by the builder form, the home box and chips.
  const guessType = t => /חנות|תכשיט|מוצר|למכור|איקומרס|אי-?קומרס|e-?commerce|online store|sell products|\bshop\b|\bstore\b|jewelry|jewellery|sell online/i.test(t) ? 'Online store'
    : /תיק עבודות|מעצב|צלם|portfolio|photographer|designer/i.test(t) ? 'Portfolio'
    : /דף נחיתה|קמפיין|landing page/i.test(t) ? 'Landing page' : 'Business website';
  const guessName = t => { const m = String(t).match(/(?:בשם|שם העסק|העסק נקרא|קוראים לעסק|קוראים לו|נקרא|called|named)[: ]+["“”']?([^,.!"“”'\n]{2,40})/i); return m ? m[1].trim() : ''; };
  function note(text, kind) {
    const host = document.querySelector('.builder-preview-panel'); if (!host) return;
    let n = document.getElementById('nbBuildMsg');
    if (!n) { n = document.createElement('p'); n.id = 'nbBuildMsg'; n.className = 'nb-build-msg'; n.setAttribute('role', 'status'); host.prepend(n); }
    n.textContent = text; n.dataset.kind = kind || 'info'; n.hidden = !text;
  }
  window.NovaBuildEasyBuild = function (name, idea, design) {
    idea = String(idea || '').trim(); name = String(name || '').trim();
    if (!idea && !name) return false;
    document.querySelector('.nav-item[data-view="builder"]')?.click();
    const set = (id, v) => { const e = $(id); if (e) e.value = v; };
    set('siteName', name || guessName(idea) || (he() ? 'העסק שלי' : 'My business'));
    set('siteBrief', idea || name); set('siteHeadline', ''); set('siteButton', '');
    for (const id of ['siteImage','siteImageAbout','siteImageAmbience','siteImageService1','siteImageService2','siteImageService3','siteImageService1For','siteImageService2For','siteImageService3For','siteContact','siteWhatsapp','siteWaMessage','siteInstagram','siteAddress','siteHours','siteTestimonials']) set(id,''); set('siteGallery','[]');
    const type = design?.type || guessType(idea), sel = $('siteType');
    set('siteStyle', 'ai'); set('siteTheme','');
    if (design?.style && [...($('siteStyle')?.options ?? [])].some(o => o.value === design.style)) {
      set('siteStyle', design.style);
      set('siteTheme', design.theme || ''); // Do not inherit a previous project's palette.
      if ([...($('siteGoal')?.options ?? [])].some(o => o.value === design.goal)) set('siteGoal', design.goal);
    }
    if (sel) { const o = [...sel.options].find(o => o.value === type || o.textContent === type); if (o) sel.value = o.value; }
    const mk = $('makeAIWebsite'), starter = $('makeBrief'), dlb = $('downloadSite');
    const signedIn = Boolean(window.NovaBuildAuth?.getCurrentUser?.());
    const toStarter = why => { starter?.click(); note(why, 'info'); };
    note('', 'info');
    if (signedIn && mk) {
      mk.click(); const t0 = Date.now();
      const wait = setInterval(() => {
        if (mk.disabled && Date.now() - t0 < 120000) return;
        clearInterval(wait);
        if (dlb?.disabled) note(he() ? 'יצירת AI נכשלה. לא הוצגה תבנית במקום האתר. לחצו שוב על בניית אתר AI.' : 'AI generation failed. No template was substituted. Please retry the AI builder.', 'error');
        else note(he() ? 'האתר מוכן! אפשר לפרסם אותו ולקבל קישור אמיתי.' : 'Your site is ready! You can publish it to get a real link.', 'ok');
      }, 500);
    } else {
      toStarter(he() ? 'בניתי לך גרסה ראשונה. כדי לקבל גרסת AI מלאה ולפרסם באינטרנט, פתח חשבון חינם (שם למעלה).' : 'Here is a first version. Sign up free (top bar) to get the full AI version and publish.');
    }
    setTimeout(() => (document.querySelector('.builder-preview-panel') || document.body).scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return true;
  };

  // ---- Connections page: every network, honest status
  const grid = $('cnGrid');
  if (grid) {
    const nets = [
      ['Facebook', 'f', 'דף עסקי · פרסום פוסטים באישורך', 'live'],
      ['Instagram', '◎', 'חשבון עסקי · פרסום פוסטים באישורך', 'live'],
      ['WhatsApp Business', '✆', 'בוט שעונה ללקוחות', 'soon'],
      ['TikTok', '♪', 'פרסום וידאו ומדדים', 'soon'],
      ['YouTube', '▶', 'ערוץ וסרטונים', 'soon'],
      ['LinkedIn', 'in', 'דף חברה ופוסטים', 'soon'],
      ['X (Twitter)', '𝕏', 'פרסום פוסטים', 'soon'],
      ['Google Business', 'G', 'כרטיס העסק ב-Google Maps', 'soon'],
      ['Snapchat', '👻', 'מודעות וסטורי', 'soon'],
      ['Pinterest', 'P', 'לוחות ופינים', 'soon']
    ];
    grid.replaceChildren(...nets.map(([n, ic, d, st]) => {
      // Meta cards start as "not connected"; social-connect.js replaces this with the real status from the database.
      const c = document.createElement('div'); c.className = 'cn-card' + (st === 'live' ? ' cn-off' : '');
      if (st === 'live') c.dataset.net = n.toLowerCase();
      c.innerHTML = '<span class="cn-ic"></span><div><strong></strong><small></small></div><em></em>';
      c.querySelector('.cn-ic').textContent = ic; c.querySelector('strong').textContent = n; c.querySelector('small').textContent = d;
      c.querySelector('em').textContent = st === 'live' ? 'לא מחובר' : 'בקרוב';
      return c;
    }));
    window.dispatchEvent(new Event('novabuild:cn-ready'));
  }
})();
