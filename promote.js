/* NovaBuild AI — "קידום ומימון" (promotion & ad funding hub).
   1. The owner picks a goal, monthly budget and networks.
   2. The AI (business-agent, mode "campaign") prepares one ready-to-launch campaign per network:
      budget split, audience, ad copy, keywords, image idea and click-by-click setup steps.
   3. Each campaign is saved to the owner's account (table campaigns, RLS: owner only) as a draft.
   4. The owner opens that network's own ads manager (deep link), creates the campaign there and pays from the
      business's own ad account. NovaBlink never holds or spends money.
   5. Results (spend, clicks, leads) are entered per campaign into ad_metrics and shown as totals.
   All text is set with textContent (no HTML from the AI is ever rendered). */
(() => {
  const root = document.getElementById('promoteRoot');
  if (!root) return;
  const lang = () => window.NovaBuildI18n?.getLanguage?.() || 'he';
  const t = (he, en) => (lang() === 'en' ? en : he);
  const auth = () => window.NovaBuildAuth;
  const client = () => auth()?.getClient?.() || null;
  const user = () => auth()?.getCurrentUser?.() || null;

  // Network → icon, colour, the official place where ads are created and paid for.
  const NETWORKS = [
    { key: 'Facebook', icon: 'f', color: '#4f86f7', url: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns', he: 'פייסבוק' },
    { key: 'Instagram', icon: '◎', color: '#e1306c', url: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns', he: 'אינסטגרם' },
    { key: 'WhatsApp', icon: '✆', color: '#25d366', url: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns', he: 'וואטסאפ (מודעה לצ׳אט)' },
    { key: 'Google Search', icon: 'G', color: '#f4b400', url: 'https://ads.google.com/aw/campaigns/new', he: 'גוגל חיפוש' },
    { key: 'YouTube', icon: '▶', color: '#ff4e45', url: 'https://ads.google.com/aw/campaigns/new', he: 'יוטיוב' },
    { key: 'TikTok', icon: '♪', color: '#25f4ee', url: 'https://ads.tiktok.com/i18n/creation', he: 'טיקטוק' },
    { key: 'LinkedIn', icon: 'in', color: '#2d8cff', url: 'https://www.linkedin.com/campaignmanager/', he: 'לינקדאין' },
    { key: 'X', icon: '𝕏', color: '#e7e9ea', url: 'https://ads.x.com/', he: 'X (טוויטר)' },
    { key: 'Snapchat', icon: '👻', color: '#fffc00', url: 'https://ads.snapchat.com/', he: 'סנאפצ׳ט' },
    { key: 'Pinterest', icon: 'P', color: '#e60023', url: 'https://ads.pinterest.com/', he: 'פינטרסט' }
  ];
  const NET = Object.fromEntries(NETWORKS.map(n => [n.key, n]));
  const GOALS = [['leads', 'פניות ולידים', 'Leads and inquiries'], ['messages', 'הודעות בוואטסאפ', 'WhatsApp messages'], ['sales', 'מכירות', 'Sales'], ['awareness', 'חשיפה למותג', 'Brand awareness'], ['traffic', 'כניסות לאתר', 'Website visits']];
  const STATUS = { draft: ['טיוטה', 'Draft'], approved: ['מאושר', 'Approved'], launched: ['באוויר', 'Live'], paused: ['מושהה', 'Paused'], done: ['הסתיים', 'Ended'] };

  const state = { busy: false, error: '', result: null, saved: [], metrics: [], picked: new Set(['Facebook', 'Instagram', 'Google Search', 'TikTok']), images: {}, openResults: null, businessName: '', logoUrl: '', posts: null, postsBusy: false, postsError: '' };
  let buildEpoch=0,activeOwner=null;
  const money = n => '₪' + Math.round(Number(n) || 0).toLocaleString('he-IL');

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(k => k != null && n.append(k.nodeType ? k : document.createTextNode(String(k))));
    return n;
  }
  const field = (label, input) => el('label', { class: 'pr-field' }, el('span', { text: label }), input);
  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); btn.textContent = t('הועתק ✓', 'Copied ✓'); setTimeout(() => { btn.textContent = t('העתק', 'Copy'); }, 1500); }
    catch (_) { btn.textContent = t('לא הועתק', 'Not copied'); }
  }

  /* ---------- data ---------- */
  async function loadSaved() {
    const c = client(); if (!c || !user()) { state.saved = []; state.metrics = []; return; }
    const [camps, mets] = await Promise.all([
      c.from('campaigns').select('*').order('created_at', { ascending: false }).limit(60),
      c.from('ad_metrics').select('*').order('metric_date', { ascending: false }).limit(500)
    ]);
    state.saved = camps.error ? [] : (camps.data || []);
    state.metrics = mets.error ? [] : (mets.data || []);
  }
  async function saveDrafts(result, form) {
    const c = client(); if (!c || !user()) return;
    const stamp = new Date().toLocaleDateString('he-IL');
    const rows = result.campaigns.map(cp => ({
      user_id: user().id, network: cp.network, objective: cp.objective || '', budget_monthly: cp.budgetMonthly || 0, status: 'draft',
      name: (form.business || 'קמפיין').slice(0, 100) + ' · ' + cp.network + ' · ' + stamp,
      plan: Object.assign({}, cp, { goal: form.goal, area: form.area })
    }));
    const { data, error } = await c.from('campaigns').insert(rows).select('id,network');
    if (!error && data) data.forEach(r => { const cp = result.campaigns.find(x => x.network === r.network && !x.id); if (cp) cp.id = r.id; });
  }
  async function setStatus(id, status) {
    const c = client(); if (!c || !id) return;
    await c.from('campaigns').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    await loadSaved(); render();
  }
  async function addResults(camp, form) {
    const c = client(); if (!c || !user()) return;
    const f = form.elements, num = v => Math.max(0, Number(String(v).replace(/[^\d.]/g, '')) || 0);
    const { error } = await c.from('ad_metrics').insert({
      user_id: user().id, channel: camp.network.slice(0, 60), metric_date: f.date.value || new Date().toISOString().slice(0, 10),
      spend: num(f.spend.value), impressions: Math.round(num(f.impressions.value)), clicks: Math.round(num(f.clicks.value)), leads: Math.round(num(f.leads.value))
    });
    if (error) { alertMsg(form, t('לא נשמר: ', 'Not saved: ') + error.message); return; }
    state.openResults = null; await loadSaved(); render();
  }
  const alertMsg = (form, text) => { let m = form.querySelector('.pr-msg'); if (!m) { m = el('p', { class: 'pr-msg' }); form.append(m); } m.textContent = text; };

  async function build(event) {
    event.preventDefault();
    const owner=user()?.id,run=++buildEpoch;const stillCurrent=()=>owner===user()?.id&&run===buildEpoch;
    const f = event.target.elements;
    const form = { business: f.business.value.trim(), offer: f.offer.value.trim(), audience: f.audience.value.trim(), area: f.area.value.trim(), goal: f.goal.value, budget: Number(f.budget.value) || 0 };
    if (!user()) { state.error = t('צריך להתחבר לחשבון כדי לבנות קמפיינים.', 'Sign in to build campaigns.'); render(); return; }
    if (!form.business && !form.offer) { state.error = t('כתוב מה העסק ומה רוצים לקדם.', 'Describe the business and what to promote.'); render(); return; }
    if (!state.picked.size) { state.error = t('בחר לפחות רשת אחת.', 'Pick at least one network.'); render(); return; }
    state.busy = true; state.error = ''; state.result = null; state.images = {};state.logoUrl=''; render();
    try {
      let profile = null; try { profile = await auth()?.getGenerationProfile?.(); } catch (_) {}
      if(!stillCurrent())return;
      const { data, error } = await client().functions.invoke('business-agent', { body: Object.assign({ mode: 'campaign', networks: [...state.picked], businessProfile: profile ? JSON.stringify(profile) : '' }, form) });
      if(!stillCurrent())return;
      if (error) { let msg = error.message; try { const b = await error.context.json(); msg = b.error || msg; } catch (_) {} throw new Error(msg); }
      if (!data?.campaigns?.length) throw new Error(data?.error || t('לא התקבלו קמפיינים. נסה שוב.', 'No campaigns came back. Try again.'));
      state.result = data; state.businessName = form.business || profile?.business_name || '';
      state.logoUrl = profile?.business_name && profile.business_name.trim()===state.businessName.trim() ? profile.logo_url||'' : '';
      await saveDrafts(data, form);
      if(!stillCurrent())return;await loadSaved();
      // Give-once: fill any still-empty profile fields from what was typed here, so other screens stop asking.
      window.NovaBackfillProfile?.({ business_name: form.business, services: form.offer, target_audience: form.audience, service_area: form.area });
    } catch (error) {
      if(!stillCurrent())return;state.error = t('לא הצלחנו לבנות קמפיינים כרגע: ', 'Could not build campaigns right now: ') + (error.message || '');
    }
    if(!stillCurrent())return;state.busy = false; render();
    root.querySelector('.pr-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function makeImage(cp, btn) {
    if (!auth()?.imageViaWorker) return;
    btn.disabled = true; btn.textContent = t('יוצר תמונה…', 'Creating image…');
    try {
      const r = await auth().imageViaWorker('Premium social media advertising photograph, no text in the image. ' + cp.imagePrompt);
      state.images[cp.network] = 'data:' + (r.mimeType || 'image/jpeg') + ';base64,' + r.imageBase64;
      render();
    } catch (error) { btn.disabled = false; btn.textContent = t('נסה שוב ליצור תמונה', 'Try the image again'); }
  }

  /* ---------- render ---------- */
  function donut(campaigns) {
    const NS = 'http://www.w3.org/2000/svg';
    const total = campaigns.reduce((a, c) => a + (c.budgetMonthly || 0), 0) || 1;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'pr-donut');
    let acc = 0; const R = 46, C = 2 * Math.PI * R;
    campaigns.forEach(cp => {
      const part = (cp.budgetMonthly || 0) / total; if (!part) return;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 60); c.setAttribute('cy', 60); c.setAttribute('r', R); c.setAttribute('fill', 'none');
      c.setAttribute('stroke', (NET[cp.network] || {}).color || '#d4af6a'); c.setAttribute('stroke-width', 16);
      c.setAttribute('stroke-dasharray', (part * C) + ' ' + C); c.setAttribute('stroke-dashoffset', -acc * C); c.setAttribute('transform', 'rotate(-90 60 60)');
      svg.append(c); acc += part;
    });
    return svg;
  }

  function campaignCard(cp) {
    const n = NET[cp.network] || { icon: '•', color: '#d4af6a', url: '#', he: cp.network };
    const saved = state.saved.find(s => s.id === cp.id);
    const status = saved?.status || 'draft';
    const copyRow = (label, text) => text ? el('div', { class: 'pr-copy' },
      el('div', {}, el('small', { text: label }), el('p', { text })),
      el('button', { class: 'secondary pr-copy-btn', type: 'button', text: t('העתק', 'Copy'), onclick: e => copy(text, e.currentTarget) })) : null;
    const img = state.images[cp.network];
    return el('article', { class: 'panel pr-card', style: '--net:' + n.color },
      el('header', { class: 'pr-card-head' },
        el('span', { class: 'pr-net-ic', text: n.icon }),
        el('div', {}, el('h3', { text: lang() === 'en' ? cp.network : n.he }), el('small', { text: cp.objective })),
        el('div', { class: 'pr-budget' }, el('strong', { text: money(cp.budgetMonthly) }), el('small', { text: t('לחודש · כ-', 'per month · about ') + money((cp.budgetMonthly || 0) / 30) + t(' ליום', ' a day') }))),
      cp.whyThisNetwork ? el('p', { class: 'pr-why', text: cp.whyThisNetwork }) : null,
      el('div', { class: 'pr-aud' },
        el('span', { text: '👥 ' + (cp.audience || '') }),
        cp.locations ? el('span', { text: '📍 ' + cp.locations }) : null,
        cp.ages ? el('span', { text: '🎂 ' + cp.ages }) : null,
        cp.format ? el('span', { text: '🎬 ' + cp.format }) : null),
      (cp.interests?.length ? el('div', { class: 'pr-tags' }, cp.interests.map(x => el('span', { text: x }))) : null),
      window.NovaBuildCampaignPosts?.mount(cp, lang()==='en'?cp.network:n.he, {lang:lang(),businessName:state.businessName || auth()?.getGenerationProfileCached?.()?.business_name || '',logoUrl:state.logoUrl}),
      el('details', { class: 'pr-steps' }, el('summary', { text: t('טקסט ותמונה מקוריים (אפשרויות נוספות)', 'Original copy and image (more options)') }),
      copyRow(t('כותרת', 'Headline'), cp.headline),
      copyRow(t('טקסט המודעה', 'Ad text'), cp.primaryText),
      copyRow(t('תיאור', 'Description'), cp.description),
      copyRow(t('כפתור', 'Button'), cp.cta),
      cp.keywords?.length ? copyRow(t('מילות מפתח', 'Keywords'), cp.keywords.join(', ')) : null,
      el('div', { class: 'pr-image' },
        img ? el('img', { src: img, alt: t('תמונה למודעה', 'Ad image') }) : null,
        img ? el('a', { class: 'secondary', href: img, download: 'ad-' + cp.network.replace(/\W+/g, '-').toLowerCase() + '.jpg', text: t('הורדת התמונה', 'Download image') })
            : el('button', { class: 'secondary', type: 'button', text: t('🎨 צור תמונה למודעה', '🎨 Create the ad image'), onclick: e => makeImage(cp, e.currentTarget) }))),
      cp.setupSteps?.length ? el('details', { class: 'pr-steps' }, el('summary', { text: t('איך מקימים את זה ב-', 'How to set it up in ') + cp.network + t(' (צעד אחר צעד)', ' (step by step)') }),
        el('ol', {}, cp.setupSteps.map(s => el('li', { text: s })))) : null,
      cp.kpi ? el('p', { class: 'pr-kpi', text: '🎯 ' + cp.kpi }) : null,
      el('div', { class: 'pr-actions' },
        el('a', { class: 'primary', href: n.url, target: '_blank', rel: 'noopener', text: t('פתח את מנהל המודעות ↗', 'Open the ads manager ↗') }),
        status === 'draft' ? el('button', { class: 'secondary', type: 'button', text: t('✓ אשר קמפיין', '✓ Approve'), onclick: () => setStatus(cp.id, 'approved') }) : null,
        status !== 'launched' ? el('button', { class: 'secondary', type: 'button', text: t('סמן ידנית: פרסמתי מחוץ לנובה', 'Mark manually: published externally'), onclick: () => setStatus(cp.id, 'launched') }) : el('span', { class: 'pr-live', text: t('● דווח ידנית כפעיל', '● Manually reported live') })),
      el('p', { class: 'fine-print', text: t('התשלום מתבצע ישירות לרשת, מכרטיס האשראי שמוגדר בחשבון הפרסום של העסק. NovaBlink לא גובה ולא מוציא כסף בשמך.', 'Payment goes directly to the network from the card in the business\'s own ad account. NovaBlink never charges or spends money for you.') }));
  }

  function savedList() {
    if (!user()) return null;
    if (!state.saved.length) return el('div', { class: 'panel' }, el('h3', { text: t('הקמפיינים שלי', 'My campaigns') }), el('p', { class: 'muted', text: t('עוד אין קמפיינים. בנה את הראשון למעלה.', 'No campaigns yet. Build your first one above.') }));
    const byNet = {};
    state.metrics.forEach(m => { const k = m.channel; byNet[k] = byNet[k] || { spend: 0, clicks: 0, leads: 0, impressions: 0 }; ['spend', 'clicks', 'leads', 'impressions'].forEach(x => { byNet[k][x] += Number(m[x]) || 0; }); });
    const live = state.saved.filter(s => s.status === 'launched');
    const monthly = live.reduce((a, s) => a + (Number(s.budget_monthly) || 0), 0);
    return el('div', { class: 'panel pr-saved' },
      el('div', { class: 'pr-saved-head' }, el('h3', { text: t('הקמפיינים שלי', 'My campaigns') }),
        el('span', { class: 'muted', text: t('באוויר: ', 'Live: ') + live.length + ' · ' + t('תקציב חודשי: ', 'Monthly budget: ') + money(monthly) })),
      el('ul', { class: 'pr-saved-list' }, state.saved.slice(0, 20).map(s => {
        const r = byNet[s.network];
        const st = STATUS[s.status] || STATUS.draft;
        const open = state.openResults === s.id;
        return el('li', {},
          el('div', { class: 'pr-saved-row' },
            el('span', { class: 'pr-net-ic small', style: '--net:' + ((NET[s.network] || {}).color || '#d4af6a'), text: (NET[s.network] || {}).icon || '•' }),
            el('div', { class: 'pr-saved-info' }, el('strong', { text: s.name || s.network }),
              el('small', { text: t(st[0], st[1]) + ' · ' + money(s.budget_monthly) + t(' לחודש', '/month') + (r ? ' · ' + t('הוצאה ', 'spent ') + money(r.spend) + ' · ' + r.clicks + t(' קליקים · ', ' clicks · ') + r.leads + t(' לידים', ' leads') + (r.leads ? ' · ' + t('עלות לליד ', 'cost per lead ') + money(r.spend / r.leads) : '') : '') })),
            el('button', { class: 'secondary', type: 'button', text: open ? t('סגור', 'Close') : t('עדכן תוצאות', 'Add results'), onclick: () => { state.openResults = open ? null : s.id; render(); } })),
          open ? el('form', { class: 'pr-results-form', onsubmit: e => { e.preventDefault(); addResults(s, e.currentTarget); } },
            field(t('תאריך', 'Date'), el('input', { name: 'date', type: 'date', value: new Date().toISOString().slice(0, 10) })),
            field(t('הוצאה (₪)', 'Spend (₪)'), el('input', { name: 'spend', inputmode: 'decimal', placeholder: '0' })),
            field(t('חשיפות', 'Impressions'), el('input', { name: 'impressions', inputmode: 'numeric', placeholder: '0' })),
            field(t('קליקים', 'Clicks'), el('input', { name: 'clicks', inputmode: 'numeric', placeholder: '0' })),
            field(t('לידים', 'Leads'), el('input', { name: 'leads', inputmode: 'numeric', placeholder: '0' })),
            el('button', { class: 'primary', type: 'submit', text: t('שמור תוצאות', 'Save results') }),
            el('p', { class: 'fine-print', text: t('את המספרים מעתיקים ממנהל המודעות של הרשת. כשנקבל אישור רשמי מהרשתות, זה יתעדכן לבד.', 'Copy the numbers from the network\'s ads manager. Once the networks approve our official connection, this will update by itself.') })) : null);
      })));
  }

  let lastProfileDefaults={};
  document.getElementById('quickNoBusiness')?.addEventListener('change',()=>{
    if(auth()?.isIndependentBuild?.()){
      state.logoUrl='';state.result=null;state.images={};buildEpoch++;state.busy=false;
      for(const field of root.querySelectorAll('form.pr-form [name]'))if(lastProfileDefaults[field.name]===field.value)field.value='';
    }
    render();
  });
  // Quick posts: generate 3 editable social posts straight away, without the funded-campaign flow
  // (no budget, no ad-manager, no network picking). Reuses the AI copy engine with a single network,
  // then renders only the editable/downloadable post drafts. Nothing is published and no money is spent.
  async function buildPosts(event) {
    event.preventDefault();
    if (!user()) { state.postsError = t('צריך להתחבר לחשבון כדי ליצור פוסטים.', 'Sign in to create posts.'); render(); return; }
    const topic = (event.target.elements.postsTopic?.value || '').trim();
    const profile0 = auth()?.getGenerationProfileCached?.() || null;
    const offer = topic || profile0?.services || profile0?.description || '';
    if (!offer) { state.postsError = t('כתוב על מה לפרסם (שירות, מוצר או מבצע).', 'Write what to post about (service, product or offer).'); render(); return; }
    const owner = user()?.id, run = ++buildEpoch; const stillCurrent = () => owner === user()?.id && run === buildEpoch;
    state.postsBusy = true; state.postsError = ''; state.posts = null; render();
    try {
      let profile = null; try { profile = await auth()?.getGenerationProfile?.(); } catch (_) {}
      if (!stillCurrent()) return;
      const body = { mode: 'campaign', networks: ['Instagram'], business: profile?.business_name || '', offer, audience: profile?.target_audience || '', area: profile?.service_area || '', goal: 'awareness', budget: 0, businessProfile: profile ? JSON.stringify(profile) : '' };
      const { data, error } = await client().functions.invoke('business-agent', { body });
      if (!stillCurrent()) return;
      if (error) { let msg = error.message; try { const b = await error.context.json(); msg = b.error || msg; } catch (_) {} throw new Error(msg); }
      const cp = data?.campaigns?.[0];
      if (!cp || (!cp.headline && !cp.variants?.length)) throw new Error(data?.error || t('לא התקבלו פוסטים. נסה שוב.', 'No posts came back. Try again.'));
      state.posts = cp;
      state.businessName = profile?.business_name || state.businessName;
      state.logoUrl = profile?.business_name ? profile.logo_url || '' : '';
      // Give-once: capture what was typed into the profile if it is still empty there.
      if (topic) window.NovaBackfillProfile?.({ services: topic });
    } catch (error) {
      if (!stillCurrent()) return; state.postsError = t('לא הצלחנו ליצור פוסטים כרגע: ', 'Could not create posts right now: ') + (error.message || '');
    }
    state.postsBusy = false; if (stillCurrent()) render();
  }

  function postsPanel() {
    const profile = auth()?.getGenerationProfileCached?.() || null;
    const panel = el('form', { class: 'panel pr-posts', onsubmit: buildPosts },
      el('h3', { text: t('✍️ פוסטים מהירים לרשתות', '✍️ Quick social posts') }),
      el('p', { class: 'muted', text: t('רק רוצה פוסט לפרסם? קבל 3 גרסאות מוכנות לעריכה, הורדה ושיתוף — בלי לבנות קמפיין ממומן ובלי תקציב.', 'Just want a post to share? Get 3 ready drafts to edit, download and share — no funded campaign, no budget.') }),
      field(t('על מה לפרסם?', 'What should the post be about?'), el('textarea', { name: 'postsTopic', rows: '2', maxlength: '600', oninput: e => { state.postsTopic = e.target.value; }, placeholder: t('למשל: מבצע לחג, מוצר חדש, או תוכן על העסק', 'e.g. a holiday offer, a new product, or content about the business') }, state.postsTopic != null ? state.postsTopic : (profile?.services || profile?.description || ''))),
      el('button', { class: 'primary', type: 'submit', disabled: state.postsBusy, text: state.postsBusy ? t('ה-AI כותב פוסטים…', 'The AI is writing posts…') : t('צור 3 פוסטים ✦', 'Create 3 posts ✦') }),
      state.postsError ? el('p', { class: 'pr-msg', 'data-kind': 'error', text: state.postsError }) : null);
    if (state.posts) {
      const host = el('div', { class: 'pr-posts-out' });
      const mounted = window.NovaBuildCampaignPosts?.mount(state.posts, 'Instagram', { lang: lang(), businessName: state.businessName || profile?.business_name || '', logoUrl: state.logoUrl });
      if (mounted) host.append(mounted);
      panel.append(host);
    }
    return panel;
  }

  function render() {
    const keep = {};
    root.querySelectorAll('form.pr-form [name]').forEach(i => { keep[i.name] = i.value; });
    const profile = auth()?.getGenerationProfileCached?.() || null;
    lastProfileDefaults={business:profile?.business_name,offer:profile?.services||profile?.description,audience:profile?.target_audience,area:profile?.service_area};
    const v = (name, fallback) => keep[name] ?? fallback ?? '';
    const form = el('form', { class: 'panel pr-form', onsubmit: build },
      el('h3', { text: t('1. מה מקדמים, ובכמה?', '1. What are we promoting, and with what budget?') }),
      field(t('שם העסק', 'Business name'), el('input', { name: 'business', maxlength: '160', value: v('business', profile?.business_name), placeholder: t('למשל: מספרת אורי', 'e.g. Ori Barbershop') })),
      field(t('מה מקדמים? (שירות, מוצר, מבצע אמיתי)', 'What are we promoting? (service, product, real offer)'), el('textarea', { name: 'offer', rows: '3', maxlength: '1500', placeholder: t('למשל: תספורת + עיצוב זקן, תור תוך 24 שעות', 'e.g. haircut + beard styling, appointment within 24h') }, v('offer', profile?.services || profile?.description))),
      el('div', { class: 'pr-grid' },
        field(t('למי? (קהל יעד)', 'Who for? (audience)'), el('input', { name: 'audience', maxlength: '300', value: v('audience', profile?.target_audience), placeholder: t('גברים 20–45', 'men 20–45') })),
        field(t('איפה? (אזור)', 'Where? (area)'), el('input', { name: 'area', maxlength: '160', value: v('area', profile?.service_area), placeholder: t('תל אביב והמרכז', 'Tel Aviv and centre') }))),
      el('div', { class: 'pr-grid' },
        field(t('מטרה', 'Goal'), el('select', { name: 'goal' }, GOALS.map(g => el('option', { value: g[0], selected: v('goal', 'leads') === g[0], text: t(g[1], g[2]) })))),
        field(t('תקציב חודשי לכל הרשתות (₪)', 'Monthly budget for all networks (₪)'), el('input', { name: 'budget', inputmode: 'numeric', value: v('budget', '2000') }))),
      el('h3', { text: t('2. באילו רשתות?', '2. Which networks?') }),
      el('div', { class: 'pr-nets' }, NETWORKS.map(n => el('button', {
        type: 'button', class: 'pr-net' + (state.picked.has(n.key) ? ' on' : ''), style: '--net:' + n.color, 'aria-pressed': String(state.picked.has(n.key)),
        onclick: () => { state.picked.has(n.key) ? state.picked.delete(n.key) : state.picked.add(n.key); render(); }
      }, el('span', { class: 'pr-net-ic small', text: n.icon }), lang() === 'en' ? n.key : n.he))),
      el('button', { class: 'primary pr-go', type: 'submit', disabled: state.busy, text: state.busy ? t('ה-AI בונה קמפיין לכל רשת… (עד דקה)', 'The AI is building a campaign per network… (up to a minute)') : t('בנה לי קמפיינים ✦', 'Build my campaigns ✦') }),
      state.error ? el('p', { class: 'pr-msg', 'data-kind': 'error', text: state.error }) : null);

    const r = state.result;
    const results = r ? el('section', { class: 'pr-results' },
      el('div', { class: 'panel pr-summary' },
        el('div', {}, el('h3', { text: t('3. התוכנית שלך', '3. Your plan') }), el('p', { text: r.summary || '' }),
          r.tips?.length ? el('ul', { class: 'pr-tips' }, r.tips.map(x => el('li', { text: x }))) : null),
        el('div', { class: 'pr-split' }, donut(r.campaigns),
          el('ul', {}, r.campaigns.map(cp => el('li', {}, el('i', { style: 'background:' + ((NET[cp.network] || {}).color || '#d4af6a') }), (lang() === 'en' ? cp.network : (NET[cp.network] || {}).he || cp.network) + ' · ' + money(cp.budgetMonthly)))))),
      el('h3', { class: 'pr-sub', text: t('4. פוסטים לעריכה, להורדה ולשיתוף', '4. Posts to edit, download and share') }),
      r.campaigns.map(campaignCard)) : null;

    const conn = document.getElementById('promoteConnectionsBody'); // grab it before the old content is replaced
    root.replaceChildren(
      el('div', { class: 'page-heading' }, el('div', { class: 'eyebrow', text: t('קידום ומימון', 'PROMOTION & AD FUNDING') }),
        el('h1', { text: t('קידום ממומן בכל הרשתות', 'Paid promotion on every network') }),
        el('p', { class: 'muted', text: t('בוחרים מטרה ותקציב, וה-AI בונה קמפיין מלא לכל רשת: קהל, חלוקת תקציב, מודעה, תמונה והוראות הקמה. אתה מאשר, ומפעילים במנהל המודעות של כל רשת.', 'Pick a goal and budget, and the AI builds a full campaign for each network: audience, budget split, ad, image and setup steps. You approve, then launch it in each network\'s ads manager.') })),
      postsPanel(), form, results, savedList(),
      el('div', { class: 'panel pr-how' },
        el('h3', { text: t('איך המימון עובד?', 'How does funding work?') }),
        el('p', { text: t('כל רשת גובה את התשלום ישירות מחשבון הפרסום של העסק (כרטיס אשראי שמגדירים פעם אחת במנהל המודעות). NovaBlink מכין, מתכנן ומודד — אבל לא מחזיק ולא מוציא כסף בשמך. הפעלה אוטומטית מתוך האפליקציה תיפתח אחרי אישור רשמי מכל רשת.', 'Each network charges the business\'s own ad account directly (a card you add once in the ads manager). NovaBlink prepares, plans and measures — but never holds or spends money for you. Launching automatically from the app opens after each network gives its official approval.') })),
      el('div', { id: 'promoteConnections' }));
    // keep the connections section (moved in by layout.js) at the bottom
    if (conn) { conn.hidden = false; root.querySelector('#promoteConnections').append(conn); }
  }

  window.addEventListener('novabuild:auth-state',event=>{
    const owner=user()?.id||null;if(owner===activeOwner&&event.detail?.signedIn!==false)return;activeOwner=owner;buildEpoch++;state.busy=false;state.result=null;state.logoUrl='';state.businessName='';state.images={};state.saved=[];state.metrics=[];state.error='';state.openResults=null;
    root.querySelectorAll('form.pr-form [name]').forEach(field=>{if(['business','offer','audience','area'].includes(field.name))field.value='';});render();
  });
  window.addEventListener('novabuild:language', render);
  window.addEventListener('novabuild:subscription', async () => { await loadSaved().catch(() => {}); render(); });
  document.querySelectorAll('.nav-item[data-view="promote"]').forEach(b => b.addEventListener('click', async () => { await loadSaved().catch(() => {}); render(); }));
  render();
  window.NovaBuildPromote = { render };
})();
