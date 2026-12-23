/* NovaBuild AI: "My journey" guide, trend finder, saved leads and ad metrics.
   Data lives in the signed-in user's Supabase account (tables: leads, ad_metrics). Text is rendered with
   textContent only. Ad numbers are typed in by the owner; nothing here reads from or posts to ad platforms. */
(() => {
  const lang = () => window.NovaBuildI18n?.getLanguage?.() || 'he';
  const t = (he, en) => (lang() === 'en' ? en : he);
  const auth = () => window.NovaBuildAuth;
  const client = () => auth()?.getClient?.() || null;
  const user = () => auth()?.getCurrentUser?.() || null;
  const go = view => document.querySelector('.nav-item[data-view="' + view + '"]')?.click();

  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return node;
  }

  const STAGES = [
    ['new', 'חדש', 'New'], ['contacted', 'נוצר קשר', 'Contacted'], ['quote', 'הצעת מחיר', 'Quote sent'],
    ['won', 'נסגר', 'Won'], ['lost', 'לא נסגר', 'Lost']
  ];
  const SOURCES = [
    ['instagram', 'Instagram', 'Instagram'], ['facebook', 'Facebook', 'Facebook'], ['google', 'Google', 'Google'],
    ['tiktok', 'TikTok', 'TikTok'], ['x', 'X', 'X'], ['snapchat', 'Snapchat', 'Snapchat'], ['linkedin', 'LinkedIn', 'LinkedIn'], ['youtube', 'YouTube', 'YouTube'], ['whatsapp', 'WhatsApp', 'WhatsApp'], ['website', 'האתר', 'Website'],
    ['referral', 'המלצה', 'Referral'], ['other', 'אחר', 'Other']
  ];
  const CHANNELS = ['Facebook / Instagram', 'Google Ads', 'TikTok', 'LinkedIn', 'WhatsApp', t('אחר', 'Other')];
  const stageLabel = key => { const s = STAGES.find(x => x[0] === key); return s ? t(s[1], s[2]) : key; };
  const sourceLabel = key => { const s = SOURCES.find(x => x[0] === key); return s ? t(s[1], s[2]) : key; };
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const fmt = (n, digits = 0) => num(n).toLocaleString(lang() === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: digits, minimumFractionDigits: digits });
  const money = n => '₪' + fmt(n, 2);

  const state = { signedIn: false, leads: [], metrics: [], projects: 0, profile: null, error: '', loading: false, trendsDone: false };

  function flagsKey() { return 'nb-journey-' + (user()?.id || 'guest'); }
  function readFlags() { try { return JSON.parse(localStorage.getItem(flagsKey()) || '{}') || {}; } catch (_) { return {}; } }
  function writeFlag(id, value) {
    try { const f = readFlags(); f[id] = value; localStorage.setItem(flagsKey(), JSON.stringify(f)); } catch (_) {}
  }

  async function load() {
    const c = client();
    const u = user();
    state.signedIn = Boolean(c && u);
    state.error = '';
    if (!state.signedIn) { state.leads = []; state.metrics = []; state.projects = 0; state.profile = null; renderAll(); return; }
    state.loading = true; renderAll();
    try {
      const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      const [leads, metrics, projects] = await Promise.all([
        c.from('leads').select('*').order('created_at', { ascending: false }).limit(500),
        c.from('ad_metrics').select('*').gte('metric_date', since).order('metric_date', { ascending: false }).limit(500),
        c.from('website_projects').select('id', { count: 'exact', head: true })
      ]);
      const failed = [leads, metrics].find(r => r.error);
      if (failed) throw new Error(failed.error.message || 'query failed');
      state.leads = leads.data || [];
      state.metrics = metrics.data || [];
      state.projects = projects.error ? 0 : (projects.count || 0);
      try { state.profile = await auth().getGenerationProfile(); } catch (_) { state.profile = null; }
    } catch (error) {
      state.error = t('לא הצלחתי לטעון את הנתונים. ייתכן שהטבלאות עדיין לא נוצרו ב-Supabase (צריך להריץ את קובץ ה-SQL החדש). ', 'Could not load your data. The new tables may not exist yet in Supabase (run the new SQL file). ') + (error.message || '');
    }
    state.loading = false;
    renderAll();
  }

  /* ---------- leads and stats ---------- */
  function stats() {
    const now = Date.now();
    const week = state.leads.filter(l => now - new Date(l.created_at).getTime() <= 7 * 86400000).length;
    const won = state.leads.filter(l => l.stage === 'won').length;
    const spend = state.metrics.reduce((s, m) => s + num(m.spend), 0);
    const impressions = state.metrics.reduce((s, m) => s + num(m.impressions), 0);
    const clicks = state.metrics.reduce((s, m) => s + num(m.clicks), 0);
    const adLeads = state.metrics.reduce((s, m) => s + num(m.leads), 0);
    const leads30 = state.leads.filter(l => now - new Date(l.created_at).getTime() <= 30 * 86400000).length;
    const leadsForCpl = adLeads || leads30;
    return {
      total: state.leads.length, week, won,
      conversion: state.leads.length ? won / state.leads.length * 100 : null,
      spend, impressions, clicks,
      ctr: impressions ? clicks / impressions * 100 : null,
      cpc: clicks ? spend / clicks : null,
      cpl: leadsForCpl && spend ? spend / leadsForCpl : null
    };
  }
  const dash = v => (v === null ? '—' : v);

  function kpi(label, value, hint) {
    return el('div', { class: 'gh-kpi' }, el('span', { text: label }), el('strong', { text: String(value) }), hint ? el('small', { text: hint }) : null);
  }

  function bySourceBars() {
    const counts = {};
    state.leads.forEach(l => { counts[l.source] = (counts[l.source] || 0) + 1; });
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return el('p', { class: 'muted', text: t('עדיין אין לידים להצגה.', 'No leads to show yet.') });
    const max = entries[0][1];
    return el('div', { class: 'gh-bars' }, entries.map(([source, n]) =>
      el('div', { class: 'gh-bar-row' },
        el('span', { text: sourceLabel(source) }),
        el('div', { class: 'gh-bar-track' }, el('i', { style: 'width:' + Math.max(6, n / max * 100) + '%' })),
        el('b', { text: String(n) }))));
  }

  async function addLead(event) {
    event.preventDefault();
    const form = event.target;
    const name = form.elements.name.value.trim();
    if (!name) return;
    const value = form.elements.value.value.trim();
    const record = {
      user_id: user().id, name: name.slice(0, 160), contact: form.elements.contact.value.trim().slice(0, 200),
      source: form.elements.source.value, notes: form.elements.notes.value.trim().slice(0, 1000),
      value: value === '' ? null : Math.max(0, num(value))
    };
    const { error } = await client().from('leads').insert(record);
    if (error) { setMsg(form, t('לא הצלחתי לשמור: ', 'Could not save: ') + error.message, true); return; }
    form.reset();
    await load();
  }
  async function setStage(id, stage) {
    const { error } = await client().from('leads').update({ stage }).eq('id', id);
    if (error) state.error = error.message;
    await load();
  }
  async function removeLead(id) {
    if (!window.confirm(t('למחוק את הליד הזה?', 'Delete this lead?'))) return;
    const { error } = await client().from('leads').delete().eq('id', id);
    if (error) state.error = error.message;
    await load();
  }
  function setMsg(form, text, isError) {
    const box = form.querySelector('.gh-msg');
    if (box) { box.textContent = text; box.dataset.kind = isError ? 'error' : 'ok'; }
  }

  // Leads list: search, filter by stage, "waiting too long" flag, one-tap WhatsApp / call / email, value and notes.
  const lx = { q: '', stage: 'all' };
  const phoneDigits = c => { const d = String(c || '').replace(/[\s().-]/g, '').replace(/^\+/, ''); return /^\d{9,15}$/.test(d) ? d.replace(/^0(?=5\d{8}$)/, '972') : ''; };
  const ago = d => { const h = Math.floor((Date.now() - new Date(d).getTime()) / 3600000); const dd = Math.floor(h / 24); return h < 1 ? t('עכשיו', 'just now') : h === 1 ? t('לפני שעה', '1h ago') : h < 24 ? t('לפני ' + h + ' שעות', h + 'h ago') : dd === 1 ? t('אתמול', 'yesterday') : t('לפני ' + dd + ' ימים', dd + 'd ago'); };
  function leadCard(lead) {
    const late = lead.stage === 'new' && Date.now() - new Date(lead.created_at).getTime() > 24 * 3600000;
    const wa = phoneDigits(lead.contact);
    const mail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(lead.contact || '') ? lead.contact : '';
    const notes = String(lead.notes || '').replace(/\n*מהאתר \/s\/[a-z0-9-]+\s*$/, '').trim();
    const select = el('select', { 'aria-label': t('שלב הליד', 'Lead stage'), onchange: e => setStage(lead.id, e.target.value) },
      STAGES.map(s => el('option', { value: s[0], selected: s[0] === lead.stage, text: t(s[1], s[2]) })));
    return el('article', { class: 'lx-card' + (late ? ' late' : '') },
      el('div', { class: 'lx-top' }, el('b', { text: lead.name }), lead.value != null ? el('span', { class: 'lx-value', text: money(lead.value) }) : null),
      el('div', { class: 'lx-meta' }, el('span', { class: 'lx-tag', text: sourceLabel(lead.source) }), el('span', { text: ago(lead.created_at) }),
        lead.contact ? el('span', { dir: 'ltr', text: lead.contact }) : null, late ? el('span', { class: 'lx-late', text: t('⏳ מחכה לתשובה', '⏳ Waiting for reply') }) : null),
      notes ? el('p', { class: 'lx-notes', text: notes }) : null,
      el('div', { class: 'lx-actions' }, select,
        wa ? el('a', { class: 'lx-wa', href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(t('היי ' + lead.name + ', ', 'Hi ' + lead.name + ', ')), target: '_blank', rel: 'noopener', text: t('וואטסאפ', 'WhatsApp') }) : null,
        wa ? el('a', { class: 'lx-call', href: 'tel:+' + wa, text: t('חיוג', 'Call') }) : null,
        mail ? el('a', { class: 'lx-call', href: 'mailto:' + mail, text: t('מייל', 'Email') }) : null,
        el('button', { class: 'lx-del', type: 'button', 'aria-label': t('מחיקה', 'Delete'), onclick: () => removeLead(lead.id), text: '✕' })));
  }
  function leadsTable() {
    if (!state.leads.length) return el('p', { class: 'muted', text: t('עוד אין לידים. הוסף את הראשון בטופס למעלה, או העתק אליו פניות מוואטסאפ ומהרשתות.', 'No leads yet. Add your first one above, or copy in inquiries from WhatsApp and social media.') });
    const box = el('div');
    const list = el('div', { class: 'lx-list' });
    const count = k => k === 'all' ? state.leads.length : k === 'late' ? state.leads.filter(l => l.stage === 'new' && Date.now() - new Date(l.created_at).getTime() > 86400000).length : state.leads.filter(l => l.stage === k).length;
    const chips = el('div', { class: 'lx-chips' });
    const draw = () => {
      chips.replaceChildren(...[['all', 'הכול', 'All'], ['late', 'מחכים לתשובה', 'Waiting'], ...STAGES].map(([k, he, en]) =>
        el('button', { type: 'button', class: 'lx-chip' + (lx.stage === k ? ' on' : ''), onclick: () => { lx.stage = k; draw(); } }, t(he, en), el('b', { text: String(count(k)) }))));
      const q = lx.q.toLowerCase();
      const shown = state.leads.filter(l => (lx.stage === 'all' || (lx.stage === 'late' ? l.stage === 'new' && Date.now() - new Date(l.created_at).getTime() > 86400000 : l.stage === lx.stage))
        && (!q || [l.name, l.contact, l.notes, sourceLabel(l.source)].some(v => String(v || '').toLowerCase().includes(q))));
      list.replaceChildren(...(shown.length ? shown.slice(0, 150).map(leadCard) : [el('p', { class: 'lx-empty', text: t('לא נמצאו לידים.', 'No leads found.') })]));
    };
    const search = el('input', { type: 'search', value: lx.q, placeholder: t('חיפוש לפי שם, טלפון או הערה…', 'Search name, phone or note…'), 'aria-label': t('חיפוש לידים', 'Search leads'), oninput: e => { lx.q = e.target.value; draw(); } });
    const csv = () => {
      const rows = [['name', 'contact', 'source', 'stage', 'value', 'notes', 'created_at'], ...state.leads.map(l => [l.name, l.contact, l.source, l.stage, l.value ?? '', l.notes, l.created_at])];
      const text = '﻿' + rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
      const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), download: 'novabuild-leads.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    box.append(el('div', { class: 'lx-bar' }, search, el('button', { type: 'button', class: 'secondary', onclick: csv, text: t('⬇ ייצוא לאקסל', '⬇ Export to Excel') })), chips, list);
    draw();
    return box;
  }

  /* ---------- ad metrics ---------- */
  async function addMetric(event) {
    event.preventDefault();
    const f = event.target.elements;
    const record = {
      user_id: user().id, channel: f.channel.value.slice(0, 60), metric_date: f.date.value || new Date().toISOString().slice(0, 10),
      spend: Math.max(0, num(f.spend.value)), impressions: Math.max(0, Math.round(num(f.impressions.value))),
      clicks: Math.max(0, Math.round(num(f.clicks.value))), leads: Math.max(0, Math.round(num(f.leads.value)))
    };
    const { error } = await client().from('ad_metrics').insert(record);
    if (error) { setMsg(event.target, t('לא הצלחתי לשמור: ', 'Could not save: ') + error.message, true); return; }
    event.target.reset();
    await load();
  }
  function channelTable() {
    if (!state.metrics.length) return el('p', { class: 'muted', text: t('עוד לא הוזנו נתוני פרסום ב-30 הימים האחרונים.', 'No ad numbers entered in the last 30 days.') });
    const byChannel = {};
    state.metrics.forEach(m => {
      const c = byChannel[m.channel] || (byChannel[m.channel] = { spend: 0, impressions: 0, clicks: 0, leads: 0 });
      c.spend += num(m.spend); c.impressions += num(m.impressions); c.clicks += num(m.clicks); c.leads += num(m.leads);
    });
    const head = el('tr', {}, ...[t('ערוץ', 'Channel'), t('הוצאה', 'Spend'), t('חשיפות', 'Impressions'), t('קליקים', 'Clicks'), 'CTR', t('לידים', 'Leads'), t('עלות לליד', 'Cost per lead')].map(h => el('th', { text: h })));
    const rows = Object.entries(byChannel).map(([name, c]) => el('tr', {},
      el('td', { text: name }), el('td', { text: money(c.spend) }), el('td', { text: fmt(c.impressions) }), el('td', { text: fmt(c.clicks) }),
      el('td', { text: c.impressions ? fmt(c.clicks / c.impressions * 100, 2) + '%' : '—' }), el('td', { text: fmt(c.leads) }),
      el('td', { text: c.leads && c.spend ? money(c.spend / c.leads) : '—' })));
    return el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, head), el('tbody', {}, rows)));
  }

  function field(label, input) { return el('label', { class: 'gh-field' }, el('span', { text: label }), input); }

  function renderHub() {
    const root = document.getElementById('growthHub');
    if (!root) return;
    root.replaceChildren();
    if (!state.signedIn) {
      root.append(el('div', { class: 'panel' },
        el('h3', { text: t('התחבר כדי לראות ולשמור לידים', 'Sign in to see and save leads') }),
        el('p', { class: 'muted', text: t('הלידים והמדדים נשמרים בחשבון שלך בלבד, ואף אחד אחר לא רואה אותם.', 'Leads and numbers are saved to your account only. Nobody else can see them.') }),
        el('button', { class: 'primary', type: 'button', onclick: () => go('account'), text: t('לחשבון והתחברות', 'Go to sign in') })));
      return;
    }
    if (state.error) root.append(el('div', { class: 'notice warning' }, el('span', { text: '!' }), el('div', {}, el('p', { text: state.error }))));
    const s = stats();
    root.append(el('div', { class: 'gh-kpis' },
      kpi(t('סה״כ לידים', 'Total leads'), s.total), kpi(t('ב-7 ימים אחרונים', 'Last 7 days'), s.week),
      kpi(t('אחוז סגירה', 'Close rate'), s.conversion === null ? '—' : fmt(s.conversion, 1) + '%', t('נסגרו מתוך כלל הלידים', 'Won out of all leads')),
      kpi(t('הוצאה (30 יום)', 'Spend (30 days)'), money(s.spend)), kpi(t('עלות לליד', 'Cost per lead'), s.cpl === null ? '—' : money(s.cpl)),
      kpi('CTR', s.ctr === null ? '—' : fmt(s.ctr, 2) + '%', t('קליקים חלקי חשיפות', 'Clicks / impressions')),
      kpi(t('עלות לקליק', 'Cost per click'), s.cpc === null ? '—' : money(s.cpc))));

    const sourceSelect = el('select', { name: 'source' }, SOURCES.map(x => el('option', { value: x[0], text: t(x[1], x[2]) })));
    const leadForm = el('form', { class: 'gh-form', onsubmit: addLead },
      field(t('שם הליד או החברה', 'Lead or company name'), el('input', { name: 'name', required: true, maxlength: '160' })),
      field(t('טלפון או אימייל', 'Phone or email'), el('input', { name: 'contact', maxlength: '200' })),
      field(t('מאיפה הגיע?', 'Where from?'), sourceSelect),
      field(t('שווי משוער (₪, לא חובה)', 'Estimated value (₪, optional)'), el('input', { name: 'value', type: 'number', min: '0', step: '1' })),
      field(t('הערות', 'Notes'), el('input', { name: 'notes', maxlength: '1000' })),
      el('button', { class: 'primary', type: 'submit', text: t('שמור ליד', 'Save lead') }), el('p', { class: 'gh-msg', role: 'status' }));
    root.append(el('div', { class: 'panel' }, el('h3', { text: t('הלידים שלי', 'My leads') }), leadsTable()));
    root.append(el('details', { class: 'panel' }, el('summary', {}, el('h3', { style: 'display:inline', text: t('+ הוספת ליד ידנית', '+ Add a lead manually') })), leadForm));
    root.append(el('div', { class: 'panel' }, el('h3', { text: t('לידים לפי מקור', 'Leads by source') }), bySourceBars()));

    const channelSelect = el('select', { name: 'channel' }, CHANNELS.map(c => el('option', { value: c, text: c })));
    const metricForm = el('form', { class: 'gh-form', onsubmit: addMetric },
      field(t('ערוץ', 'Channel'), channelSelect),
      field(t('תאריך', 'Date'), el('input', { name: 'date', type: 'date', value: new Date().toISOString().slice(0, 10) })),
      field(t('הוצאה (₪)', 'Spend (₪)'), el('input', { name: 'spend', type: 'number', min: '0', step: '0.01', required: true })),
      field(t('חשיפות', 'Impressions'), el('input', { name: 'impressions', type: 'number', min: '0', step: '1' })),
      field(t('קליקים', 'Clicks'), el('input', { name: 'clicks', type: 'number', min: '0', step: '1' })),
      field(t('לידים מהקמפיין', 'Leads from the campaign'), el('input', { name: 'leads', type: 'number', min: '0', step: '1' })),
      el('button', { class: 'primary', type: 'submit', text: t('שמור מדדים', 'Save numbers') }), el('p', { class: 'gh-msg', role: 'status' }));
    root.append(el('div', { class: 'panel' },
      el('h3', { text: t('מדדי פרסום', 'Ad performance') }),
      el('p', { class: 'muted', text: t('כרגע המספרים מוזנים ידנית מתוך מנהל המודעות של כל רשת. סנכרון אוטומטי יתאפשר רק אחרי חיבור רשמי לרשתות.', 'For now you type the numbers from each network\'s ads manager. Automatic sync needs an official platform connection.') }),
      metricForm, channelTable()));
  }

  /* ---------- journey ---------- */
  function steps() {
    const flags = readFlags();
    const u = user();
    const p = state.profile;
    return [
      { id: 'account', title: t('פותחים חשבון חינמי', 'Create a free account'), text: t('כך כל העבודה שלך נשמרת במקום אחד ובטוח.', 'So all your work is saved in one safe place.'), view: 'account', done: Boolean(u) },
      { id: 'profile', title: t('מספרים לנו על העסק', 'Tell us about your business'), text: t('כמה שורות על מה שאתה עושה ולמי, וכל הכלים ידברו בשפה שלך.', 'A few lines about what you do and for whom, and every tool will speak your language.'), view: 'profile', done: Boolean(p && p.business_name) },
      { id: 'site', title: t('בונים את האתר', 'Build your website'), text: t('מתארים את העסק ומקבלים טיוטת אתר יוקרתית. אפשר לערוך ולשמור.', 'Describe the business and get a polished draft. Edit and save it.'), view: 'builder', done: state.projects > 0 },
      { id: 'brand', title: t('לוגו ותמונות לפוסטים', 'Logo and post images'), text: t('יוצרים מראה אחיד לעסק, ומורידים קבצים מוכנים.', 'Create a consistent look and download ready files.'), view: 'creative', manual: true, done: Boolean(flags.brand) },
      { id: 'plan', title: t('תוכנית שיווק', 'Marketing plan'), text: t('מקבלים תוכנית צעד־צעד לקהל ולתקציב שלך.', 'Get a step-by-step plan for your audience and budget.'), view: 'growth', manual: true, done: Boolean(flags.plan) },
      { id: 'trends', title: t('בודקים מה חם עכשיו', 'See what is trending'), text: t('מחפשים טרנדים שמתאימים לעסק ומקבלים רעיונות לתוכן.', 'Find trends that fit your business and get content ideas.'), view: 'journey', anchor: 'trendsPanel', done: Boolean(flags.trends) || state.trendsDone },
      { id: 'leads', title: t('אוספים לידים', 'Collect leads'), text: t('שומרים כל פנייה ועוקבים עד שהיא נסגרת.', 'Save every inquiry and follow it until it closes.'), view: 'crm', done: state.leads.length > 0 },
      { id: 'ads', title: t('מודדים פרסום', 'Measure advertising'), text: t('מזינים הוצאה וקליקים ורואים כמה עולה כל ליד.', 'Enter spend and clicks and see what each lead costs.'), view: 'crm', done: state.metrics.length > 0 },
      { id: 'seo', title: t('מופיעים בגוגל', 'Show up on Google'), text: t('רשימת בדיקה קצרה לפני ההשקה.', 'A short checklist before launch.'), view: 'seo', manual: true, done: Boolean(flags.seo) }
    ];
  }

  function renderJourney() {
    const root = document.getElementById('journeyRoot');
    if (!root) return;
    root.replaceChildren();
    const list = steps();
    const doneCount = list.filter(s => s.done).length;
    const next = list.find(s => !s.done);
    const name = state.profile?.business_name;
    root.append(el('div', { class: 'panel gh-welcome' },
      el('h3', { text: name ? t('היי, ' + name + '! מוכנים להמשיך?', 'Hi, ' + name + '! Ready to continue?') : t('היי! אני כאן ללוות אותך מהרעיון ועד ללקוחות.', 'Hi! I will guide you from idea to customers.') }),
      el('p', { class: 'muted', text: next ? t('הצעד הבא שלך: ', 'Your next step: ') + next.title : t('סיימת את כל השלבים. מעולה! אפשר לחזור לכל כלי ולשפר.', 'You finished every step. Great! You can revisit any tool to improve it.') }),
      el('div', { class: 'progress-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(list.length), 'aria-valuenow': String(doneCount) }, el('div', { style: 'width:' + (doneCount / list.length * 100) + '%' })),
      el('p', { class: 'muted', text: t(doneCount + ' מתוך ' + list.length + ' שלבים הושלמו', doneCount + ' of ' + list.length + ' steps done') }),
      next ? el('button', { class: 'primary', type: 'button', onclick: () => open(next), text: t('בוא נמשיך', 'Let\'s continue') }) : null));

    root.append(el('ol', { class: 'gh-steps' }, list.map((step, i) => el('li', { class: 'gh-step' + (step.done ? ' done' : '') + (step === next ? ' next' : '') },
      el('span', { class: 'gh-step-num', 'aria-hidden': 'true', text: step.done ? '✓' : String(i + 1) }),
      el('div', { class: 'gh-step-body' }, el('strong', { text: step.title }), el('p', { class: 'muted', text: step.text })),
      el('div', { class: 'gh-step-actions' },
        el('button', { class: 'secondary', type: 'button', onclick: () => open(step), text: t('פתח', 'Open') }),
        step.manual ? el('button', { class: 'gh-link', type: 'button', onclick: () => { writeFlag(step.id, !step.done); renderJourney(); }, text: step.done ? t('בטל סימון', 'Unmark') : t('סמן כבוצע', 'Mark done') }) : null)))));
  }
  function open(step) {
    go(step.view);
    if (step.anchor) setTimeout(() => document.getElementById(step.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  }

  /* ---------- trends ---------- */
  const trends = { busy: false, result: null, error: '' };
  async function findTrends(event) {
    event.preventDefault();
    if (trends.busy) return;
    const topic = event.target.elements.topic.value.trim();
    if (!topic) return;
    if (!state.signedIn) { trends.error = t('צריך להתחבר לחשבון כדי לחפש טרנדים.', 'Sign in to search trends.'); renderTrends(); return; }
    trends.busy = true; trends.error = ''; trends.result = null; renderTrends();
    try {
      const { data, error } = await client().functions.invoke('business-trends', {
        body: { topic, language: lang(), businessProfile: state.profile && !auth()?.isIndependentBuild?.() ? JSON.stringify(state.profile) : '' }
      });
      if (error) throw new Error(data?.error || error.message || 'request failed');
      if (!data?.text) throw new Error(data?.error || 'empty');
      trends.result = data;
      state.trendsDone = true; writeFlag('trends', true);
    } catch (error) {
      trends.error = t('לא הצלחתי להביא טרנדים כרגע: ', 'Could not fetch trends right now: ') + (error.message || '');
    }
    trends.busy = false;
    renderTrends(); renderJourney();
  }
  function renderTrends() {
    const root = document.getElementById('trendsRoot');
    if (!root) return;
    const topicValue = root.querySelector('input[name="topic"]')?.value || '';
    root.replaceChildren();
    const form = el('form', { class: 'gh-form', onsubmit: findTrends },
      field(t('באיזה תחום או נושא לחפש?', 'Which topic or industry?'), el('input', { name: 'topic', maxlength: '200', required: true, value: topicValue, placeholder: t('לדוגמה: סטודיו לפילאטיס בחיפה', 'e.g. a pilates studio in Haifa') })),
      el('button', { class: 'primary', type: 'submit', disabled: trends.busy, text: trends.busy ? t('מחפש…', 'Searching…') : t('חפש טרנדים', 'Find trends') }));
    root.append(form);
    if (trends.error) root.append(el('p', { class: 'gh-msg', 'data-kind': 'error', text: trends.error }));
    if (trends.result) {
      root.append(el('div', { class: 'output gh-trend-text', text: trends.result.text }));
      root.append(el('p', { class: 'fine-print', text: trends.result.grounded ? t('התשובה מבוססת על חיפוש עדכני ב-Google. בדוק את המקורות לפני שימוש.', 'Based on a live Google search. Check the sources before using.') : t('התשובה נוצרה ללא חיפוש חי ולכן ייתכן שאינה עדכנית.', 'This answer was written without live search, so it may not be current.') }));
      const safe = (trends.result.sources || []).filter(s => /^https:\/\//.test(s.url));
      if (safe.length) root.append(el('div', { class: 'resource-links' }, el('h3', { text: t('מקורות', 'Sources') }), safe.map(s => el('a', { class: 'text-link', href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title + ' ↗' }))));
    }
  }

  function renderAll() { renderHub(); renderJourney(); renderTrends(); }

  window.addEventListener('novabuild:subscription', load);
  window.addEventListener('novabuild:business-profile', load);
  window.addEventListener('novabuild:new-leads', load); // a lead just arrived from a published site (lead-alerts.js)
  window.addEventListener('novabuild:language', renderAll);
  document.querySelectorAll('.nav-item[data-view="crm"],.nav-item[data-view="journey"]').forEach(b => b.addEventListener('click', () => { if ((client() && user()) !== state.signedIn) load(); else if (state.signedIn) load(); }));
  document.addEventListener('DOMContentLoaded', renderAll);
  renderAll();
  setTimeout(load, 1200);
  window.NovaBuildGrowthHub = { reload: load };
})();
