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
    Shopify: ['ב-Shopify: Online Store ← Themes ← שלוש הנקודות ← Edit code.', 'לפתוח את הקובץ theme.liquid ולגלול לסוף.', 'להדביק את השורה ממש לפני ‎</body>‎ וללחוץ Save.'],
    WordPress: ['ב-WordPress: להתקין תוסף חינמי להוספת קוד, למשל WPCode.', 'לפתוח בתוסף את Header & Footer.', 'להדביק את השורה באזור Footer ולשמור. אם יש תוסף מטמון, לנקות אותו.'],
    Wix: ['ב-Wix: Settings ← Custom Code (דורש חבילה בתשלום ודומיין).', 'Add Custom Code, להדביק את השורה, All pages ו-Body - end.', 'לשמור ולפרסם את האתר.'],
    Other: ['לפתוח בחנות את האזור להוספת קוד לכל העמודים (Footer / Custom Code).', 'להדביק את השורה לפני ‎</body>‎.', 'לשמור ולפרסם. אם אין אזור כזה, אפשר לשלוח את השורה לתמיכה של החנות.'],
  };
  const autoCart = s => ['Shopify', 'WordPress'].includes(s.platform);

  async function refresh(openId) {
    const { sites } = await call({ action: 'list' });
    listBox.replaceChildren();
    if (sites.length > 1 || (sites.length && !openId)) for (const s of sites) action(host(s) + (measuring(s) ? ' · מחוברת' : ' · לא הושלם'), listBox, async () => show(s));
    const chosen = sites.find(s => s.id === openId) || (sites.length === 1 ? sites[0] : null);
    if (chosen) await show(chosen);
  }
  async function show(s) {
    detail.replaceChildren(); say('');
    add('h3', host(s), detail);
    if (measuring(s)) await showStats(s); else if (s.verified_at) showConsent(s); else showInstall(s);
    action('נתק את החנות', detail, async () => {
      if (!confirm('לנתק את ' + host(s) + '? נתוני הכניסות והסלים שלה יימחקו.')) return;
      await call({ action: 'disconnect', id: s.id }); detail.replaceChildren(); await refresh(); say('החנות נותקה. אפשר להסיר גם את שורת הקוד מהחנות.');
    });
  }
  function showInstall(s) {
    add('p', 'שלב 2 מתוך 3: מדביקים שורה אחת בחנות. זה גם מוכיח שהחנות שלך.', detail);
    const field = add('textarea', '<script async src="' + location.origin + '/api/external-widget.js?id=' + s.id + '"></' + 'script>', detail);
    field.readOnly = true; field.rows = 3; field.dir = 'ltr'; field.setAttribute('aria-label', 'שורת הקוד לחנות');
    action('העתק את השורה', detail, async () => { try { await navigator.clipboard.writeText(field.value); say('השורה הועתקה.'); } catch { field.select(); say('סמנו והעתיקו את השורה ידנית.', 'error'); } });
    const steps = add('ol', '', detail); for (const line of GUIDE[s.platform] || GUIDE.Other) add('li', line, steps);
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
  const STATE = { active: 'עדיין בחנות', abandoned: 'ננטש', checkout: 'עבר לתשלום', emptied: 'רוקן את הסל' };
  async function showStats(s) {
    const holder = add('div', '', detail); add('p', 'טוען נתונים…', holder, 'muted');
    const { stats: v } = await call({ action: 'store_stats', id: s.id });
    if (!holder.isConnected) return;
    holder.replaceChildren();
    add('p', '30 הימים האחרונים · רק לקוחות שאישרו מדידה', holder, 'muted');
    const grid = add('div', '', holder, 'metric-grid');
    const metric = (label, value, note) => { const m = add('div', '', grid, 'metric'); add('span', label, m); add('strong', String(value), m); if (note) add('small', note, m); };
    const sec = Number(v.avg_seconds) || 0;
    metric('כניסות', v.entries); metric('יציאות', v.exits, 'זמן ממוצע בחנות ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
    metric('סלים', v.carts); metric('סלים שננטשו', v.abandoned, 'שווי ' + money(v.abandoned_minor, v.currency)); metric('עברו לתשלום', v.checkouts, 'לא מעיד שהתשלום הושלם');
    if (v.top_abandoned.length) { add('h4', 'מוצרים שנשארו בסל', holder); const ul = add('ul', '', holder); for (const x of v.top_abandoned) add('li', x.name + ' × ' + x.qty, ul); }
    add('h4', 'סלים אחרונים', holder);
    if (!v.recent.length) add('p', autoCart(s) ? 'עדיין אין סלים. הם יופיעו כשלקוח שאישר מדידה יוסיף מוצר.' : 'הסל נקרא אוטומטית ב-Shopify וב-WooCommerce. בפלטפורמה הזו מוצגות כניסות ויציאות בלבד.', holder, 'muted');
    const carts = add('ul', '', holder);
    for (const c of v.recent) {
      const li = add('li', '', carts); add('strong', money(c.total_minor, c.currency), li); li.append(' '); add('span', STATE[c.state] || '', li, 'tag');
      li.append(' ' + new Date(c.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
      add('div', c.items.map(i => i.name + (i.variant ? ' (' + i.variant + ')' : '') + ' × ' + i.qty).join(' · '), li);
    }
    action('רענן נתונים', holder, () => show(s));
  }

  by('externalStoreConnect').onclick = e => run(e.currentTarget, async () => {
    if (!address.value.trim()) return say('כתבו את כתובת החנות.', 'error');
    detail.replaceChildren(); say('פותח את החנות ומזהה את הפלטפורמה…');
    const { site } = await call({ action: 'connect_store', url: address.value.trim() });
    await refresh(site.id); say('נמצאה חנות ' + (site.platform === 'Other' ? '' : site.platform + ' ') + 'בכתובת ' + host(site) + '.');
  });
  box.addEventListener('toggle', () => { if (box.open && window.NovaBuildAuth?.getCurrentUser?.()) refresh().catch(e => say(e.message, 'error')); });
  window.NovaExternalStoreOpen = () => { document.querySelector('.nav-item[data-view="store"]')?.click(); box.open = true; window.scrollTo(0, 0); say('כתבו את כתובת החנות שלכם, ונתחיל בחיבור.'); };
  by('homeConnectStore')?.addEventListener('click', () => window.NovaExternalStoreOpen());
  const reset = () => { const u = window.NovaBuildAuth?.getCurrentUser?.()?.id || ''; if (u === account) return; account = u; listBox.replaceChildren(); detail.replaceChildren(); address.value = ''; say(''); };
  window.addEventListener('novabuild:auth-state', reset); window.addEventListener('novabuild:business-profile', reset);
})();
