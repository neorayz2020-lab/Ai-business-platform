/* NovaBuild: website editor bar (stage 6), above the live preview in "בונה אתרים".
   - Device switch: desktop / tablet / phone. The preview is shown at the real width of that device and scaled
     down to fit the screen, so a phone can still check the desktop layout.
   - Honest status: no draft yet / draft, never published / live and up to date / live with unpublished changes.
     "Up to date" is known only for sites published from this device (a fingerprint of the published draft is kept
     locally); otherwise it says changes may be unpublished. Link to the live site when there is one.
   Reads the app's own NovaBuildSite state only; the existing generate / save / publish logic is unchanged. */
(() => {
  const frame = document.getElementById('sitePreview');
  const wrap = frame?.closest('.preview-frame-wrap');
  if (!frame || !wrap || document.getElementById('nbEditorBar')) return;
  const site = () => window.NovaBuildSite || {};
  const en = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') === 'en';
  const t = (h, e) => (en() ? e : h);
  const ic = n => window.NovaBuildIcons?.svg(n, 18) || '';
  const DEVICES = [['desktop', 'desktop', 1280, 'מחשב', 'Desktop'], ['tablet', 'tablet', 820, 'טאבלט', 'Tablet'], ['phone', 'phone', 390, 'נייד', 'Phone']];
  // First time: phones start in phone view (a desktop page scaled into a phone is hard to read).
  let device = matchMedia('(max-width: 820px)').matches ? 'phone' : 'desktop';
  try { device = localStorage.getItem('nb_preview_device') || device; } catch (_) {}
  if (!DEVICES.some(d => d[0] === device)) device = 'desktop';

  const bar = document.createElement('div');
  bar.id = 'nbEditorBar'; bar.className = 'nb-editor-bar';
  wrap.before(bar);
  const stage = document.createElement('div');
  stage.className = 'nb-preview-stage';
  wrap.before(stage); stage.append(wrap);

  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h >>> 0); };
  const pubKey = slug => 'nb_pub_hash_' + slug;
  const remembered = slug => { try { return localStorage.getItem(pubKey(slug)) || ''; } catch (_) { return ''; } };

  // When the app records a publish, remember the fingerprint of the draft that went live.
  if (site().setPublishedSlug && !site().__nbWrapped) {
    const original = site().setPublishedSlug.bind(site());
    site().setPublishedSlug = slug => {
      original(slug);
      try { const h = site().getHtml?.(); if (slug && h) localStorage.setItem(pubKey(slug), hash(h)); } catch (_) {}
      render();
    };
    site().__nbWrapped = true;
  }

  function status() {
    const html = site().getHtml?.() || '';
    const slug = site().getPublishedSlug?.() || '';
    if (!html) return { kind: 'empty', text: t('אין טיוטה עדיין', 'No draft yet') };
    if (!slug) return { kind: 'draft', text: t('טיוטה · עדיין לא פורסמה', 'Draft · not published yet') };
    const saved = remembered(slug);
    if (saved && saved === hash(html)) return { kind: 'live', slug, text: t('באוויר · מעודכן', 'Live · up to date') };
    if (saved) return { kind: 'changed', slug, text: t('באוויר · יש שינויים שלא פורסמו', 'Live · unpublished changes') };
    return { kind: 'changed', slug, text: t('באוויר · ייתכן שיש שינויים שלא פורסמו', 'Live · changes may be unpublished') };
  }

  function render() {
    const s = status();
    bar.innerHTML =
      '<div class="nb-seg" role="group" aria-label="' + t('תצוגה לפי מכשיר', 'Preview by device') + '">' +
      DEVICES.map(([id, icon, , he, enT]) => '<button type="button" data-device="' + id + '" aria-pressed="' + (id === device) + '"' + (id === device ? ' class="on"' : '') + '>' + ic(icon) + '<span>' + (en() ? enT : he) + '</span></button>').join('') +
      '</div>' +
      '<div class="nb-status" data-kind="' + s.kind + '"><i></i><span>' + s.text + '</span>' +
      (s.slug ? '<a href="/s/' + encodeURIComponent(s.slug) + '" target="_blank" rel="noopener">' + t('לאתר החי', 'Open live site') + ' ↗</a>' : '') + '</div>';
    fit();
  }

  function fit() {
    const d = DEVICES.find(x => x[0] === device);
    const avail = stage.clientWidth || wrap.clientWidth || 360;
    const width = device === 'desktop' && avail >= d[2] ? avail : d[2];
    const scale = Math.min(1, avail / width);
    const height = Math.round((device === 'phone' ? 780 : 720));
    stage.dataset.device = device;
    wrap.style.width = width + 'px';
    wrap.style.transform = scale < 1 ? 'scale(' + scale.toFixed(4) + ')' : '';
    wrap.style.transformOrigin = 'top center';
    frame.style.height = height + 'px';
    stage.style.height = Math.round(height * scale + 2) + 'px';
  }

  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-device]'); if (!b) return;
    device = b.dataset.device;
    try { localStorage.setItem('nb_preview_device', device); } catch (_) {}
    render();
  });
  // The preview changes whenever the app renders a new draft (srcdoc).
  new MutationObserver(() => render()).observe(frame, { attributes: true, attributeFilter: ['srcdoc'] });
  window.addEventListener('novabuild:project-loaded', render);
  window.addEventListener('novabuild:projects-changed', render);
  window.addEventListener('novabuild:language', render);
  window.addEventListener('resize', () => requestAnimationFrame(fit));
  document.addEventListener('click', e => { if (e.target.closest?.('[data-view="builder"],[data-tab="builder"]')) setTimeout(render, 80); });
  render();
})();
