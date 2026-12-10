/* NovaBuild AI: visits to the owner's published sites (/s/<slug>), shown inside "בונה אתרים".
   Numbers come only from public.get_my_site_stats() (owner's own sites, aggregated). Visits are recorded by the Worker;
   bots and link previews are not counted. Nothing here is estimated or demo data. */
(() => {
  const builder = document.getElementById('view-builder');
  if (!builder || document.getElementById('siteStatsPanel')) return;
  const auth = () => window.NovaBuildAuth;
  const he = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
  const t = (h, e) => (he() ? h : e);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n || 0).toLocaleString(he() ? 'he-IL' : 'en-US');
  let days = 30, loading = false, lastLoad = 0;

  const panel = document.createElement('div');
  panel.className = 'panel site-stats-panel';
  panel.id = 'siteStatsPanel';
  const anchor = document.getElementById('publishPanel')?.closest('.panel') || document.getElementById('publishPanel');
  anchor && builder.contains(anchor) ? anchor.after(panel) : builder.append(panel);

  function shell(body) {
    panel.innerHTML =
      '<div class="section-heading"><div><h3>📈 ' + t('כניסות לאתרים שלך', 'Visits to your sites') + '</h3>' +
      '<p class="muted">' + t('נתונים אמיתיים מהאתרים שפרסמת. בוטים ותצוגות קישור לא נספרים.', 'Real data from your published sites. Bots and link previews are not counted.') + '</p></div>' +
      '<div class="ss-actions"><select id="ssDays" aria-label="' + t('טווח ימים', 'Date range') + '">' +
      [7, 30, 90].map(d => '<option value="' + d + '"' + (d === days ? ' selected' : '') + '>' + d + ' ' + t('ימים', 'days') + '</option>').join('') +
      '</select><button type="button" class="secondary" id="ssRefresh">' + t('רענן', 'Refresh') + '</button></div></div>' + body;
    panel.querySelector('#ssDays').onchange = e => { days = Number(e.target.value) || 30; load(true); };
    panel.querySelector('#ssRefresh').onclick = () => load(true);
  }

  const refName = h => h === 'direct' ? t('כניסה ישירה / וואטסאפ', 'Direct / WhatsApp')
    : /(^|\.)(google)\./.test(h) ? 'Google' : /(facebook|fb)\./.test(h) ? 'Facebook' : /instagram\./.test(h) ? 'Instagram'
    : /tiktok\./.test(h) ? 'TikTok' : h;

  function siteCard(s) {
    const daily = Array.isArray(s.daily) ? s.daily : [];
    const max = Math.max(1, ...daily.map(d => Number(d.views) || 0));
    const bars = daily.map(d => '<span class="ss-bar" style="height:' + Math.max(3, Math.round((Number(d.views) || 0) / max * 100)) + '%" title="' + esc(d.day) + ': ' + num(d.views) + '"></span>').join('');
    const dev = s.devices || {}, devTotal = Object.values(dev).reduce((a, b) => a + Number(b || 0), 0);
    const pct = k => devTotal ? Math.round(Number(dev[k] || 0) / devTotal * 100) + '%' : '—';
    const refs = (s.referrers || []).map(r => '<li><span>' + esc(refName(r.host)) + '</span><strong>' + num(r.views) + '</strong></li>').join('');
    return '<article class="ss-site">' +
      '<header><strong>' + esc(s.title || s.slug) + '</strong><a href="/s/' + encodeURIComponent(s.slug) + '" target="_blank" rel="noopener">/s/' + esc(s.slug) + ' ↗</a></header>' +
      '<div class="ss-kpis">' +
      '<div><span>' + t('היום', 'Today') + '</span><strong>' + num(s.views_today) + '</strong><small>' + num(s.visitors_today) + ' ' + t('מבקרים', 'visitors') + '</small></div>' +
      '<div><span>7 ' + t('ימים', 'days') + '</span><strong>' + num(s.views_7d) + '</strong><small>' + t('כניסות', 'views') + '</small></div>' +
      '<div><span>' + days + ' ' + t('ימים', 'days') + '</span><strong>' + num(s.views) + '</strong><small>' + num(s.visitors) + ' ' + t('מבקרים*', 'visitors*') + '</small></div>' +
      '</div>' +
      '<div class="ss-chart" aria-label="' + t('כניסות לפי יום', 'Views per day') + '">' + bars + '</div>' +
      '<div class="ss-split"><div><h4>' + t('מאיפה הגיעו', 'Where they came from') + '</h4>' + (refs ? '<ul>' + refs + '</ul>' : '<p class="muted">' + t('עדיין אין נתונים', 'No data yet') + '</p>') + '</div>' +
      '<div><h4>' + t('מכשירים', 'Devices') + '</h4><ul><li><span>📱 ' + t('נייד', 'Mobile') + '</span><strong>' + pct('mobile') + '</strong></li><li><span>💻 ' + t('מחשב', 'Desktop') + '</span><strong>' + pct('desktop') + '</strong></li><li><span>📟 ' + t('טאבלט', 'Tablet') + '</span><strong>' + pct('tablet') + '</strong></li></ul></div></div>' +
      '</article>';
  }

  async function load(force) {
    if (loading || (!force && Date.now() - lastLoad < 20000)) return;
    const c = auth()?.getClient?.();
    if (!c || !auth()?.getCurrentUser?.()) { shell('<p class="muted">' + t('התחבר כדי לראות את הכניסות לאתרים שלך.', 'Sign in to see visits to your sites.') + '</p>'); return; }
    loading = true; lastLoad = Date.now();
    if (!panel.querySelector('.ss-site')) shell('<p class="muted">' + t('טוען נתונים…', 'Loading…') + '</p>');
    try {
      const { data, error } = await c.rpc('get_my_site_stats', { p_days: days });
      if (error) throw error;
      const sites = Array.isArray(data?.sites) ? data.sites : [];
      if (!sites.length) shell('<p class="muted">' + t('עדיין לא פרסמת אתר. אחרי שתלחץ "פרסם עכשיו", הכניסות יופיעו כאן.', 'You have not published a site yet. After you publish, visits will show here.') + '</p>');
      else shell('<div class="ss-list">' + sites.map(siteCard).join('') + '</div><p class="fine-print">' +
        t('* מבקר נספר פעם אחת ביום לכל אתר. לא נשמרות כתובות IP או פרטים מזהים. כניסות חוזרות תוך דקה מאותו דפדפן לא נספרות.',
          '* A visitor is counted once a day per site. No IP addresses or identifying details are stored. Reloads within a minute from the same browser are not counted.') + '</p>');
    } catch (e) {
      shell('<p class="auth-message" data-kind="error">' + t('לא הצלחנו לטעון את נתוני הכניסות. נסה שוב בעוד רגע.', 'Could not load visit data. Try again shortly.') + '</p>');
    } finally { loading = false; }
  }

  shell('<p class="muted">' + t('טוען נתונים…', 'Loading…') + '</p>');
  document.addEventListener('click', e => { if (e.target.closest('[data-view="builder"]')) setTimeout(() => load(false), 60); });
  window.addEventListener('novabuild:auth-state', () => load(true));
  window.addEventListener('novabuild:language', () => load(true));
  if (auth()?.getCurrentUser?.()) load(true);
})();
