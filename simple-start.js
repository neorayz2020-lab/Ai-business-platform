/* NovaBuild AI: home hub. One free-text box. Simple keyword routing (no AI call here) sends the request to the right tool;
   website requests open the builder pre-filled and start the AI. Also lists the user's published sites (real data only). */
(() => {
  const form = document.getElementById('quickPrompt');
  const text = document.getElementById('quickPromptText');
  if (!form || !text) return;
  const go = view => document.querySelector('.nav-item[data-view="' + view + '"]')?.click();
  const en = () => (window.NovaBuildI18n?.getLanguage?.() || 'he') === 'en';
  const msg = document.getElementById('ssMsg');
  const say = (t, kind) => { if (msg) { msg.textContent = t; msg.dataset.kind = kind || 'info'; } };
  const ROUTES = [
    [/לוגו|פוסט|תמונה|עיצוב גרפי|באנר|logo|post\b|image|banner/i, 'creative'],
    [/איפה.*(לפרסם|כדאי)|פרסום|קמפיין|תקציב|מודעות|ads?\b|campaign|advertis/i, 'adstrategy'],
    [/לידים|לקוחות פוטנציאליים|crm|leads?\b/i, 'crm'],
    [/אבטחה|סייבר|security/i, 'security'],
    [/וואטסאפ|whatsapp|בוט לקוחות/i, 'leadbot']
  ];
  const BUILD = /אתר|דף נחיתה|חנות|תיק עבודות|איקומרס|\b(?:website|web site|site|online store|store|shop|landing page|portfolio|e-?commerce)\b/i;
  // Asset and campaign requests can mention a store without asking for a new storefront.
  const assetRequest = /^(?:(?:אני (?:צריך|צריכה|רוצה)|ת(?:כין|כיני|יצור|ייצר|עצב|עצבי|עשה)|אפשר|please|i (?:want|need)|make|create|design|generate)\s+)*(?:(?:לי|a|an|me)\s+)*(?:לוגו|פוסט|תמונה|באנר|עיצוב גרפי|logo\b|post\b|image\b|banner\b)/i;
  const campaignRequest = /^(?:איפה.*(?:לפרסם|כדאי)|(?:איך|האם כדאי)\s+לפרסם|where\b.*\b(?:advertise|promote)|how\s+(?:can i |to )?(?:advertise|promote))/i;
  const PRESETS = {
    atelier: { type: 'Online store', style: 'luxury', theme: 'bronze', goal: 'sales', he: 'חנות בוטיק יוקרתית: תמונת פתיחה גדולה, רקע אבן בהיר, טיפוגרפיה אלגנטית, צילומי מוצר אחידים, ניווט לפי קולקציה, דפי מוצר ברורים וסל נגיש בנייד. השתמש רק בפרטי מוצר שאספק.', en: 'Luxury boutique online store: large editorial hero, pale stone, elegant typography, consistent product photography, collection navigation, clear product pages and a mobile-friendly cart. Use only the product details I supply.' },
    portfolio: { type: 'Portfolio', style: 'editorial', goal: 'portfolio', he: 'אתר תיק עבודות בסגנון מגזין: פתיחה חזקה, גלריית עבודות נבחרות, עמודי פרויקט עם תמונות גדולות וכפתור יצירת קשר. אל תמציא לקוחות או תוצאות.', en: 'Editorial portfolio website: distinctive hero, selected work gallery, project pages with large photos, and a direct contact button. Do not invent clients or project outcomes.' }
  };
  let preset = null;

  // Capture phase: runs before the older manager-AI handler, which stays untouched for other pages.
  document.addEventListener('submit', event => {
    if (event.target !== form) return;
    event.preventDefault(); event.stopPropagation();
    const value = text.value.trim();
    if (value.length < 3) { say(en() ? 'Describe what you want to create.' : 'כתוב כמה מילים על מה שאתה צריך.', 'error'); return; }
    const selected = preset?.options && value.startsWith(preset.text) ? preset.options : null;
    const route = !selected && (assetRequest.test(value) ? 'creative' : campaignRequest.test(value) ? 'adstrategy' : !BUILD.test(value) && ROUTES.find(([re]) => re.test(value))?.[1]);
    if (route) { say('', 'info'); go(route); return; }
    if (typeof window.NovaBuildEasyBuild !== 'function') { say(en() ? 'Builder is loading. Try again in a moment.' : 'הבונה עדיין נטען. נסה שוב בעוד רגע.', 'error'); return; }
    say('', 'info');
    if (window.NovaBuildEasyBuild('', value, selected)) { text.value = ''; preset = null; }
  }, true);

  form.querySelectorAll('.sx-chip').forEach(b => b.addEventListener('click', () => {
    const choice = PRESETS[b.dataset.buildPreset];
    const example = choice ? choice[en() ? 'en' : 'he'] : (b.dataset.textEn && en() ? b.dataset.textEn : b.dataset.text || '');
    // Don't overwrite a brief the user already typed. Examples can be swapped until the brief is edited.
    if (text.value.trim() && text.value !== preset?.text) {
      say(en() ? 'Your brief is still here. Clear it to start from an example.' : 'שמרתי את התיאור שלך. נקה את השדה כדי להתחיל מדוגמה.', 'info');
      text.focus();
      return;
    }
    preset = { text: example, options: choice || null };
    text.value = example;
    say('', 'info'); text.focus();
  }));
  document.getElementById('sxAsk')?.addEventListener('click', () => document.getElementById('nb-help-launcher')?.click());

  // My work: published sites of the signed-in user.
  const sec = document.getElementById('myWork'), list = document.getElementById('myWorkList');
  const workStatus = document.getElementById('myWorkStatus'), workRetry = document.getElementById('myWorkRetry');
  const currentUserId = () => window.NovaBuildAuth?.getCurrentUser?.()?.id || null;
  let generation = 0, loadingUser = null, shownUser = null;
  function clearWork() {
    list.replaceChildren();
    sec.hidden = true;
    workStatus.textContent = '';
    workRetry.hidden = true;
    workRetry.removeAttribute('aria-disabled');
  }
  async function loadWork({ retry = false } = {}) {
    if (!sec || !list || !workStatus || !workRetry) return;
    const id = currentUserId();
    if (id === loadingUser && id) return;
    if (id !== shownUser || !id) clearWork();
    shownUser = id;
    const token = ++generation;
    loadingUser = null;
    const c = window.NovaBuildAuth?.getClient?.();
    if (!id || !c) return;
    loadingUser = id;
    if (retry) {
      workStatus.textContent = 'טוען את האתרים שפרסמת…';
      workRetry.setAttribute('aria-disabled', 'true');
    }
    let result;
    try {
      result = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(6);
    } catch {
      result = null;
    }
    if (token !== generation) return;
    loadingUser = null;
    if (currentUserId() !== id) { syncUser(); return; }
    workRetry.removeAttribute('aria-disabled');
    if (!result || result.error || !Array.isArray(result.data)) {
      sec.hidden = false;
      workStatus.textContent = 'לא הצלחנו לטעון את האתרים שפרסמת. נסה שוב.';
      workRetry.hidden = false;
      return;
    }
    const hadFocus = document.activeElement === workRetry;
    list.replaceChildren();
    result.data.forEach(s => {
      const a = document.createElement('a'); a.className = 'sx-work-item'; a.href = location.origin + '/s/' + encodeURIComponent(s.slug); a.target = '_blank'; a.rel = 'noopener';
      const t = document.createElement('b'); t.textContent = s.title || s.slug;
      const u = document.createElement('span'); u.textContent = '/s/' + s.slug; u.dir = 'ltr';
      a.append(t, u); list.append(a);
    });
    workStatus.textContent = '';
    workRetry.hidden = true;
    sec.hidden = !result.data.length;
    if (hadFocus) (list.querySelector('a') || text).focus();
  }
  let last = null;
  function syncUser() {
    const id = currentUserId();
    if (id !== last || id !== shownUser) { last = id; loadWork(); }
  }
  workRetry?.addEventListener('click', () => loadWork({ retry: true }));
  setInterval(syncUser, 1500);
  window.addEventListener('novabuild:auth-state', syncUser);
  window.addEventListener('novabuild:subscription', () => { last = currentUserId(); loadWork(); });
  document.querySelectorAll('.nav-more .nav-item').forEach(b => b.addEventListener('click', () => { document.querySelector('.nav-more')?.setAttribute('open', ''); }));
})();
