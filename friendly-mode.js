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
      </div>
      <div class="nb-q"><b>3</b> <span data-he="לחץ ותחכה כמה שניות" data-en="Press and wait a few seconds">לחץ ותחכה כמה שניות</span></div>
      <div class="nb-start-row"><button class="primary nb-start" id="nb-build-first-draft" type="button" data-he="✨ בנה לי אתר" data-en="✨ Build my website">✨ בנה לי אתר</button></div>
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
      const lower = idea.toLowerCase();
      const type = /חנות|מוצרים|למכור|e-?commerce|online store|sell products/.test(lower) ? 'Online store'
        : /תיק עבודות|מעצב|צלם|portfolio|photographer|designer/.test(lower) ? 'Portfolio'
        : /דף נחיתה|קמפיין|landing page/.test(lower) ? 'Landing page'
        : /אפליקציה|web app|application/.test(lower) ? 'Web application'
        : 'Business website';
      const name = idea.match(/(?:שם העסק|העסק נקרא|קוראים לעסק|my business is called|business name is)[: ]+([^,.!]+)/i);
      const typed = ($('#nb-business-name')?.value || '').trim();
      $('#siteName').value = typed || (name ? name[1].trim() : 'העסק שלי');
      $('#siteType').value = [...$('#siteType').options].some(o => o.value === type) ? type : [...$('#siteType').options].find(o=>o.textContent===type)?.value || type;
      $('#siteBrief').value = idea;
      $('#siteHeadline').value = '';
      $('#siteButton').value = '';
      if (window.NovaBuildI18n?.getLanguage() === 'en') {
        $('#siteName').value = typed || (name ? name[1].trim() : 'My business');
      }
      // Make the distinction between an instant starter template and an AI-generated site explicit.
      const mk = $('#makeAIWebsite'), dlb = $('#downloadSite');
      const status = $('#previewStatus');
      const en = window.NovaBuildI18n?.getLanguage() === 'en';
      const signedIn = Boolean(window.NovaBuildAuth?.getCurrentUser?.());
      if (signedIn && mk) {
        if (status) status.textContent = en ? 'AI is preparing your website…' : 'ה-AI מכין את האתר שלך…';
        mk.click();
        const t0 = Date.now();
        const wait = setInterval(() => {
          if (mk.disabled && Date.now() - t0 < 90000) return;
          clearInterval(wait);
          if (dlb?.disabled) {
            $('#makeBrief').click();
            if (status) status.textContent = en
              ? 'Starter template shown. Check the AI status message above for details.'
              : 'מוצגת טיוטה בסיסית. בדוק את הודעת מצב ה-AI למעלה לפרטים.';
          }
        }, 600);
      } else {
        $('#makeBrief').click();
        if (status) status.textContent = en
          ? 'Starter template ready. Sign in to generate a full AI website.'
          : 'הטיוטה הבסיסית מוכנה. כדי ליצור אתר מלא באמצעות AI, יש להתחבר לחשבון.';
      }
      const preview = $('#sitePreview');
      if (preview) preview.scrollIntoView({behavior:'smooth',block:'center'});
    });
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
