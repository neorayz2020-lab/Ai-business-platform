/* NovaBuild AI: "build a store with AI" entry inside the online-store screen.
   It does not add a new AI system: it fills the existing website builder (site type "Online store", goal "sales")
   and runs it. generate-website returns 4-8 product drafts and app.js saves them through
   NovaBuildAuth.syncEcommerceStoreFromWebsite as INACTIVE drafts with stock 0, so nothing is sold before the owner checks
   name, price and stock. The store itself stays a draft until the owner publishes it. */
(() => {
  const view = document.getElementById('view-store');
  if (!view || document.getElementById('storeAiPanel')) return;
  const $ = id => document.getElementById(id);

  const panel = document.createElement('div');
  panel.className = 'panel store-ai-panel';
  panel.id = 'storeAiPanel';
  panel.innerHTML =
    '<div class="section-heading"><div><h3>✦ בניית חנות עם AI</h3>' +
    '<p class="muted">תאר במילים שלך מה החנות מוכרת. ה‑AI יבנה אתר חנות ויכין טיוטות מוצרים לקטלוג.</p></div>' +
    '<span class="tag">AI</span></div>' +
    '<form id="storeAiForm" class="ecommerce-settings-form">' +
    '<label>שם החנות<input id="storeAiName" maxlength="120" placeholder="למשל: Zaf Jewelry"></label>' +
    '<label>מה מוכרים? (קטגוריה מרכזית)<input id="storeAiCategory" maxlength="120" placeholder="למשל: תכשיטי זהב בעבודת יד"></label>' +
    '<label class="ecommerce-wide">תאר את החנות<textarea id="storeAiBrief" rows="4" maxlength="1500" required ' +
    'placeholder="למשל: חנות תכשיטים יוקרתית לנשים, שרשראות וטבעות זהב, מחירים 200–1500 ₪, משלוח לכל הארץ, סגנון שחור‑זהב"></textarea></label>' +
    '<div class="ecommerce-settings-actions"><button class="primary" type="submit" id="storeAiGo">צור חנות עם AI</button>' +
    '<span id="storeAiStatus" class="auth-message" role="status"></span></div>' +
    '</form>' +
    '<p class="fine-print">המוצרים נשמרים כטיוטות לא פעילות עם מלאי 0. בדוק שם, מחיר, תמונה ומלאי, ורק אז הפעל אותם ופרסם את החנות. ' +
    'אם בקטלוג כבר יש מוצרים, ה‑AI לא ידרוס אותם.</p>';
  const heading = view.querySelector('.page-heading');
  heading ? heading.after(panel) : view.prepend(panel);

  const setStatus = (msg, error = false) => { const s = $('storeAiStatus'); if (s) { s.textContent = msg; s.dataset.kind = error ? 'error' : 'info'; } };

  $('storeAiForm').addEventListener('submit', event => {
    event.preventDefault();
    const brief = $('storeAiBrief').value.trim();
    const name = $('storeAiName').value.trim();
    const category = $('storeAiCategory').value.trim();
    if (brief.length < 10) { setStatus('כתוב לפחות משפט אחד על מה שהחנות מוכרת.', true); return; }
    if (!window.NovaBuildAuth?.getCurrentUser?.()) { setStatus('צריך להתחבר לחשבון כדי לבנות חנות עם AI.', true); return; }
    const type = $('siteType'), goal = $('siteGoal'), siteName = $('siteName'), siteBrief = $('siteBrief'), make = $('makeAIWebsite');
    if (!type || !siteBrief || !make) { setStatus('בונה האתרים לא נטען. רענן את הדף ונסה שוב.', true); return; }
    const storeOption = [...type.options].find(o => o.value === 'Online store');
    if (!storeOption) { setStatus('סוג האתר "חנות אונליין" לא נמצא בבונה.', true); return; }
    type.value = storeOption.value;
    if (goal && [...goal.options].some(o => o.value === 'sales')) goal.value = 'sales';
    if (siteName && name) siteName.value = name;
    siteBrief.value = ('חנות אונליין. ' + (category ? 'מוצרים: ' + category + '. ' : '') + brief).slice(0, 1800);
    setStatus('מעביר לבונה ומתחיל ליצור את החנות…');
    if (typeof window.showView === 'function') window.showView('builder');
    else document.querySelector('.nav-item[data-view="builder"]')?.click();
    const status = $('aiWebsiteStatus');
    if (status) status.textContent = 'בונה את החנות שלך עם AI. בסיום, המוצרים יחכו לבדיקה שלך במסך „בניית חנות אונליין”.';
    setTimeout(() => make.click(), 60);
  });
})();
