/* Friendly guided setup: one plain-language prompt, optional advanced controls. */
(() => {
  const $ = (selector, root=document) => root.querySelector(selector);
  function init() {
    const form = $('#view-builder .builder-form');
    if (!form || $('#nb-quickstart')) return;
    const details = document.createElement('details');
    details.id = 'nb-advanced-settings';
    const summary = document.createElement('summary');
    summary.textContent = 'הגדרות נוספות (לא חובה)';
    details.append(summary);
    const keepOutside = new Set(['builder-actions','fine-print','output']);
    [...form.children].forEach(node => {
      if (node.id === 'aiWebsiteStatus' || node.id === 'siteOutput' || keepOutside.has(node.className) || node.matches('.builder-actions, .fine-print')) return;
      if (node.matches('.customize-details')) {
        const heading = document.createElement('strong');
        heading.textContent = 'התאמות נוספות לתוכן (לא חובה)';
        details.append(heading);
        [...node.children].forEach(child => { if (!child.matches('summary')) details.append(child); });
        node.remove();
        return;
      }
      details.append(node);
    });
    const quick = document.createElement('section');
    quick.className = 'nb-quickstart';
    quick.id = 'nb-quickstart';
    quick.innerHTML = `
      <h2 data-he="בונים אתר ב-3 צעדים" data-en="Build a website in 3 steps">בונים אתר ב-3 צעדים</h2>
      <label class="nb-q" for="nb-business-name"><b>1</b> <span data-he="איך קוראים לעסק?" data-en="What is your business called?">איך קוראים לעסק?</span></label>
      <input id="nb-business-name" maxlength="80" autocomplete="off" placeholder="למשל: קפה נובה" data-placeholder-he="למשל: קפה נובה" data-placeholder-en="e.g. Nova Cafe">
      <label class="nb-q" for="nb-business-idea"><b>2</b> <span data-he="מה העסק עושה? משפט אחד מספיק" data-en="What does it do? One sentence is enough">מה העסק עושה? משפט אחד מספיק</span></label>
      <textarea id="nb-business-idea" rows="2" maxlength="1800" placeholder="למשל: בית קפה שכונתי עם מאפים טריים" data-placeholder-he="למשל: בית קפה שכונתי עם מאפים טריים" data-placeholder-en="e.g. A neighborhood cafe with fresh pastries"></textarea>
      <div class="nb-examples">
        <button class="nb-example" type="button" data-example-he="אני בעל עסק מקומי ורוצה לקבל יותר פניות מלקוחות" data-example-en="I run a local business and want to get more customer inquiries">🏪 עסק מקומי</button>
        <button class="nb-example" type="button" data-example-he="אני רוצה חנות אינטרנטית למכירת מוצרים" data-example-en="I want an online store to sell products">🛍️ חנות</button>
        <button class="nb-example" type="button" data-example-he="אני נותן שירות ורוצה אתר תדמית מקצועי" data-example-en="I offer a service and want a professional business website">✨ שירות</button>
        <button class="nb-example" type="button" data-example-he="עדיין אין לי עסק — יש לי רעיון שאני רוצה להוציא לפועל" data-example-en="I don't have a business yet — I have an idea I want to launch">💡 יש לי רעיון</button>
      </div>
      <div class="nb-q"><b>3</b> <span data-he="לחץ ותחכה כמה שניות" data-en="Press and wait a few seconds">לחץ ותחכה כמה שניות</span></div>
      <div class="nb-start-row"><button class="primary nb-start" id="nb-build-first-draft" type="button" data-he="✨ בנה לי אתר" data-en="✨ Build my website">✨ בנה לי אתר</button></div>
      <p class="nb-industry-hint" id="nb-industry-hint" hidden>💡 <span data-he="כדאי להוסיף תחום עיסוק — זה משפר את דיוק האתר." data-en="Add your business field — it makes the website more accurate.">כדאי להוסיף תחום עיסוק — זה משפר את דיוק האתר.</span> <button type="button" class="text-action" id="nb-add-industry" data-he="הוסף תחום" data-en="Add field">הוסף תחום</button></p>
    `;
    form.prepend(quick);
    form.insertBefore(details, form.querySelector('.builder-actions'));
    const extraActions = form.querySelector('.builder-actions');
    if (extraActions) details.append(extraActions);
    quick.querySelectorAll('[data-example-he]').forEach(btn => btn.addEventListener('click', () => {
      const he = btn.dataset.exampleHe, en = btn.dataset.exampleEn;
      $('#nb-business-idea').value = (window.NovaBuildI18n?.getLanguage() === 'en') ? en : he;
      $('#nb-business-idea').focus();
    }));
    $('#nb-build-first-draft').addEventListener('click', () => {
      const idea = $('#nb-business-idea').value.trim() || ($('#nb-business-name')?.value || '').trim();
      if (!idea) {
        $('#nb-business-name')?.focus();
        $('#nb-business-idea').focus();
        $('#nb-business-idea').placeholder = window.NovaBuildI18n?.getLanguage() === 'en' ? 'Start with just one sentence about your business…' : 'נתחיל ממשפט אחד על העסק שלך…';
        return;
      }
      if (window.NovaBuildEasyBuild) window.NovaBuildEasyBuild(($('#nb-business-name')?.value || '').trim(), $('#nb-business-idea').value.trim());
    });
    $('#nb-add-industry')?.addEventListener('click', () => document.querySelector('.nav-item[data-view="account"]')?.click());
    const updateLanguage = () => {
      const en = window.NovaBuildI18n?.getLanguage() === 'en';
      quick.querySelectorAll('[data-he][data-en]').forEach(el => el.textContent = en ? el.dataset.en : el.dataset.he);
      const nm = $('#nb-business-name'); if (nm) nm.placeholder = en ? nm.dataset.placeholderEn : nm.dataset.placeholderHe;
      const idea = $('#nb-business-idea');
      idea.placeholder = en ? idea.dataset.placeholderEn : idea.dataset.placeholderHe;
      quick.querySelectorAll('[data-example-he]').forEach(btn => btn.textContent = (en ? btn.dataset.exampleEn : btn.dataset.exampleHe).length > 42 ? (en ? btn.dataset.exampleEn : btn.dataset.exampleHe).slice(0,38)+'…' : (en ? btn.dataset.exampleEn : btn.dataset.exampleHe));
      summary.textContent = en ? 'More settings (optional)' : 'הגדרות נוספות (לא חובה)';
    };
    window.addEventListener('novabuild:language', updateLanguage);
    updateLanguage();
    // Pre-fill from the saved business profile so we never re-ask what the app already knows.
    // Only fills empty fields (never overwrites what the owner typed), and softens the heading
    // to "all set — just build" once both the name and the description are known.
    const prefillFromProfile = (profile) => {
      const p = profile || window.NovaBuildAuth?.getBusinessProfileCached?.();
      if (!p) return;
      const nameEl = $('#nb-business-name'), ideaEl = $('#nb-business-idea');
      if (nameEl && !nameEl.value.trim() && String(p.business_name || '').trim()) nameEl.value = String(p.business_name).trim();
      const idea = String(p.description || p.services || '').trim();
      if (ideaEl && !ideaEl.value.trim() && idea) ideaEl.value = idea;
      if (nameEl && ideaEl && nameEl.value.trim() && ideaEl.value.trim()) {
        const h = quick.querySelector('h2');
        if (h) { h.dataset.he = 'הכול מוכן מנתוני העסק — אפשר לבנות'; h.dataset.en = 'All set from your business details — ready to build'; h.textContent = window.NovaBuildI18n?.getLanguage() === 'en' ? h.dataset.en : h.dataset.he; }
      }
      // Gentle nudge: the profile exists but has no business field (industry) — it improves the result.
      const hint = $('#nb-industry-hint');
      if (hint) hint.hidden = !(String(p.business_name || '').trim() && !String(p.industry || '').trim());
    };
    prefillFromProfile();
    try { const r = window.NovaBuildAuth?.getBusinessProfile?.(); if (r && typeof r.then === 'function') r.then(prefillFromProfile).catch(() => {}); } catch (_) {}
    window.addEventListener('novabuild:business-profile', e => prefillFromProfile(e.detail?.profile));
    window.addEventListener('novabuild:auth-state', () => prefillFromProfile());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
