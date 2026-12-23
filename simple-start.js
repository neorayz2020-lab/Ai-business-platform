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
  const guide = document.getElementById('nbGuided');
  if (guide) {
    const $ = id => document.getElementById(id);
    const t = (pair) => pair[en() ? 1 : 0];
    const ui = {
      kicker:['העסק שלך, צעד אחד בכל פעם','Your business, one step at a time'],
      heading:['מה תרצו להשיג היום?','What do you want to achieve today?'],
      intro:['בחרו מטרה. נראה לכם רק את הצעד הבא.','Choose a goal. We’ll show you the next step.'],
      leads:['אתר','Website'], leadsSub:['להכין דף לעסק עם דרך ברורה לפנות','Create a page that makes it easy to contact you'],
      shop:['חנות','Shop'], shopSub:['להתחיל טיוטת חנות וקטלוג','Start a store and catalog draft'],
      ads:['פוסט / פרסום','Post / advertising'], adsSub:['להכין תוכנית פרסום בלי להוציא כסף','Plan advertising without spending'],
      creative:['לוגו','Logo'], creativeSub:['צרו לוגו, בחרו והורידו','Create, choose, and download a logo'],
      name:['שם העסק','Business name'], inbox:['פניות','Inquiries'], projects:['האתרים שלי','My websites'],
      advanced:['מעדיפים להתחיל מתיאור חופשי?','Prefer to start with your own description?'],
      siteOptions:['אפשרויות נוספות: עיצוב, תמונות ופרטי קשר','More options: design, photos and contact details'],
      siteStart:['מתחילים מהפרטים הבסיסיים','Start with the basics'],
      siteStartSub:['שם העסק, מה אתם מציעים ואיך אפשר לפנות אליכם.','Name your business, say what you offer, and how customers can reach you.'],
      trust:['שום דבר לא מתפרסם בלי אישור','Nothing is published without your approval']
    };
    const routes = {
      leads: { view:'builder', field:'siteName', label:['מה אתם מציעים ולמי?','What do you offer, and to whom?'], example:['למשל: מקלחונים לפי מידה ברמת גן','Example: Custom showers in Ramat Gan'], hint:['כתבו שני פרטים. אחר כך תוכלו להוסיף דרך ליצירת קשר וליצור טיוטה.','Enter two details. Next you can add a contact method and create a draft.'] },
      shop: { view:'store', field:'storeAiBrief', label:['אילו מוצרים אתם מוכרים?','What products do you sell?'], example:['למשל: עגילי כסף, טבעות ושרשראות','Example: Silver earrings, rings, and necklaces'], hint:['נפתח את בונה החנויות עם הפרטים שלכם. החנות והמוצרים לא יתפרסמו אוטומטית.','We’ll open the store builder with your details. Nothing is published automatically.'] },
      ads: { view:'promote', hint:['כאן מתחילים מתוכנית: איפה לפרסם ומה להכין. השלב הזה לא מפעיל קמפיין.','Start with a plan: where to advertise and what to prepare. This step does not launch a campaign.'] },
      creative: { view:'creative', field:'creativeBusiness', hint:['בסטודיו תוכלו לבחור לוגו או פוסט ולהוריד את העיצוב אחרי שתבדקו אותו.','Choose a logo or post in the studio, then review and download the design.'] }
    };
    const btns = [...$('nbGoalChoices').querySelectorAll('[data-nb-goal]')], name = $('nbGuideName'), brief = $('nbGuideBrief');
    const drafts = {};
    let selected = '';
    const setStatus = (message = '') => { $('nbGuideStatus').textContent = message; };
    function render() {
      document.querySelectorAll('[data-guide-label]').forEach(el => { el.textContent = t(ui[el.dataset.guideLabel]); });
      $('nbGoalChoices').setAttribute('aria-label',t(['בחירת מטרה','Choose a goal']));
      if (!selected) return;
      const route = routes[selected];
      $('nbGuideTitle').textContent = t(ui[selected]);
      $('nbGuideHint').textContent = t(route.hint);
      $('nbGuideFields').hidden = !route.label;
      name.disabled = brief.disabled = !route.label;
      $('nbGuideBriefLabel').textContent = route.label ? t(route.label) : '';
      brief.placeholder = route.example ? t(route.example) : '';
      $('nbGuideNext').textContent = t(selected === 'shop' ? ['המשך לבונה החנויות','Continue to store builder'] :
        selected === 'leads' ? ['המשך להכנת הדף','Continue to page setup'] :
        selected === 'ads' ? ['פתיחת תוכנית פרסום','Open advertising plan'] : ['פתיחת הסטודיו','Open the studio']);
    }
    btns.forEach(btn => btn.addEventListener('click', () => {
      if (selected) drafts[selected] = [name.value,brief.value];
      selected = btn.dataset.nbGoal;
      const profile=window.NovaBuildAuth?.getGenerationProfileCached?.();
      [name.value,brief.value] = drafts[selected] || [profile?.business_name||'',[profile?.industry,profile?.services||profile?.description].filter(Boolean).join(' · ')];
      btns.forEach(other => other.setAttribute('aria-pressed', String(other === btn)));
      guide.hidden = false;
      setStatus(); render(); $('nbGuideTitle').focus();
    }));
    $('quickNoBusiness')?.addEventListener('change',()=>{for(const k of Object.keys(drafts))delete drafts[k];selected='';guide.hidden=true;name.value=brief.value='';btns.forEach(b=>b.setAttribute('aria-pressed','false'));});
    const focus = el => { if (el) requestAnimationFrame(() => el.focus()); };
    const prefill = (id, value) => {
      const input = $(id);
      if (input && !input.value.trim()) { input.value = value; input.dispatchEvent(new Event('input',{bubbles:true})); }
    };
    guide.addEventListener('submit', event => {
      event.preventDefault();
      const route = routes[selected];
      if (!route) return;
      if (route.label && (!name.value.trim() || !brief.value.trim())) {
        setStatus(t(['מלאו שם ותיאור קצר לפני שממשיכים.','Enter a business name and short description to continue.']));
        focus(!name.value.trim() ? name : brief); return;
      }
      if (selected === 'shop') {
        if (!$('storeAiName')?.value.trim() && !$('storeAiBrief')?.value.trim()) {
          prefill('storeAiName', name.value.trim()); prefill('storeAiBrief', brief.value.trim());
        }
      } else if (selected === 'leads') {
        // Explicit goal, not keyword guessing. Preserve any already-open builder draft.
        if (!$('siteName')?.value.trim() && !$('siteBrief')?.value.trim()) {
          if ($('siteType')) $('siteType').value = 'Business website';
          if ($('siteGoal')) $('siteGoal').value = 'leads';
          prefill('siteName', name.value.trim()); prefill('siteBrief', brief.value.trim());
        }
      }
      go(route.view);
      if(selected==='creative')document.querySelector('[data-creative-mode="logo"]')?.click();
      if (selected === 'shop') document.dispatchEvent?.(new CustomEvent('novabuild:store-stage', {detail:{stage:'build'}}));
      focus($(route.field));
    });
    $('nbGuideProjects').addEventListener('click', () => {
      go('builder');
      const panel = $('myProjects');
      if (panel && !panel.classList.contains('hidden')) requestAnimationFrame(() => panel.scrollIntoView({block:'start'}));
      else focus($('siteName'));
    });
    $('nbGuideInbox').addEventListener('click', () => go('crm'));
    window.addEventListener('novabuild:language', render);
    render();
  }

  const ROUTES = [
    [/לוגו|פוסט|תמונה|עיצוב גרפי|באנר|logo|post\b|image|banner/i, 'creative'],
    [/איפה.*(לפרסם|כדאי)|פרסום|קמפיין|תקציב|מודעות|ads?\b|campaign|advertis/i, 'adstrategy'],
    [/לידים|לקוחות פוטנציאליים|crm|leads?\b/i, 'crm'],
    [/אבטחה|סייבר|security/i, 'security'],
    [/וואטסאפ|whatsapp|בוט לקוחות/i, 'leadbot']
  ];
  // "I have a store, connect it" – but not "build a store for a company (חברת…)" or "connect WhatsApp to my store".
  const wantsStoreConnection = v => !/(?:^|\s)(?:ת|ל)?(?:בנה|בנות|צור|יצור|build|create)(?=\s|$)/i.test(v) && (/(?:^|\s)(?:ל|ת)?(?:חבר|חיבור|connect)\s+(?:את\s+)?(?:ה)?(?:חנות|my (?:online )?(?:store|shop)|existing (?:store|shop))/i.test(v) || /(?:יש לי|have)\s.{0,12}(?:חנות|store|shop).{0,40}(?:לחבר|חבר|connect)(?![א-ת])/i.test(v) || /חנות קיימת|existing (?:store|shop)/i.test(v));
  const BUILD = /אתר|דף נחיתה|חנות|תיק עבודות|איקומרס|\b(?:website|web site|site|online store|store|shop|landing page|portfolio|e-?commerce)\b/i;
  // Asset and campaign requests can mention a store without asking for a new storefront.
  const assetRequest = /^(?:(?:אני (?:צריך|צריכה|רוצה)|ת(?:כין|כיני|יצור|ייצר|עצב|עצבי|עשה)|אפשר|please|i (?:want|need)|make|create|design|generate)\s+)*(?:(?:לי|a|an|me)\s+)*(?:לוגו|פוסט|תמונה|באנר|עיצוב גרפי|logo\b|post\b|image\b|banner\b)/i;
  const campaignRequest = /^(?:איפה.*(?:לפרסם|כדאי)|(?:איך|האם כדאי)\s+לפרסם|where\b.*\b(?:advertise|promote)|how\s+(?:can i |to )?(?:advertise|promote))/i;
  const explicitBuild = /^(?:(?:אני (?:צריך|צריכה|רוצה)|please|i (?:want|need))\s+)*(?:(?:תבנה|תבני|בנה|תכין|תעשה|צור|create|build|make)\s+)?(?:(?:לי|a|an|me)\s+)*(?:אתר|דף נחיתה|חנות|website\b|online store\b|site\b|store\b|shop\b|landing page\b)/i;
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
    if (window.NovaExternalStoreOpen && wantsStoreConnection(value)) { window.NovaExternalStoreOpen(); return; }
    if (window.NovaExternalOpen && /(?:חבר|לחבר|קיימת|קיים|שינוי|שנה|תחליף|ערוך|connect|existing|change|edit).{0,70}(?:אתר|חנות|website|store|כותרת|title)|(?:אתר|חנות|website|store).{0,40}(?:קיים|קיימת|existing)/i.test(value)) {
      window.NovaExternalOpen('אפשר לסרוק או לחבר אתר קיים. WordPress ו-Shopify: עריכת תוכן זמינה רק לאחר חיבור רשמי ובסביבת בדיקה, עם הצגת לפני/אחרי ואישור שלך. לא בוצע שינוי.');
      return;
    }
    const selected = preset?.options && value.startsWith(preset.text) ? preset.options : null;
    const route = !selected && (assetRequest.test(value) ? 'creative' : campaignRequest.test(value) ? 'adstrategy' : !BUILD.test(value) && ROUTES.find(([re]) => re.test(value))?.[1]);
    const teamKind=window.NovaBuildTeam?.classify(value);
    if(teamKind && (route || !BUILD.test(value) || !explicitBuild.test(value))) {window.NovaBuildTeam.handle(value,teamKind);return;}
    if (route) { say('', 'info'); go(route); return; }
    if (selected?.type === 'Online store' || /חנות|איקומרס|e-?commerce|\bonline store\b|\bshop\b/i.test(value)) {
      const storeBrief = document.getElementById('storeAiBrief'),storeName=document.getElementById('storeAiName');
      const generic=/^(?:תבנה|תבני|בנה|תעשה|צור|build|create|make)\s+(?:לי\s+|me\s+)?(?:a\s+|an\s+)?(?:חנות(?: אונליין)?|online store|store|shop)(?:\s+(?:לעסק|for my business))?[.!?]?$/i.test(value);
      const profile=window.NovaBuildAuth?.getGenerationProfileCached?.();
      const profileBrief=generic&&profile?.business_name&&!profile.onboarding_skipped?[profile.industry,profile.description,profile.services].filter(Boolean).join(' · '):'';
      if (storeBrief && !storeBrief.value.trim()) {
        storeBrief.value = (profileBrief||value).slice(0, storeBrief.maxLength > 0 ? storeBrief.maxLength : 1500);
        if(profileBrief&&storeName&&!storeName.value.trim()){storeName.value=profile.business_name;storeName.dispatchEvent(new Event('input',{bubbles:true}));}
        storeBrief.dispatchEvent(new Event('input', { bubbles:true }));
      }
      go('store');
      document.dispatchEvent?.(new CustomEvent('novabuild:store-stage', {detail:{stage:'build'}}));
      requestAnimationFrame(() => storeBrief?.focus()); return;
    }
    if (typeof window.NovaBuildEasyBuild !== 'function') { say(en() ? 'Builder is loading. Try again in a moment.' : 'הבונה עדיין נטען. נסה שוב בעוד רגע.', 'error'); return; }
    say('', 'info');
    const profile=window.NovaBuildAuth?.getGenerationProfileCached?.();
    const generic=/^(?:תבנה|בנה|תכין|צור|תעשה|build|create|make)\s+(?:לי\s+|me\s+)?(?:אתר|website|site)(?:\s+(?:לעסק|for my business))?[.!?]?$/i.test(value);
    const context=generic&&profile?.business_name&&!profile.onboarding_skipped?[profile.industry,profile.description,profile.services,profile.target_audience].filter(Boolean).join(' · '):'';
    if (window.NovaBuildEasyBuild(context?profile.business_name:'', context||value, selected)) { text.value = ''; preset = null; }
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
  async function loadWork() {
    const c = window.NovaBuildAuth?.getClient?.();
    if (!sec || !list || !c || !window.NovaBuildAuth?.getCurrentUser?.()) { if (sec) sec.hidden = true; return; }
    const { data } = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(6);
    list.replaceChildren();
    (data || []).forEach(s => {
      const a = document.createElement('a'); a.className = 'sx-work-item'; a.href = location.origin + '/s/' + s.slug; a.target = '_blank'; a.rel = 'noopener';
      const t = document.createElement('b'); t.textContent = s.title || s.slug;
      const u = document.createElement('span'); u.textContent = '/s/' + s.slug; u.dir = 'ltr';
      a.append(t, u); list.append(a);
    });
    sec.hidden = !(data || []).length;
  }
  let last = null; setInterval(() => { const id = window.NovaBuildAuth?.getCurrentUser?.()?.id || null; if (id !== last) { last = id; loadWork(); } }, 1500);
  window.addEventListener('novabuild:subscription', loadWork);
  document.querySelectorAll('.nav-more .nav-item').forEach(b => b.addEventListener('click', () => { document.querySelector('.nav-more')?.setAttribute('open', ''); }));
})();
