/* NovaBuild AI: visits to the owner's online store, shown in "בניית חנות אונליין".
   Numbers come only from public.get_my_store_stats() (owner's own store, aggregated). Visits are recorded by storefront.js;
   bots and the owner's own visits (signed in to NovaBuild on that browser) are not counted. No demo or estimated data. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeStatsPanel')) return;
  const auth = () => window.NovaBuildAuth;
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
  const t = (h, e) => (he() ? h : e);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n || 0).toLocaleString(he() ? 'he-IL' : 'en-US');
  let days = 30, loading = false, lastLoad = 0;

  const panel = document.createElement('div');
  panel.className = 'panel store-stats-panel';
  panel.id = 'storeStatsPanel';
  view.append(panel); // at the bottom of the store screen

  function shell(body) {
    panel.innerHTML =
      '<div class="section-heading"><div><h3>📈 ' + t('כניסות לחנות', 'Store visits') + '</h3>' +
      '<p class="muted">' + t('נתונים אמיתיים מהחנות המפורסמת. בוטים והכניסות שלך לא נספרים.', 'Real data from your published store. Bots and your own visits are not counted.') + '</p></div>' +
      '<div class="ss-actions"><select id="stDays" aria-label="' + t('טווח ימים', 'Date range') + '">' +
      [7, 30, 90].map(d => '<option value="' + d + '"' + (d === days ? ' selected' : '') + '>' + d + ' ' + t('ימים', 'days') + '</option>').join('') +
      '</select><button type="button" class="secondary" id="stRefresh">' + t('רענן', 'Refresh') + '</button></div></div>' + body;
    panel.querySelector('#stDays').onchange = e => { days = Number(e.target.value) || 30; load(true); };
    panel.querySelector('#stRefresh').onclick = () => load(true);
  }

  const refName = h => h === 'direct' ? t('כניסה ישירה / וואטסאפ', 'Direct / WhatsApp')
    : /(^|\.)google\./.test(h) || h === 'google' ? 'Google' : /(facebook|fb)\.|^facebook$|^fb$/.test(h) ? 'Facebook'
    : /instagram/.test(h) ? 'Instagram' : /tiktok/.test(h) ? 'TikTok' : h;

  function card(s) {
    const daily = Array.isArray(s.daily) ? s.daily : [];
    const max = Math.max(1, ...daily.map(d => Number(d.views) || 0));
    const bars = daily.map(d => '<span class="ss-bar" style="height:' + Math.max(3, Math.round((Number(d.views) || 0) / max * 100)) + '%" title="' + esc(d.day) + ': ' + num(d.views) + '"></span>').join('');
    const dev = s.devices || {}, devTotal = Object.values(dev).reduce((a, b) => a + Number(b || 0), 0);
    const pct = k => devTotal ? Math.round(Number(dev[k] || 0) / devTotal * 100) + '%' : '—';
    const refs = (s.referrers || []).map(r => '<li><span>' + esc(refName(r.host)) + '</span><strong>' + num(r.views) + '</strong></li>').join('');
    // Both numbers come from measured visits only. Customers who declined measurement still order, so all orders / visits could pass 100%.
    const conv = Number(s.views) > 0 ? (Math.round(Number(s.ordered_visits || 0) / Number(s.views) * 1000) / 10) + '%' : '—';
    const draft = s.status !== 'published' ? '<p class="auth-message" data-kind="error">' + t('החנות בטיוטה, ולכן לקוחות לא יכולים להיכנס אליה ושום כניסה לא נספרת. לחץ "סמן כמפורסמת" למעלה.', 'The store is a draft, so customers cannot open it and no visits are counted. Publish it above.') + '</p>' : '';
    return '<article class="ss-site">' + draft +
      '<div class="ss-kpis">' +
      '<div><span>' + t('היום', 'Today') + '</span><strong>' + num(s.views_today) + '</strong><small>' + num(s.visitors_today) + ' ' + t('מבקרים', 'visitors') + '</small></div>' +
      '<div><span>' + days + ' ' + t('ימים', 'days') + '</span><strong>' + num(s.views) + '</strong><small>' + num(s.visitors) + ' ' + t('מבקרים*', 'visitors*') + '</small></div>' +
      '<div><span>' + t('הזמנות', 'Orders') + '</span><strong>' + num(s.orders) + '</strong><small>' + t('המרה בביקורים שנמדדו', 'Conversion in measured visits') + ' ' + conv + '</small></div>' +
      '</div>' +
      '<div class="ss-kpis ss-kpis-2">' +
      '<div><span>' + t('בחנות עכשיו', 'In store now') + '</span><strong>' + (Number(s.live_now) > 0 ? '<i class="ss-live"></i>' : '') + num(s.live_now) + '</strong><small>' + t('ב-90 השניות האחרונות', 'last 90 seconds') + '</small></div>' +
      '<div><span>' + t('זמן שהייה ממוצע', 'Avg. time in store') + '</span><strong>' + dur(s.avg_seconds) + '</strong><small>' + t('דקות:שניות', 'min:sec') + '</small></div>' +
      '<div><span>' + t('יצאו בלי להזמין', 'Left without ordering') + '</span><strong>' + num(s.exits_no_order) + '</strong><small>' + num(s.ordered_visits) + ' ' + t('ביקורים הסתיימו בהזמנה', 'visits ended in an order') + '</small></div>' +
      '</div>' +
      '<div class="ss-chart" aria-label="' + t('כניסות לפי יום', 'Visits per day') + '">' + bars + '</div>' +
      '<div class="ss-split"><div><h4>' + t('מאיפה הגיעו', 'Where they came from') + '</h4>' + (refs ? '<ul>' + refs + '</ul>' : '<p class="muted">' + t('עדיין אין נתונים', 'No data yet') + '</p>') + '</div>' +
      '<div><h4>' + t('מכשירים', 'Devices') + '</h4><ul><li><span>📱 ' + t('נייד', 'Mobile') + '</span><strong>' + pct('mobile') + '</strong></li><li><span>💻 ' + t('מחשב', 'Desktop') + '</span><strong>' + pct('desktop') + '</strong></li><li><span>📟 ' + t('טאבלט', 'Tablet') + '</span><strong>' + pct('tablet') + '</strong></li></ul></div></div>' +
      cartList(s.cart) + recentList(s.recent) +
      '</article>';
  }
  const dur = sec => { const n = Math.max(0, Number(sec) || 0); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
  const clock = v => { try { return new Date(v).toLocaleString(he() ? 'he-IL' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return '—'; } };
  // Carts come from public.get_my_store_carts(): the latest cart of each shopper who agreed to measurement.
  function cartList(c) {
    const title = '<h4 class="ss-recent-title">' + t('סלים של לקוחות', 'Customer carts') + '</h4>';
    if (!c) return title + '<p class="muted">' + t('נתוני הסלים לא זמינים כרגע.', 'Cart data is not available right now.') + '</p>';
    if (!Number(c.carts)) return title + '<p class="muted">' + t('עדיין לא נמדדו סלים. נספרים רק לקוחות שאישרו מדידה.', 'No carts measured yet. Only customers who agreed to measurement are counted.') + '</p>';
    const cash = v => ({ ILS: '₪', USD: '$', EUR: '€', GBP: '£' }[c.currency] || '') + Number(v || 0).toLocaleString(he() ? 'he-IL' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const label = { ordered: t('הזמין', 'Ordered'), active: t('עדיין פעיל', 'Still active'), abandoned: t('ננטש', 'Abandoned') };
    const top = (c.top_abandoned || []).map(x => '<li><span>' + esc(x.name) + '</span><strong>' + num(x.qty) + '</strong></li>').join('');
    return title + '<div class="ss-kpis ss-kpis-2">' +
      '<div><span>' + t('סלים', 'Carts') + '</span><strong>' + num(c.carts) + '</strong></div>' +
      '<div><span>' + t('ננטשו', 'Abandoned') + '</span><strong>' + num(c.abandoned) + '</strong></div>' +
      '<div><span>' + t('שווי סלים שננטשו', 'Abandoned value') + '</span><strong>' + esc(cash(c.abandoned_value)) + '</strong></div></div>' +
      (top ? '<div class="ss-split"><div><h4>' + t('מוצרים שנשארו בסל', 'Products left in carts') + '</h4><ul>' + top + '</ul></div></div>' : '') +
      '<ul class="ss-carts">' + (c.recent || []).map(r => '<li><div><strong>' + esc(cash(r.total)) + '</strong> <span class="tag' + (r.state === 'ordered' ? ' green-tag' : '') + '">' + esc(label[r.state] || '') + '</span> <small>' + esc(clock(r.at)) + '</small></div>' +
        '<small>' + (r.items || []).map(i => esc(i.name) + (i.variant ? ' (' + esc(i.variant) + ')' : '') + ' × ' + num(i.qty)).join(' · ') + '</small></li>').join('') + '</ul>';
  }
  function recentList(rows) {
    rows = Array.isArray(rows) ? rows : [];
    if (!rows.length) return '<h4 class="ss-recent-title">' + t('ביקורים אחרונים', 'Recent visits') + '</h4><p class="muted">' + t('עדיין לא נכנסו לקוחות לחנות.', 'No customers have visited yet.') + '</p>';
    const icon = d => d === 'mobile' ? '📱' : d === 'tablet' ? '📟' : '💻';
    return '<h4 class="ss-recent-title">' + t('ביקורים אחרונים', 'Recent visits') + '</h4><div class="table-wrap"><table class="ss-recent"><thead><tr><th>' + t('כניסה', 'In') + '</th><th>' + t('יציאה', 'Out') + '</th><th>' + t('זמן', 'Time') + '</th><th>' + t('מקור', 'Source') + '</th><th>' + t('תוצאה', 'Result') + '</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + icon(r.device) + ' ' + esc(clock(r.at)) + '</td><td>' + (r.live ? '<span class="ss-now"><i class="ss-live"></i>' + t('בחנות', 'In store') + '</span>' : r.left_at ? esc(clock(r.left_at)) : t('יצא', 'Left')) + '</td><td>' + (r.seconds ? dur(r.seconds) : '—') + '</td><td>' + esc(refName(r.source)) + '</td><td>' +
        (r.ordered ? '<span class="tag green-tag">' + t('הזמין', 'Ordered') + '</span>' : r.live ? '—' : '<span class="tag">' + t('יצא בלי להזמין', 'No order') + '</span>') + '</td></tr>').join('') +
      '</tbody></table></div>';
  }

  async function load(force) {
    if (loading || (!force && Date.now() - lastLoad < 20000)) return;
    const c = auth()?.getClient?.();
    if (!c || !auth()?.getCurrentUser?.()) { shell('<p class="muted">' + t('התחבר כדי לראות את הכניסות לחנות.', 'Sign in to see store visits.') + '</p>'); return; }
    loading = true; lastLoad = Date.now();
    if (!panel.querySelector('.ss-site')) shell('<p class="muted">' + t('טוען נתונים…', 'Loading…') + '</p>');
    try {
      const [{ data, error }, carts] = await Promise.all([c.rpc('get_my_store_stats', { p_days: days }), Promise.resolve(c.rpc('get_my_store_carts', { p_days: days })).catch(() => ({}))]);
      if (error) throw error;
      for (const s of data?.stores || []) s.cart = carts?.data?.[s.slug] || null;
      const stores = Array.isArray(data?.stores) ? data.stores : [];
      if (!stores.length) shell('<p class="muted">' + t('עדיין אין חנות. שמור את פרטי החנות למעלה כדי להתחיל.', 'No store yet. Save your store details above to start.') + '</p>');
      else shell('<div class="ss-list">' + stores.map(card).join('') + '</div><p class="fine-print">' +
        t('* מבקר נספר פעם אחת ביום. לא נשמרים כתובות IP או פרטים מזהים. כדי לדעת מאיזה קמפיין הגיעו, הוסף לקישור ?utm_source=instagram (או שם הערוץ).',
          '* A visitor is counted once a day. No IP addresses or identifying details are stored. To see which campaign brought visitors, add utm_source=instagram (or the channel) to the link.') + '</p>');
    } catch (e) {
      shell('<p class="auth-message" data-kind="error">' + t('לא הצלחנו לטעון את נתוני הכניסות. נסה שוב בעוד רגע.', 'Could not load visit data. Try again shortly.') + '</p>');
    } finally { loading = false; }
  }

  shell('<p class="muted">' + t('טוען נתונים…', 'Loading…') + '</p>');
  // While the store screen is open, refresh every 30 seconds so "in store now" stays current.
  setInterval(() => { if (view.classList.contains('active') && document.visibilityState === 'visible') load(true); }, 30000);
  document.addEventListener('click', e => { if (e.target.closest('[data-view="store"]')) setTimeout(() => load(false), 80); });
  window.addEventListener('novabuild:auth-state', () => load(true));
  window.addEventListener('novabuild:language', () => load(true));
  if (auth()?.getCurrentUser?.()) load(true);
})();
