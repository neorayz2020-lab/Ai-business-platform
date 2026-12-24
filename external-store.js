/* "I already have a store": connect it in three steps, then see visits and what shoppers leave in the cart. */
(() => {
  'use strict';
  const by = id => document.getElementById(id), box = by('externalStorePanel');
  if (!box) return;
  const status = by('externalStoreStatus'), listBox = by('externalStoreList'), detail = by('externalStoreDetail'), address = by('externalStoreURL');
  let account = '';
  const say = (text, kind = '') => { status.textContent = text; status.dataset.kind = kind; };
  const call = payload => { if (!window.NovaExternalCall) throw Error('המסך עוד נטען. נסו שוב.'); return window.NovaExternalCall(payload); };
  const add = (tag, text, parent, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; parent.append(e); return e; };
  const run = async (button, work) => { button.disabled = true; try { await work(); } catch (e) { say(e.message || 'הפעולה נכשלה', 'error'); } finally { button.disabled = false; } };
  const action = (label, parent, work, cls = 'secondary') => { const b = add('button', label, parent, cls); b.type = 'button'; b.onclick = () => run(b, work); return b; };
  const host = s => new URL(s.origin).host;
  const measuring = s => Boolean(s.verified_at && s.settings?.analytics && s.settings?.commerce);
  const GUIDE = {
    Shopify: ['נכנסים לניהול החנות ב-Shopify. מהטלפון עדיף דרך הדפדפן ולא דרך האפליקציה.', 'לוחצים Online Store (חנות אונליין) ואז Themes (עיצובים).', 'ליד העיצוב הפעיל לוחצים על שלוש הנקודות ובוחרים Edit code.', 'פותחים את הקובץ theme.liquid וגוללים עד הסוף.', 'מדביקים את השורה בשורה חדשה, ממש לפני ‎</body>‎.', 'לוחצים Save.'],
    WordPress: ['נכנסים לניהול האתר ב-WordPress.', 'לוחצים Plugins ואז Add New, מחפשים WPCode (חינמי), מתקינים ומפעילים.', 'בתפריט לוחצים Code Snippets ואז Header & Footer.', 'מדביקים את השורה בתיבת Footer.', 'לוחצים Save Changes. אם יש תוסף מטמון, מנקים אותו.'],
    Wix: ['ב-Wix צריך חבילה בתשלום ודומיין מחובר.', 'בניהול האתר לוחצים Settings ואז Custom Code.', 'לוחצים Add Custom Code ומדביקים את השורה.', 'בוחרים All pages ואת המיקום Body - end.', 'שומרים ומפרסמים את האתר.'],
    Other: ['מחפשים בהגדרות האתר אזור בשם Footer, קוד מותאם או Custom Code.', 'מדביקים את השורה כך שתופיע בכל העמודים, לפני ‎</body>‎.', 'שומרים ומפרסמים.', 'אין אזור כזה? שולחים את השורה לתמיכה של המערכת ומבקשים להוסיף אותה לכל העמודים.'],
  };
  const PLATFORMS = [['Shopify', 'Shopify'], ['WordPress', 'WordPress / WooCommerce'], ['Wix', 'Wix'], ['Other', 'מערכת אחרת / לא יודעים']];
  // Step-by-step instructions, with a choice of platform in case it was not recognised correctly.
  function guide(parent, platform) {
    const id = 'externalStorePlatform' + (parent === detail ? 'Install' : 'Help');
    add('label', 'באיזו מערכת החנות שלך?', parent).htmlFor = id;
    const pick = add('select', '', parent); pick.id = id;
    for (const [value, label] of PLATFORMS) add('option', label, pick).value = value;
    pick.value = GUIDE[platform] ? platform : 'Other';
    const steps = add('ol', '', parent);
    const fill = () => { steps.replaceChildren(); for (const line of GUIDE[pick.value]) { const en = window.NovaBuildI18n?.getLanguage?.() === 'en' && window.NOVABUILD_HE_EN?.[line]; add('li', en || line, steps).translate = false; } };
    pick.onchange = fill; fill(); window.addEventListener('novabuild:language', () => { if (steps.isConnected) fill(); });
  }
  const autoCart = s => ['Shopify', 'WordPress'].includes(s.platform) || /^(www\.)?liamavera\.com$/.test(host(s));

  // Once a store is connected the connect form gives way to its data; it returns only after disconnecting.
  let connected = false;
  const HOME = [['יש לי כבר חנות – לחבר אותה', 'רואים כניסות, יציאות ומה הלקוחות השאירו בסל'], ['החנות המחוברת שלי – נתונים', 'כניסות, ביקורים וסלים בחנות שלך']];
  function setConnected(on) {
    connected = on;
    by('externalStoreForm').hidden = on; box.querySelector('.external-store-help').hidden = on;
    const put = (e, text) => { if (e && e.dataset.text !== text) { e.dataset.text = text; e.textContent = text; } };
    put(box.querySelector('summary strong'), on ? HOME[1][0] : 'כבר יש לי חנות – חיבור ומעקב');
    const home = by('homeConnectStore'); put(home?.querySelector('strong'), HOME[+on][0]); put(home?.querySelector('small'), HOME[+on][1]);
  }
  async function refresh(openId) {
    const { sites } = await call({ action: 'list' });
    listBox.replaceChildren(); setConnected(sites.some(s => s.verified_at));
    if (sites.length > 1) for (const s of sites) action(host(s) + (measuring(s) ? ' · מחוברת' : ' · לא הושלם'), listBox, async () => show(s));
    const chosen = sites.find(s => s.id === openId) || (sites.length === 1 ? sites[0] : null);
    if (chosen) await show(chosen);
  }
  async function show(s) {
    detail.replaceChildren(); say('');
    add('h3', host(s), detail);
    if (measuring(s)) await showStats(s); else if (s.verified_at) showConsent(s); else showInstall(s);
    action('נתק את החנות', detail, async () => {
      if (!confirm('לנתק את ' + host(s) + '? נתוני הכניסות והסלים שלה יימחקו.')) return;
      await call({ action: 'disconnect', id: s.id }); detail.replaceChildren(); address.value = ''; await refresh(); say('החנות נותקה. אפשר להסיר גם את שורת הקוד מהחנות.');
    });
  }
  function showInstall(s) {
    add('p', 'שלב 2 מתוך 3: מדביקים שורה אחת בחנות. זה גם מוכיח שהחנות שלך.', detail);
    const field = add('textarea', '<script async src="' + location.origin + '/api/external-widget.js?id=' + s.id + '"></' + 'script>', detail);
    field.readOnly = true; field.rows = 3; field.dir = 'ltr'; field.setAttribute('aria-label', 'שורת הקוד לחנות');
    action('העתק את השורה', detail, async () => { try { await navigator.clipboard.writeText(field.value); say('השורה הועתקה.'); } catch { field.select(); say('סמנו והעתיקו את השורה ידנית.', 'error'); } });
    add('h4', 'איפה מדביקים את השורה?', detail); guide(detail, s.platform);
    action('הדבקתי – בדוק חיבור', detail, async () => {
      say('פותח את החנות ומחפש את השורה…');
      const r = await call({ action: 'verify', id: s.id });
      if (!r.verified) return say('השורה עדיין לא נמצאה בעמוד הבית של ' + host(s) + '. ודאו ששמרתם ופרסמתם, חכו דקה ונסו שוב.', 'error');
      await show(r.site); say('החנות אומתה.');
    }, 'primary');
  }
  function showConsent(s) {
    add('p', 'שלב 3 מתוך 3: מפעילים את המעקב. כל לקוח נשאל אם הוא מסכים, ורק מי שהסכים נמדד.', detail);
    add('label', 'קישור למדיניות הפרטיות של החנות (חובה)', detail).htmlFor = 'externalStorePrivacy';
    const link = add('input', '', detail); link.id = 'externalStorePrivacy'; link.type = 'url'; link.dir = 'ltr'; link.maxLength = 500;
    link.value = s.settings?.privacyURL || (s.platform === 'Shopify' ? s.origin + '/policies/privacy-policy' : ''); link.placeholder = s.origin + '/privacy';
    add('p', 'כדאי לציין במדיניות שהחנות משתמשת ב-NovaBlink למדידת ביקורים ותוכן הסל, בלי שם ובלי פרטי קשר.', detail, 'muted');
    action('הפעל מעקב', detail, async () => {
      if (!/^https:\/\/\S+\.\S+/.test(link.value.trim())) return say('צריך קישור מלא שמתחיל ב-https://', 'error');
      const r = await call({ action: 'settings', id: s.id, confirmed: true, settings: { ...s.settings, privacyURL: link.value.trim(), analytics: true, commerce: true } });
      await show(r.site); say('המעקב הופעל. פתחו את החנות, אשרו מדידה והוסיפו מוצר לסל כדי לבדוק.');
    }, 'primary');
  }
  const money = (minor, currency) => { try { return new Intl.NumberFormat('he-IL', { style: 'currency', currency }).format((Number(minor) || 0) / 100); } catch { return ((Number(minor) || 0) / 100).toFixed(2) + ' ' + currency; } };
  const STATE = { active: 'עדיין בחנות', abandoned: 'ננטש', checkout: 'עבר לסיכום הזמנה', ordered: 'לחץ לשליחה בוואטסאפ', emptied: 'רוקן את הסל' };
  async function showStats(s) {
    const holder = add('div', '', detail); add('p', 'טוען נתונים…', holder, 'muted');
    const { stats: v } = await call({ action: 'store_stats', id: s.id });
    if (!holder.isConnected) return;
    holder.replaceChildren();
    add('p', '30 הימים האחרונים · רק לקוחות שאישרו מדידה', holder, 'muted');
    const grid = add('div', '', holder, 'metric-grid');
    const metric = (label, value, note) => { const m = add('div', '', grid, 'metric'); add('span', label, m); add('strong', String(value), m); if (note) add('small', note, m); };
    const sec = Number(v.avg_seconds) || 0;
    const clock = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
    const when = at => new Date(at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    metric('בחנות עכשיו', v.now ?? 0); metric('כניסות היום', v.today ?? 0);
    metric('כניסות השבוע', v.week ?? 0); metric('כניסות ב-30 יום', v.entries);
    metric('יציאות', v.exits, 'זמן ממוצע בחנות ' + clock(sec)); metric('סלים', v.carts);
    metric('סלים שננטשו', v.abandoned, 'שווי ' + money(v.abandoned_minor, v.currency)); metric('עברו לסיכום הזמנה', v.checkouts, 'לא מעיד שהתשלום הושלם');
    if (v.orders) metric('לחצו לשליחה בוואטסאפ', v.orders, 'לא מעיד שההודעה נשלחה');
    add('h4', 'ביקורים אחרונים', holder);
    if (!v.visits?.length) add('p', 'עדיין אין ביקורים. נספרים רק לקוחות שאישרו מדידה, מרגע הפעלת המעקב.', holder, 'muted');
    else { const list = add('ul', '', holder); for (const x of v.visits) add('li', [when(x.at), x.here ? 'בחנות עכשיו' : 'שהות ' + clock(x.seconds), x.cart_minor ? 'סל ' + money(x.cart_minor, x.currency) : '', x.ordered ? STATE.ordered : x.checkout ? STATE.checkout : ''].filter(Boolean).join(' · '), list); }
    if (v.top_abandoned.length) { add('h4', 'מוצרים שנשארו בסל', holder); const ul = add('ul', '', holder); for (const x of v.top_abandoned) add('li', x.name + ' × ' + x.qty, ul); }
    add('h4', 'סלים אחרונים', holder);
    if (!v.recent.length) add('p', autoCart(s) ? 'עדיין אין סלים. הם יופיעו כשלקוח שאישר מדידה יוסיף מוצר.' : 'הסל נקרא אוטומטית ב-Shopify וב-WooCommerce. בפלטפורמה הזו מוצגות כניסות ויציאות בלבד.', holder, 'muted');
    const carts = add('ul', '', holder);
    for (const c of v.recent) {
      const li = add('li', '', carts); add('strong', money(c.total_minor, c.currency), li); li.append(' '); add('span', STATE[c.state] || '', li, 'tag');
      li.append(' ' + when(c.at));
      add('div', c.items.map(i => i.name + (i.variant ? ' (' + i.variant + ')' : '') + ' × ' + i.qty).join(' · '), li);
    }
    action('רענן נתונים', holder, () => show(s));
  }

  if (by('externalStoreGuide')) guide(by('externalStoreGuide'), 'Shopify');
  by('externalStoreConnect').onclick = e => run(e.currentTarget, async () => {
    if (!address.value.trim()) return say('כתבו את כתובת החנות.', 'error');
    detail.replaceChildren(); say('פותח את החנות ומזהה את הפלטפורמה…');
    const { site } = await call({ action: 'connect_store', url: address.value.trim() });
    await refresh(site.id); say('נמצאה חנות ' + (site.platform === 'Other' ? '' : site.platform + ' ') + 'בכתובת ' + host(site) + '.');
  });
  box.addEventListener('toggle', () => { if (box.open && window.NovaBuildAuth?.getCurrentUser?.()) refresh().catch(e => say(e.message, 'error')); });
  window.NovaExternalStoreSummary = async () => { const { sites } = await call({ action: 'list' }), s = sites.find(measuring) || sites.find(x => x.verified_at); return s ? { host: host(s), measuring: measuring(s), stats: measuring(s) ? (await call({ action: 'store_stats', id: s.id })).stats : null } : null; };
  window.NovaExternalStoreOpen = () => { document.querySelector('.nav-item[data-view="store"]')?.click(); box.open = true; setTimeout(() => box.scrollIntoView({ block: 'start' }), 60); if (!connected) say('כתבו את כתובת החנות שלכם, ונתחיל בחיבור.'); };
  by('homeConnectStore')?.addEventListener('click', () => window.NovaExternalStoreOpen());
  const reset = () => { const u = window.NovaBuildAuth?.getCurrentUser?.()?.id || ''; if (u === account) return; account = u; listBox.replaceChildren(); detail.replaceChildren(); address.value = ''; say(''); setConnected(false);
    if (u) call({ action: 'list' }).then(({ sites }) => { if (account === u) setConnected(sites.some(s => s.verified_at)); }).catch(() => {}); };
  window.addEventListener('novabuild:auth-state', reset); window.addEventListener('novabuild:business-profile', reset);
  reset();
})();
