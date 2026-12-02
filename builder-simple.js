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
  }

  // ---- Connections page: every network, honest status
  const grid = $('cnGrid');
  if (grid) {
    const nets = [
      ['Facebook', 'f', 'חיבור רשמי נדרש לפני פרסום', 'setup'],
      ['Instagram', '◎', 'חיבור רשמי נדרש לפני פרסום', 'setup'],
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
      const c = document.createElement('div'); c.className = 'cn-card' + (st === 'live' ? ' cn-live' : '');
      c.innerHTML = '<span class="cn-ic"></span><div><strong></strong><small></small></div><em></em>';
      c.querySelector('.cn-ic').textContent = ic; c.querySelector('strong').textContent = n; c.querySelector('small').textContent = d;
      c.querySelector('em').textContent = st === 'live' ? 'מחובר במערכת' : st === 'setup' ? 'ממתין להגדרה ובדיקות' : 'בקרוב';
      return c;
    }));
  }
})();
