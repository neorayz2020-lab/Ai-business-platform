/* NovaBuild Signature icons: one original line-icon set (24px grid, 1.7 stroke, round caps) used across the app.
   1) <span data-icon="name"></span> anywhere → filled with the SVG.
   2) Emoji used as icons in visible text (e.g. "🔔 התראות") are swapped for the matching icon automatically,
      also in content added later (bots, panels). Inputs, textareas, <option>, scripts, editable text and the
      website preview (iframe) are never touched, and screen readers skip the icons (aria-hidden). */
(() => {
  const P = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    megaphone: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12',
    layout: 'M3 4h18v16H3zM3 9h18M9 9v11',
    bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
    building: 'M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.9 10H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
    phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
    desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
    tablet: 'M5 2h14a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
    card: 'M3 6h18v12H3zM3 10h18M7 15h4',
    key: 'M15 7a4 4 0 1 1-3.7 5.5L4 20v-3h3v-3h3l1.3-1.3A4 4 0 0 1 15 7zM16 8h.01',
    logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h10',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    chat: 'M4 5h16v11H9l-5 4z',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
    tag: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM8 8h.01',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    palette: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5zM7.5 11h.01M10 7h.01M15 7h.01',
    rocket: 'M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M12 15l-3-3M9 12c2-6 6-9 12-9 0 6-3 10-9 12zM15 9h.01',
    pin: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
    chart: 'M4 20V10M10 20V4M16 20v-7M3 20h18',
    bot: 'M12 3v3M5 8h14v11H5zM9 13h.01M15 13h.01M9 16h6M2 12v3M22 12v3',
    store: 'M4 9l1.5-5h13L20 9M4 9h16v11H4zM4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5',
    camera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
    check: 'M5 12l5 5L20 7',
    target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1-3-5-4-5-1.5S10 7 12 7zM12 7c1-3 5-4 5-1.5S14 7 12 7z',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
    download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
    shield: 'M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z',
    bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
    calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
    image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01',
    heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    file: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h6M9 17h6',
    eraser: 'M4 17l9-9 6 6-6 6H8zM9 20h11M11 10l6 6',
    refresh: 'M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5'
  };
  // Emoji (and the old menu symbols) → icon.
  const MAP = {
    '🔒':'lock','🔐':'lock','📲':'phone','📱':'phone','💻':'desktop','🖥':'desktop','📟':'tablet','🌐':'globe','💳':'card','🔑':'key','🚪':'logout',
    '🗑':'trash','💬':'chat','🔔':'bell','🏷':'tag','🔗':'link','👥':'users','🎨':'palette','🚀':'rocket','📍':'pin','🔎':'search','🔍':'search',
    '📈':'chart','📊':'chart','🤖':'bot','🏪':'store','🛍':'bag','🛒':'bag','📷':'camera','📸':'camera','⚠':'alert','✨':'sparkle','🎯':'target',
    '❓':'help','📧':'mail','✉':'mail','🎁':'gift','⭐':'star','👁':'eye','📤':'upload','📥':'download','🛡':'shield','⚡':'bolt','📅':'calendar',
    '🖼':'image','❤':'heart','⏱':'clock','⏰':'clock','🏢':'building','🏠':'home','📣':'megaphone','📢':'megaphone','👻':'chat','💰':'card','🧾':'card','📄':'file','📝':'file','📋':'file','🧹':'eraser','🔄':'refresh','🔁':'refresh','👋':'sparkle','🎉':'sparkle','💡':'bolt','✅':'check','🌟':'star','🔥':'bolt','📌':'pin','📞':'phone','☎':'phone','🗂':'file','📦':'bag','🚚':'bag','💎':'star','👑':'star','🏆':'star','📸':'camera'
  };
  const svg = (name, size) => '<svg class="nb-ico" width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + P[name] + '"/></svg>';
  window.NovaBuildIcons = { svg, names: Object.keys(P) };

  const keys = Object.keys(MAP).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const RE = new RegExp('(' + keys.join('|') + ')\\uFE0F?', 'g');
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'IFRAME', 'CODE', 'PRE', 'TITLE', 'svg', 'SVG', 'CANVAS']);

  function fillDataIcons(root) {
    (root.querySelectorAll ? root : document).querySelectorAll('[data-icon]:not([data-icon-done])').forEach(el => {
      const n = el.getAttribute('data-icon'); if (!P[n]) return;
      el.innerHTML = svg(n, Number(el.getAttribute('data-icon-size')) || 18); el.setAttribute('data-icon-done', ''); el.setAttribute('aria-hidden', 'true');
    });
  }
  function swapText(node) {
    const text = node.nodeValue;
    if (!text || !RE.test(text)) return; RE.lastIndex = 0;
    const parent = node.parentNode;
    if (!parent || SKIP.has(parent.nodeName) || parent.closest?.('[contenteditable=""],[contenteditable="true"],.nb-no-icons,.preview-frame-wrap')) return;
    const frag = document.createDocumentFragment(); let last = 0, m;
    while ((m = RE.exec(text))) {
      if (m.index > last) frag.append(text.slice(last, m.index));
      const span = document.createElement('span'); span.className = 'nb-ico-wrap'; span.setAttribute('aria-hidden', 'true');
      span.innerHTML = svg(MAP[m[1]], 16); frag.append(span);
      last = m.index + m[0].length;
      if (text[last] === ' ') { frag.append(' '); last++; }
    }
    RE.lastIndex = 0;
    if (last < text.length) frag.append(text.slice(last));
    parent.replaceChild(frag, node);
  }
  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { swapText(root); return; }
    if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
    fillDataIcons(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = []; let n; while ((n = walker.nextNode())) if (RE.test(n.nodeValue)) { RE.lastIndex = 0; list.push(n); } else RE.lastIndex = 0;
    list.forEach(swapText);
  }
  let queued = new Set(), scheduled = false;
  const flush = () => { scheduled = false; const items = [...queued]; queued = new Set(); items.forEach(scan); };
  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'characterData') queued.add(r.target);
      else r.addedNodes.forEach(x => queued.add(x));
    }
    if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
  });
  function start() { scan(document.body); observer.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
