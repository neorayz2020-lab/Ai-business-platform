/* NovaBuild AI: advertising strategist. Calls the ad-strategist function (AI research with Google Search) and draws the result as charts.
   Scores are AI fit estimates from web research, NOT real campaign data; the page says so. All text is set with textContent. */
(() => {
  const root = document.getElementById('adStrategist');
  if (!root) return;
  const auth = () => window.NovaBuildAuth;
  const COLORS = ['#b8934a', '#2f5fb0', '#1f6b52', '#b66f78', '#6a4fb3', '#c0653a'];
  const NS = 'http://www.w3.org/2000/svg';
  const state = { busy: false, result: null, error: '', field: '', budget: '', goal: 'leads' };

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); kids.forEach(c => c && n.append(c)); return n; };

  async function run(event) {
    event.preventDefault();
    const f = event.target.elements;
    state.field = f.field.value.trim(); state.budget = f.budget.value.trim(); state.goal = f.goal.value;
    if (!state.field) { state.error = 'כתוב את תחום העסק במילים ספורות.'; return render(); }
    if (!auth()?.getCurrentUser?.()) { state.error = 'כדי להפעיל את האסטרטג צריך להתחבר לחשבון.'; return render(); }
    state.busy = true; state.error = ''; state.result = null; render();
    try {
      let profile = '';
      try { const p = await auth().getGenerationProfile(); if (p) profile = JSON.stringify(p); } catch (_) {}
      const { data, error } = await auth().getClient().functions.invoke('ad-strategist', { body: { field: state.field, goal: state.goal, budget: state.budget, businessProfile: profile } });
      if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (_) {} throw new Error(m); }
      if (!data?.channels) throw new Error(data?.error || 'תשובה ריקה');
      state.result = data;
    } catch (e) { state.error = 'לא הצלחתי להכין אסטרטגיה: ' + (e.message || ''); }
    state.busy = false; render();
  }

  function barChart(rows) {
    const rowH = 46, w = 560, labelW = 150, barMax = w - labelW - 50, h = rows.length * rowH + 10;
    const g = svg('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img', 'aria-label': 'התאמת ערוצים לעסק, הערכת AI', class: 'as-svg' });
    rows.forEach((r, i) => {
      const y = i * rowH + 8;
      const label = svg('text', { x: w - 4, y: y + 20, 'text-anchor': 'end', class: 'as-label' }); label.textContent = r.channel;
      const track = svg('rect', { x: 40, y: y + 8, width: barMax, height: 16, rx: 8, class: 'as-track' });
      const bar = svg('rect', { x: 40 + barMax * (1 - r.fitScore / 100), y: y + 8, width: Math.max(6, barMax * r.fitScore / 100), height: 16, rx: 8, fill: COLORS[i % COLORS.length] });
      const val = svg('text', { x: 34, y: y + 21, 'text-anchor': 'end', class: 'as-value' }); val.textContent = r.fitScore;
      g.append(track, bar, label, val);
    });
    return g;
  }
  function donut(rows) {
    const size = 200, r = 70, c = 2 * Math.PI * r; let offset = 0;
    const g = svg('svg', { viewBox: '0 0 ' + size + ' ' + size, role: 'img', 'aria-label': 'חלוקת תקציב מומלצת', class: 'as-donut' });
    g.append(svg('circle', { cx: 100, cy: 100, r, fill: 'none', stroke: 'rgba(128,140,170,.18)', 'stroke-width': 26 }));
    rows.forEach((row, i) => {
      const len = c * row.budgetPercent / 100;
      g.append(svg('circle', { cx: 100, cy: 100, r, fill: 'none', stroke: COLORS[i % COLORS.length], 'stroke-width': 26, 'stroke-dasharray': len + ' ' + (c - len), 'stroke-dashoffset': -offset, transform: 'rotate(-90 100 100)' }));
      offset += len;
    });
    const t = svg('text', { x: 100, y: 106, 'text-anchor': 'middle', class: 'as-center' }); t.textContent = '100%'; g.append(t);
    return g;
  }
  const money = (budget, pct) => { const n = Number(budget); return n > 0 ? ' · ₪' + Math.round(n * pct / 100).toLocaleString('he-IL') : ''; };

  function render() {
    root.replaceChildren();
    const form = el('form', { class: 'as-form', onsubmit: run },
      el('label', { class: 'gh-field' }, el('span', { text: 'מה תחום העסק? (כמה מילים)' }), el('input', { name: 'field', maxlength: '200', required: true, value: state.field, placeholder: 'למשל: סלון ציפורניים בחיפה' })),
      el('label', { class: 'gh-field' }, el('span', { text: 'מה המטרה?' }), el('select', { name: 'goal' }, [['leads', 'להביא פניות ולידים'], ['sales', 'למכור'], ['awareness', 'שיותר אנשים יכירו אותי']].map(([v, t]) => el('option', { value: v, text: t, selected: v === state.goal })))),
      el('label', { class: 'gh-field' }, el('span', { text: 'תקציב חודשי בשקלים (לא חובה)' }), el('input', { name: 'budget', type: 'number', min: '0', step: '50', value: state.budget, placeholder: '2000' })),
      el('button', { class: 'primary', type: 'submit', disabled: state.busy, text: state.busy ? 'ה-AI חוקר… זה לוקח עד חצי דקה' : 'בנה לי אסטרטגיית פרסום ✦' }));
    root.append(form);
    if (state.error) root.append(el('p', { class: 'gh-msg', 'data-kind': 'error', text: state.error }));
    const res = state.result;
    if (!res) return;
    root.append(el('div', { class: 'as-summary' }, el('h3', { text: 'התמונה הכללית' }), el('p', { text: res.summary }), el('p', { class: 'muted', text: 'קהל מומלץ: ' + res.audience })));
    const legend = el('ul', { class: 'as-legend' }, res.channels.map((c, i) => el('li', {}, el('i', { style: 'background:' + COLORS[i % COLORS.length] }), el('span', { text: c.channel + ' · ' + c.budgetPercent + '%' + money(state.budget, c.budgetPercent) }))));
    root.append(el('div', { class: 'as-charts' },
      el('div', { class: 'panel' }, el('h3', { text: 'איפה כדאי לפרסם? (התאמה 0 עד 100)' }), barChart(res.channels)),
      el('div', { class: 'panel as-donut-panel' }, el('h3', { text: 'חלוקת תקציב מומלצת' }), donut(res.channels), legend)));
    root.append(el('div', { class: 'as-cards' }, res.channels.map((c, i) => el('article', { class: 'as-card', style: 'border-top-color:' + COLORS[i % COLORS.length] },
      el('h4', { text: (i + 1) + '. ' + c.channel + ' · התאמה ' + c.fitScore }),
      el('p', { text: c.why }), el('p', {}, el('b', { text: 'רעיון למודעה: ' }), c.creativeIdea), el('p', { class: 'muted' }, el('b', { text: 'שים לב: ' }), c.risk)))));
    root.append(el('div', { class: 'as-first' }, el('h3', { text: 'הצעד הראשון שלך' }), el('p', { text: res.firstTest })));
    root.append(el('p', { class: 'fine-print', text: res.grounded ? 'הציונים וחלוקת התקציב הם הערכות AI על סמך מחקר באינטרנט, ולא נתוני קמפיין אמיתיים. בדוק את המקורות והתחל בניסוי קטן.' : 'ההערכה נוצרה בלי חיפוש חי ולכן ייתכן שאינה עדכנית. אלה הערכות AI ולא נתוני קמפיין אמיתיים.' }));
    const safe = (res.sources || []).filter(s => /^https:\/\//.test(s.url));
    if (safe.length) root.append(el('div', { class: 'resource-links' }, el('h3', { text: 'מקורות' }), safe.map(s => el('a', { class: 'text-link', href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title + ' ↗' }))));
  }
  render();
})();
