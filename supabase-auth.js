/* Supabase browser auth. Only the publishable/anon key belongs here; never put service_role keys in the browser. */
(() => {
  const config = window.NOVABUILD_CONFIG || {};
  const panel = document.getElementById('accountPanel');
  if (!panel) return;
  const status = document.getElementById('accountStatus');
  const message = document.getElementById('accountMessage');
  const email = document.getElementById('accountEmail');
  const password = document.getElementById('accountPassword');
  const signIn = document.getElementById('signInButton');
  const signUp = document.getElementById('signUpButton');
  const signOut = document.getElementById('signOutButton');
  const forgotPassword = document.getElementById('forgotPasswordButton');
  const planName = document.getElementById('accountPlanName');
  const recoveryForm = document.getElementById('passwordRecoveryForm');
  const newPassword = document.getElementById('newAccountPassword');
  const saveNewPassword = document.getElementById('saveNewPasswordButton');
  const savePlanButton = document.getElementById('saveAgentPlan');
  const savePlanStatus = document.getElementById('saveAgentPlanStatus');
  let sessionChecked = false, client = null, currentUser = null, latestPlan = null, businessProfile = null, activeSubscription = null, passwordRecoveryMode = false;
  function setMessage(text, isError = false) { message.textContent = text; message.dataset.kind = isError ? 'error' : 'info'; }
  function setStatus(text) { status.textContent = text; }
  function setBusy(busy) { [signIn, signUp, signOut].forEach(button => { if (button) button.disabled = busy; }); }
  function refreshControls() {
    window.dispatchEvent(new CustomEvent('novabuild:auth-state', { detail: { signedIn: Boolean(currentUser) } }));
    const configured = Boolean(client);
    document.getElementById('authConfigWarning').classList.toggle('hidden', configured);
    document.getElementById('authForms').classList.toggle('hidden', !configured || Boolean(currentUser) || passwordRecoveryMode);
    if (recoveryForm) recoveryForm.classList.toggle('hidden', !configured || !passwordRecoveryMode);
    signOut.classList.toggle('hidden', !configured || !currentUser || passwordRecoveryMode);
    setStatus(!configured ? 'לא מחובר' : currentUser ? 'מחובר: ' + currentUser.email : 'לא מחובר');
    status.classList.toggle('status-ok', Boolean(configured && currentUser));
    if (configured && currentUser) setStatus('מחובר · ' + currentUser.email);
    document.querySelectorAll('.top-actions .status-text').forEach(n => { n.classList.toggle('status-ok', Boolean(configured && currentUser)); });
    document.querySelectorAll('.top-actions .status-dot').forEach(n => { n.style.background = configured && currentUser ? '#16a34a' : ''; });
    const connected = Boolean(configured && currentUser);
    const he = (window.NovaBuildI18n?.getLanguage?.() || 'he') !== 'en';
    document.querySelectorAll('.account-quick').forEach(n => {
      n.classList.toggle('is-connected', connected);
      n.textContent = connected ? (he ? 'מחובר' : 'Signed in') : (he ? 'חשבון / התחברות' : 'Account / Sign in');
      n.setAttribute('aria-label', connected ? (he ? 'מחובר כ-' : 'Signed in as ') + currentUser.email : (he ? 'חשבון / התחברות' : 'Account / Sign in'));
    });
    if (planName) planName.textContent = activeSubscription ? (activeSubscription.plan_key === 'business_ai' ? 'Business AI' : 'Pro') : 'Free · חינם';
    if (savePlanButton) savePlanButton.disabled = !currentUser || !latestPlan;
  }
  window.addEventListener('novabuild:language', () => setTimeout(refreshControls, 60));
  // profileLoadedFor: the user whose profile was already fetched (even if they have none yet). Without it, a user with
  // no profile made getBusinessProfile() reload + re-announce forever, which froze the app (growth hub re-rendered non-stop).
  let profileLoadedFor = null;
  async function loadBusinessProfile() {
    if (!client || !currentUser) { businessProfile = null; profileLoadedFor = null; return null; }
    const ownerId=currentUser.id;
    const { data, error } = await client.from('business_profiles').select('*').eq('user_id', ownerId).maybeSingle();
    if(currentUser?.id!==ownerId)return null;
    if (error) throw new Error(error.message || 'Could not load the business profile.');
    businessProfile = data || null;
    profileLoadedFor = currentUser.id;
    window.dispatchEvent(new CustomEvent('novabuild:business-profile', {detail:{profile:businessProfile}}));
    return businessProfile;
  }
  async function loadSubscription() {
    activeSubscription = null;
    if (!client || !currentUser) {
      window.dispatchEvent(new CustomEvent('novabuild:subscription', {detail:{subscription:null,plan:'free'}}));
      refreshControls();
      return null;
    }
    const { data, error } = await client.from('billing_subscriptions')
      .select('plan_key,status,current_period_end')
      .eq('user_id', currentUser.id)
      .eq('status','active')
      .order('current_period_end',{ascending:false})
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message || 'Could not load subscription.');
    if (data && (!data.current_period_end || new Date(data.current_period_end).getTime() > Date.now())) activeSubscription = data;
    const plan = activeSubscription?.plan_key === 'business_ai' ? 'business_ai' : activeSubscription ? 'pro' : 'free';
    window.dispatchEvent(new CustomEvent('novabuild:subscription', {detail:{subscription:activeSubscription,plan}}));
    refreshControls();
    return activeSubscription;
  }
  async function loadSession() {
    if (!client) { refreshControls(); return; }
    const { data, error } = await client.auth.getSession();
    if (error) setMessage(error.message, true);
    currentUser = data?.session?.user || null;
    if (currentUser) {
      try { await Promise.all([loadBusinessProfile(), loadSubscription()]); }
      catch (profileError) { setMessage('התחברת, אך לא הצלחתי לטעון את נתוני החשבון: ' + (profileError.message || ''), true); }
    } else { businessProfile = null; activeSubscription = null; }
    sessionChecked = true;
    refreshControls();
  }
  async function authenticate(mode) {
    if (!client) return;
    const emailValue = email.value.trim(), passwordValue = password.value;
    if (!emailValue || passwordValue.length < 8) { setMessage('כתוב כתובת מייל וסיסמה של לפחות 8 תווים.', true); return; }
    setBusy(true);
    try {
      const captchaToken = await window.NovaCaptcha?.getToken(mode);
      const result = mode === 'signup'
        ? await client.auth.signUp({email: emailValue, password: passwordValue, options: {emailRedirectTo: window.location.origin, captchaToken}})
        : await client.auth.signInWithPassword({email: emailValue, password: passwordValue, options: {captchaToken}});
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) setMessage('שלחנו לך מייל אישור. אשר אותו (בדוק גם בספאם) ואז התחבר.');
      else { currentUser = result.data.user || result.data.session?.user || null; setMessage(mode === 'signup' ? 'החשבון נוצר.' : 'התחברת בהצלחה.'); }
      password.value = '';
      await loadSession();
    } catch (error) { setMessage(window.NovaCaptcha?.explain(error) || error?.message || 'ההתחברות נכשלה. נסה שוב.', true); }
    finally { setBusy(false); }
  }
  async function saveLatestPlan() {
    if (!client || !currentUser || !latestPlan) return;
    savePlanButton.disabled = true; savePlanStatus.textContent = 'שומר…';
    try {
      const { data: run, error: runError } = await client.from('agent_runs').insert({
        user_id: currentUser.id, goal: document.getElementById('agentGoal').value.trim(),
        priority: document.getElementById('agentPriority').value,
        execution_policy: document.getElementById('agentAutonomy').value,
        plan: latestPlan, status: 'planned'
      }).select('id').single();
      if (runError) throw runError;
      const rows = latestPlan.tasks.map((task, index) => ({
        run_id: run.id, user_id: currentUser.id, position: index + 1,
        agent_name: task.agent, title: task.title,
        detail: (String(task.detail || '') + (task.output ? '\n\nתוצר AI:\n' + String(task.output) + (task.nextStep ? '\nהצעד הבא: ' + String(task.nextStep) : '') : '')).slice(0,4000),
        risk_label: task.risk, status: 'proposed'
      }));
      const { error: taskError } = await client.from('agent_tasks').insert(rows);
      if (taskError) { await client.from('agent_runs').delete().eq('id', run.id); throw taskError; }
      savePlanStatus.textContent = 'התוכנית נשמרה בחשבון שלך.';
    } catch (error) { savePlanStatus.textContent = 'לא הצלחנו לשמור את התוכנית: ' + (error?.message || 'שגיאה לא ידועה'); }
    finally { savePlanButton.disabled = false; }
  }
  if (saveNewPassword) saveNewPassword.addEventListener('click', async () => {
    if (!client || !currentUser) { setMessage('פתח את קישור איפוס הסיסמה מהמייל כדי להמשיך.', true); return; }
    const value = newPassword.value;
    if (value.length < 8) { setMessage('הסיסמה החדשה חייבת להכיל לפחות 8 תווים.', true); newPassword.focus(); return; }
    saveNewPassword.disabled = true;
    try {
      const { error } = await client.auth.updateUser({ password: value });
      if (error) throw error;
      newPassword.value = '';
      passwordRecoveryMode = false;
      refreshControls();
      setMessage('הסיסמה עודכנה בהצלחה. אפשר להמשיך להשתמש בחשבון.');
    } catch (error) { setMessage(error?.message || 'לא הצלחנו לעדכן את הסיסמה.', true); }
    finally { saveNewPassword.disabled = false; }
  });
  if (forgotPassword) forgotPassword.addEventListener('click', async () => {
    if (!client) return;
    const emailValue = email.value.trim();
    if (!emailValue) { setMessage('הזן כתובת מייל כדי לשלוח קישור לאיפוס סיסמה.', true); email.focus(); return; }
    forgotPassword.disabled = true;
    try {
      const captchaToken = await window.NovaCaptcha?.getToken('recovery');
      const { error } = await client.auth.resetPasswordForEmail(emailValue, { redirectTo: window.location.origin, captchaToken });
      if (error) throw error;
      setMessage('שלחנו קישור לאיפוס סיסמה לכתובת המייל שהזנת. בדוק גם את תיקיית הספאם.');
    } catch (error) { setMessage(window.NovaCaptcha?.explain(error) || error?.message || 'לא הצלחנו לשלוח קישור לאיפוס סיסמה.', true); }
    finally { forgotPassword.disabled = false; }
  });
  signIn.addEventListener('click', () => authenticate('signin'));
  signUp.addEventListener('click', () => authenticate('signup'));
  signOut.addEventListener('click', async () => {
    if (!client) return;
    signOut.disabled = true;
    const { error } = await client.auth.signOut();
    signOut.disabled = false;
    if (error) setMessage(error.message, true);
    else { currentUser = null; setMessage('Signed out.'); refreshControls(); }
  });
  if (savePlanButton) savePlanButton.addEventListener('click', saveLatestPlan);
  window.NovaBuildAuth = {
    setLatestPlan(plan) {
      latestPlan = plan;
      if (savePlanButton) savePlanButton.disabled = !currentUser || !latestPlan;
      if (savePlanStatus) savePlanStatus.textContent = currentUser ? 'אפשר לשמור את התוכנית בחשבון שלך.' : 'התחבר כדי לשמור תוכניות בחשבון.';
    },
    isConfigured: () => Boolean(client),
    getClient: () => client,
    getCurrentUser: () => currentUser,
    // True once the stored session was checked with Supabase (so the sign-in screen is not flashed at a signed-in owner).
    isSessionChecked: () => sessionChecked,
    getSubscription: () => activeSubscription,
    getPlan: () => activeSubscription?.plan_key || 'free',
    isPro: () => Boolean(activeSubscription && activeSubscription.status === 'active' && (!activeSubscription.current_period_end || new Date(activeSubscription.current_period_end).getTime() > Date.now())),
    async refreshSubscription() { return loadSubscription(); },
    getBusinessProfileCached: () => businessProfile?.user_id === currentUser?.id ? businessProfile : null,
    isIndependentBuild: () => document.getElementById('quickNoBusiness')?.checked === true,
    getGenerationProfileCached(noBusiness = false) {
      const p = this.getBusinessProfileCached();
      return !noBusiness && !this.isIndependentBuild() && p && !p.onboarding_skipped ? p : null;
    },
    async getGenerationProfile(noBusiness = false) {
      if (noBusiness || this.isIndependentBuild()) return null;
      const p = await this.getBusinessProfile();
      return p && !p.onboarding_skipped ? p : null;
    },
    async getBusinessProfile() {
      if (!currentUser) return null;
      if (profileLoadedFor === currentUser.id) return this.getBusinessProfileCached();
      return await loadBusinessProfile();
    },
    async saveBusinessProfile(payload) {
      if (!client || !currentUser) throw new Error('כדי לשמור פרטי עסק צריך להתחבר לחשבון.');
      const fields = ['business_name','industry','description','services','target_audience','service_area','communication_style','preferred_language','website_url','public_phone','whatsapp_phone'];
      const record = { user_id: currentUser.id };
      fields.forEach(key => {
        const value = payload && payload[key] !== undefined ? payload[key] : businessProfile?.[key] || '';
        record[key] = String(value).trim().slice(0, ({ description: 1800, services: 1800, service_area: 240, business_name: 160, industry: 120, public_phone: 40, whatsapp_phone: 40 })[key] || 500);
      });
      // The database accepts only these values, never an empty one (for example when the owner continues without a business).
      if (!['friendly','premium','professional','direct','casual'].includes(record.communication_style)) record.communication_style = 'friendly';
      if (!['auto','he','en'].includes(record.preferred_language)) record.preferred_language = 'auto';
      const safeURL=v=>/^https:\/\/[^\s'"()<>\\]+$/i.test(String(v||''))?String(v).slice(0,2000):'';
      if(payload?.instagram_url!==undefined)record.instagram_url=/^https:\/\/(www\.)?instagram\.com\//.test(String(payload.instagram_url))?String(payload.instagram_url).slice(0,500):'';
      if(payload?.logo_url!==undefined)record.logo_url=safeURL(payload.logo_url);
      if(payload?.image_urls!==undefined)record.image_urls=[...new Set((Array.isArray(payload.image_urls)?payload.image_urls:[]).map(safeURL).filter(Boolean))].slice(0,8);
      if(payload?.onboarding_skipped!==undefined)record.onboarding_skipped=Boolean(payload.onboarding_skipped);
      const { data, error } = await client.from('business_profiles').upsert(record, {onConflict:'user_id'}).select('*').single();
      if (error) throw new Error(error.message || 'לא הצלחתי לשמור את פרטי העסק.');
      if (currentUser?.id !== record.user_id) throw Error('החשבון השתנה במהלך השמירה.');
      businessProfile = data; profileLoadedFor = record.user_id;
      window.dispatchEvent(new CustomEvent('novabuild:business-profile', {detail:{profile:businessProfile}}));
      return businessProfile;
    },
    async saveLegalDetails(details) {
      if (!client || !currentUser) return;
      const owner = currentUser.id;
      const { error } = await client.from('business_profiles').upsert({ user_id: owner, legal_details: details }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
      if (businessProfile?.user_id === owner) businessProfile = { ...businessProfile, legal_details: details };
    },
    async saveWebsiteProject(payload) {
      if (!client) throw new Error('Account service is not configured.');
      if (!currentUser) throw new Error('Sign in to save this website to your account.');
      const record = {
        user_id: currentUser.id,
        name: String(payload.name || 'אתר ללא שם').trim().slice(0, 120) || 'אתר ללא שם',
        site_type: String(payload.siteType || 'Business website').slice(0, 60),
        brief: String(payload.brief || '').slice(0, 1800),
        contact_url: String(payload.contactUrl || '').slice(0, 500),
        settings: payload.settings || {},
        html: String(payload.html || '').slice(0, 500000)
      };
      if (!record.brief || !record.html) throw new Error('צור קודם טיוטת אתר ואז שמור.');
      // Reopened project: update it instead of creating a duplicate (RLS limits this to the owner's rows).
      const id = typeof payload.id === 'string' && /^[0-9a-f-]{36}$/i.test(payload.id) ? payload.id : '';
      const query = id
        ? client.from('website_projects').update({ ...record, updated_at: new Date().toISOString() }).eq('id', id).select('id').single()
        : client.from('website_projects').insert(record).select('id').single();
      const { data, error } = await query;
      if (error) throw new Error(error.message || 'לא הצלחנו לשמור את האתר.');
      return data;
    },
    async listWebsiteProjects() {
      if (!client || !currentUser) return [];
      const { data, error } = await client.from('website_projects').select('id,name,site_type,updated_at,created_at').order('updated_at', { ascending: false }).limit(30);
      if (error) throw new Error(error.message || 'Could not load your websites.');
      return data || [];
    },
    async getWebsiteProject(id) {
      if (!client || !currentUser) throw new Error('צריך להתחבר כדי לפתוח אתר שמור.');
      const { data, error } = await client.from('website_projects').select('id,name,site_type,brief,contact_url,settings,html').eq('id', id).single();
      if (error) throw new Error(error.message || 'Could not open the website.');
      return data;
    },
    async deleteWebsiteProject(id) {
      if (!client || !currentUser) throw new Error('צריך להתחבר.');
      const { error } = await client.from('website_projects').delete().eq('id', id);
      if (error) throw new Error(error.message || 'Could not delete the website.');
    },
    // Ecommerce store administration. All writes use the signed-in Supabase session and RLS.
    async getOrCreateEcommerceStore() {
      if (!client || !currentUser) throw new Error('כדי לנהל חנות צריך להתחבר לחשבון.');
      const { data: existing, error: readError } = await client.from('ecommerce_stores').select('*').eq('owner_id', currentUser.id).limit(1).maybeSingle();
      if (readError) throw new Error(readError.message || 'לא הצלחנו לטעון את החנות.');
      if (existing) return existing;
      const profile = businessProfile || await loadBusinessProfile();
      const name = String(profile?.business_name || 'החנות שלי').trim().slice(0, 160) || 'החנות שלי';
      const slug = 'store-' + currentUser.id.replace(/-/g, '').slice(0, 16).toLowerCase();
      const { data, error } = await client.from('ecommerce_stores').insert({
        owner_id: currentUser.id, slug, name, description: String(profile?.description || '').slice(0, 2000),
        currency: 'ILS', status: 'draft', settings: { shipping_mode: 'manual', return_policy: '' }
      }).select('*').single();
      if (error) {
        // A second tab may have created the store at the same time; reload before reporting failure.
        const { data: raced } = await client.from('ecommerce_stores').select('*').eq('owner_id', currentUser.id).limit(1).maybeSingle();
        if (raced) return raced;
        throw new Error(error.message || 'לא הצלחנו ליצור חנות.');
      }
      return data;
    },
    async updateEcommerceStore(payload) {
      if (!client || !currentUser) throw new Error('צריך להתחבר כדי לשנות את החנות.');
      const current = await this.getOrCreateEcommerceStore();
      const record = {
        name: String(payload.name || current.name).trim().slice(0, 160) || current.name,
        description: String(payload.description ?? current.description ?? '').trim().slice(0, 2000),
        currency: ['ILS','USD','EUR','GBP'].includes(payload.currency) ? payload.currency : current.currency,
        shipping_fee: Number.isFinite(Number(payload.shipping_fee)) && Number(payload.shipping_fee) >= 0 ? Number(payload.shipping_fee) : Number(current.shipping_fee || 0),
        free_shipping_threshold: Number.isFinite(Number(payload.free_shipping_threshold)) && Number(payload.free_shipping_threshold) >= 0 ? Number(payload.free_shipping_threshold) : Number(current.free_shipping_threshold || 0),
        return_policy: String(payload.return_policy ?? current.return_policy ?? '').trim().slice(0,3000),
        status: ['draft','published','paused'].includes(payload.status) ? payload.status : current.status,
        category: ['','jewelry','fashion','food','home','electronics','beauty','sports','pets','kids','auto','special','custom'].includes(payload.category) ? payload.category : (current.category || ''),
        // Storefront design (display only). Unknown keys and values are dropped.
        theme: payload.theme === undefined ? (current.theme || {}) : (() => {
          const t = payload.theme && typeof payload.theme === 'object' ? payload.theme : {}, o = {};
          if (['luxury','minimal','bold','playful','classic','boutique'].includes(t.style)) o.style = t.style;
          if (/^#[0-9a-f]{6}$/i.test(String(t.accent || ''))) o.accent = String(t.accent).toLowerCase();
          if (['serif','sans','rounded'].includes(t.font)) o.font = t.font;
          if (['grid','large'].includes(t.layout)) o.layout = t.layout;
          if (t.recipe && window.NovaBuildDesignSystem) o.recipe = window.NovaBuildDesignSystem.normalize(t.recipe);
          const title = String(t.hero_title || '').trim().slice(0, 120), sub = String(t.hero_subtitle || '').trim().slice(0, 300);
          if (title) o.hero_title = title; if (sub) o.hero_subtitle = sub;
          const hex = v => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : '';
          const https = v => /^https:\/\//i.test(String(v || '')) && String(v).length <= 2000 ? String(v) : '';
          if (['light','dark'].includes(t.mode)) o.mode = t.mode;
          ['bg','surface','text'].forEach(k => { const c = hex(t[k]); if (c) o[k] = c; });
          [['logo_text',40],['logo_sub',40],['announcement',140],['hero_cta',40]].forEach(([k, n]) => { const v = String(t[k] || '').trim().slice(0, n); if (v) o[k] = v; });
          ['logo_url','hero_image'].forEach(k => { const u = https(t[k]); if (u) o[k] = u; });
          return o;
        })(),
        // Home page sections and information pages (public texts). Plain text only; the storefront escapes it.
        content: payload.content === undefined ? (current.content || {}) : (() => {
          const c = payload.content && typeof payload.content === 'object' ? payload.content : {}, o = {};
          [['story_title',120],['story_text',1500],['news_title',120],['news_text',300]].forEach(([k, n]) => { const v = String(c[k] || '').trim().slice(0, n); if (v) o[k] = v; });
          if (/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.\/-]{1,80}$/.test(String(c.instagram || ''))) o.instagram = String(c.instagram);
          const why = (Array.isArray(c.why_us) ? c.why_us : []).map(x => String(x || '').trim().slice(0, 120)).filter(Boolean).slice(0, 8); if (why.length) o.why_us = why;
          const pages = {}; const src = c.pages && typeof c.pages === 'object' ? c.pages : {};
          ['about','shipping','warranty','care','faq','privacy','terms','accessibility','contact'].forEach(k => { const v = String(src[k] || '').trim().slice(0, 8000); if (v) pages[k] = v; });
          if (Object.keys(pages).length) o.pages = pages;
          return o;
        })(),
        // WhatsApp: digits only, Israeli 05x... becomes 9725x...; empty clears it.
        whatsapp: payload.whatsapp === undefined ? (current.whatsapp || '') : (() => { let d = String(payload.whatsapp || '').replace(/\D/g, ''); if (/^0\d{8,9}$/.test(d)) d = '972' + d.slice(1); return /^\d{8,15}$/.test(d) ? d : ''; })(),
        settings: payload.settings && typeof payload.settings === 'object' ? payload.settings : (current.settings || {}),
        updated_at: new Date().toISOString()
      };
      const { data, error } = await client.from('ecommerce_stores').update(record).eq('id', current.id).eq('owner_id', currentUser.id).select('*').single();
      if (error) throw new Error(error.message || 'לא הצלחנו לעדכן את החנות.');
      return data;
    },
    async listEcommerceProducts() {
      const store = await this.getOrCreateEcommerceStore();
      const { data, error } = await client.from('ecommerce_products').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(300);
      if (error) throw new Error(error.message || 'לא הצלחנו לטעון מוצרים.');
      return { store, products: data || [] };
    },
    async saveEcommerceProduct(payload) {
      if (!client || !currentUser) throw new Error('צריך להתחבר כדי לשמור מוצרים.');
      const store = await this.getOrCreateEcommerceStore();
      const name = String(payload.name || '').trim().slice(0,180);
      const price = Number(payload.price);
      const stock = Number(payload.stock);
      if (!name) throw new Error('צריך להזין שם מוצר.');
      if (!Number.isFinite(price) || price < 0) throw new Error('המחיר אינו תקין.');
      if (!Number.isInteger(stock) || stock < 0) throw new Error('המלאי חייב להיות מספר שלם שאינו שלילי.');
      const sku = String(payload.sku || '').trim().slice(0,100);
      const record = {
        store_id: store.id, owner_id: currentUser.id, name,
        description: String(payload.description || '').trim().slice(0,5000),
        category: String(payload.category || '').trim().slice(0,100),
        price, currency: store.currency,
        image_url: /^https:\/\//i.test(String(payload.image_url || '')) ? String(payload.image_url).slice(0,2000) : '',
        sku, stock, variants: Array.isArray(payload.variants) ? payload.variants.slice(0,30).map(v => {
          if (typeof v === 'string') return { name: v.trim().slice(0,100) };
          const o = { name: String(v?.name || '').trim().slice(0,100) };
          const vp = Number(v?.price); if (v?.price !== undefined && v?.price !== '' && Number.isFinite(vp) && vp >= 0) o.price = Math.round(vp * 100) / 100;
          return o;
        }).filter(v => v.name) : [],
        sale_price: (() => { const sp = Number(payload.sale_price); return payload.sale_price === '' || payload.sale_price == null || !Number.isFinite(sp) || sp < 0 ? null : Math.round(sp * 100) / 100; })(),
        brand: String(payload.brand || '').trim().slice(0,120),
        images: (Array.isArray(payload.images) ? payload.images : []).map(u => String(u || '').trim()).filter(u => /^https:\/\//i.test(u) && u.length <= 2000).slice(0,12),
        product_type: ['physical','custom','bundle','preorder','digital'].includes(payload.product_type) ? payload.product_type : 'physical',
        tags: (Array.isArray(payload.tags) ? payload.tags : []).map(t => String(t || '').trim().slice(0, 40)).filter(Boolean).filter((t, i, a) => a.indexOf(t) === i).slice(0, 20),
        attributes: (() => { const a = {}; const src = payload.attributes && typeof payload.attributes === 'object' ? payload.attributes : {};
          Object.entries(src).slice(0,30).forEach(([k, v]) => { const key = String(k).trim().slice(0,60), val = String(v ?? '').trim().slice(0,400); if (key && val) a[key] = val; }); return a; })(),
        is_active: payload.is_active !== false, is_featured: payload.is_featured === true,
        updated_at: new Date().toISOString()
      };
      const id = String(payload.id || '');
      const query = /^[0-9a-f-]{36}$/i.test(id)
        ? client.from('ecommerce_products').update(record).eq('id', id).eq('store_id', store.id).select('*').single()
        : client.from('ecommerce_products').insert(record).select('*').single();
      const { data, error } = await query;
      if (error) throw new Error(error.message || 'לא הצלחנו לשמור את המוצר.');
      return data;
    },
    async deleteEcommerceProduct(id) {
      if (!client || !currentUser) throw new Error('צריך להתחבר.');
      const { error } = await client.from('ecommerce_products').delete().eq('id', id);
      if (error) throw new Error(error.message || 'לא הצלחנו למחוק את המוצר.');
    },
    async syncEcommerceStoreFromWebsite(payload) {
      if (!client || !currentUser) throw new Error('כדי לשמור קטלוג חנות צריך להתחבר לחשבון.');
      let store = await this.getOrCreateEcommerceStore();
      const { data: existing, error: listError } = await client.from('ecommerce_products').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(300);
      if (listError) throw new Error(listError.message || 'לא הצלחנו לבדוק את קטלוג החנות.');
      if ((existing || []).length) return { store, products: existing, created: 0, alreadyConfigured: true };
      store = await this.updateEcommerceStore({
        name: String(payload.name || store.name).slice(0,160),
        description: String(payload.description || store.description || '').slice(0,2000)
      });
      const drafts = (Array.isArray(payload.products) ? payload.products : []).slice(0,8).map((p,index) => ({
        store_id: store.id, owner_id: currentUser.id,
        name: String(p?.name || '').trim().slice(0,180),
        description: ('טיוטת AI — יש לאמת מחיר, תיאור ומלאי לפני הפעלה. ' + String(p?.description || '')).slice(0,5000),
        category: String(p?.category || '').slice(0,100),
        price: typeof p?.price === 'number' && Number.isFinite(p.price) && p.price >= 0 && String(p.currency || store.currency).toUpperCase() === String(store.currency).toUpperCase() ? p.price : 0,
        currency: store.currency, image_url: '', sku: String(p?.sku || ('AI-' + String(index+1).padStart(3,'0'))).slice(0,100),
        stock: 0, variants: [...new Set((Array.isArray(p?.variants) ? p.variants : []).slice(0, 12)
          .filter(v => typeof v === 'string').map(v => v.trim().slice(0, 60)).filter(Boolean))].slice(0, 6).map(name => ({ name })),
        is_active: false, is_featured: p?.featured === true
      })).filter(p => p.name);
      if (!drafts.length) return { store, products: [], created: 0, alreadyConfigured: false };
      const { data, error } = await client.from('ecommerce_products').insert(drafts).select('*');
      if (error) throw new Error(error.message || 'לא הצלחנו לשמור את טיוטות המוצרים.');
      return { store, products: data || [], created: (data || []).length, alreadyConfigured: false };
    },
    async listEcommerceCoupons() {
      const store = await this.getOrCreateEcommerceStore();
      const { data, error } = await client.from('ecommerce_coupons').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(200);
      if (error) throw new Error(error.message || 'לא הצלחנו לטעון קופונים.');
      return data || [];
    },
    async saveEcommerceCoupon(payload) {
      if (!client || !currentUser) throw new Error('צריך להתחבר כדי לנהל קופונים.');
      const store = await this.getOrCreateEcommerceStore();
      const code = String(payload.code || '').trim().toUpperCase();
      const type = payload.discount_type === 'fixed' ? 'fixed' : 'percent';
      const value = Number(payload.discount_value);
      const minimum = Number(payload.minimum_subtotal || 0);
      const maxUses = payload.max_uses === '' || payload.max_uses == null ? null : Number(payload.max_uses);
      if (!/^[A-Z0-9_-]{3,32}$/.test(code)) throw new Error('קוד קופון חייב להכיל 3–32 תווים באנגלית, מספרים, מקף או קו תחתון.');
      if (!Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 100)) throw new Error('ערך ההנחה אינו תקין.');
      if (!Number.isFinite(minimum) || minimum < 0) throw new Error('סכום מינימום אינו תקין.');
      if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) throw new Error('מגבלת שימוש חייבת להיות מספר שלם חיובי.');
      const expires = payload.expires_at ? new Date(payload.expires_at).toISOString() : null;
      const record = { store_id:store.id, owner_id:currentUser.id, code, discount_type:type, discount_value:value, minimum_subtotal:minimum, max_uses:maxUses, expires_at:expires, is_active:payload.is_active !== false, updated_at:new Date().toISOString() };
      const id = String(payload.id || '');
      const query = /^[0-9a-f-]{36}$/i.test(id)
        ? client.from('ecommerce_coupons').update(record).eq('id',id).eq('store_id',store.id).select('*').single()
        : client.from('ecommerce_coupons').insert(record).select('*').single();
      const { data, error } = await query;
      if (error) throw new Error(error.message || 'לא הצלחנו לשמור קופון. ייתכן שהקוד כבר קיים.');
      return data;
    },
    async deleteEcommerceCoupon(id) {
      if (!client || !currentUser) throw new Error('צריך להתחבר.');
      const { error } = await client.from('ecommerce_coupons').delete().eq('id',id);
      if (error) throw new Error(error.message || 'לא הצלחנו למחוק קופון.');
    },
    async listEcommerceOrders() {
      const store = await this.getOrCreateEcommerceStore();
      const { data: orders, error } = await client.from('ecommerce_orders').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw new Error(error.message || 'לא הצלחנו לטעון הזמנות.');
      const ids = (orders || []).map(order => order.id);
      let items = [];
      if (ids.length) {
        const result = await client.from('ecommerce_order_items').select('*').in('order_id', ids).order('created_at', { ascending: true });
        if (result.error) throw new Error(result.error.message || 'לא הצלחנו לטעון פרטי הזמנות.');
        items = result.data || [];
      }
      return { store, orders: orders || [], items };
    },
    async updateEcommerceOrderStatus(id, status) {
      if (!client || !currentUser) throw new Error('צריך להתחבר.');
      if (!['pending','confirmed','processing','shipped','completed','cancelled','refunded'].includes(status)) throw new Error('סטטוס הזמנה לא תקין.');
      const { data, error } = await client.rpc('update_owned_store_order_status', { p_order_id: id, p_status: status });
      if (error) throw new Error(error.message || 'לא הצלחנו לעדכן את ההזמנה.');
      return data;
    },
    async submitEcommerceOrder(slug, customer, items, shipping = 0, note = '') {
      if (!client) throw new Error('שירות החנות אינו מוגדר.');
      const { data, error } = await client.rpc('create_public_store_order', {
        p_store_slug: slug, p_customer: customer, p_items: items, p_shipping: shipping, p_customer_note: note
      });
      if (error) throw new Error(error.message || 'לא הצלחנו לשלוח את ההזמנה.');
      return data;
    },
    async runBusinessAgent(mode, payload) {
      if (!client) throw new Error('שירות החשבון אינו מוגדר.');
      if (!currentUser) throw new Error('כדי להשתמש בסוכני AI צריך ליצור חשבון חינמי או להתחבר. לחץ על „חשבון / התחברות” למעלה.');
      const profile = await this.getGenerationProfile(payload?.noBusiness);
      const { data, error } = await client.functions.invoke('business-agent', { body: { ...payload, mode, businessProfile: profile ? JSON.stringify(profile) : '' } });
      if (error) {
        let message = error.message || 'בקשת הסוכן נכשלה.';
        try {
          const response = error.context;
          if (response && typeof response.json === 'function') {
            const body = await response.json();
            if (typeof body?.error === 'string' && body.error.trim()) message = body.error;
          }
        } catch (_) {}
        throw new Error(message);
      }
      if (!data) throw new Error('הסוכן לא החזיר תשובה תקינה.');
      return data;
    },
    async generateWebsiteWithAI(payload) {
      if (!client) throw new Error('Account service is not configured.');
      if (!currentUser) throw new Error('כדי ליצור אתר באמצעות AI צריך ליצור חשבון חינמי או להתחבר. לחץ על „חשבון / התחברות” למעלה.');
      const profile = await this.getGenerationProfile(payload.noBusiness);
      // AI Design Learning: which project's/client's saved preferences to use (none unless the owner picked one).
      const target = payload.designProjectId ? {} : (window.NovaBuildDesignLearning?.generationTarget?.() || {});
      const body = { ...payload, ...target, businessContext: !payload.noBusiness && profile && !profile.onboarding_skipped ? JSON.stringify(profile) : '' };
      // A long AI request on a phone can lose its connection (Safari: "Load failed"). That is not an AI error:
      // try once more before giving up, so the owner gets the AI site instead of the basic one.
      let { data, error } = await client.functions.invoke('generate-website', { body });
      const networkFail = e => e && (e.name === 'FunctionsFetchError' || /load failed|failed to fetch|failed to send|network/i.test(String(e.message || '')));
      if (networkFail(error)) ({ data, error } = await client.functions.invoke('generate-website', { body }));
      if (error) {
        // Supabase wraps non-2xx Edge Function responses; surface the server's
        // actionable JSON error (for example, a missing Gemini secret) when available.
        let message = error.message || 'AI request failed.';
        try {
          const response = error.context;
          if (response && typeof response.json === 'function') {
            const body = await response.json();
            if (typeof body?.error === 'string' && body.error.trim()) message = body.error;
          }
        } catch (_) {
          // Keep the original Supabase error if the response body isn't JSON/readable.
        }
        throw new Error(message);
      }
      if (!data || !data.website) throw new Error(data?.error || 'The AI service returned an invalid response.');
      return { ...data.website, generationProvider: data.provider || '', generationModel: data.model || '' };
    },
    async generateCreativeWithAI(payload) {
      if (!client) throw new Error('שירות החשבון אינו מוגדר.');
      if (!currentUser) throw new Error('כדי ליצור עיצוב צריך להתחבר לחשבון חינמי או ליצור חשבון.');
      const { data, error } = await client.functions.invoke('generate-creative', { body: payload });
      if (error) {
        let message = error.message || 'לא הצלחנו ליצור את העיצוב.';
        try { const response = error.context; if (response && typeof response.json === 'function') { const body = await response.json(); if (typeof body?.error === 'string' && body.error.trim()) message = body.error; } } catch (_) {}
        throw new Error(message);
      }
      if (!data || typeof data.imageBase64 !== 'string' || !data.imageBase64) throw new Error(data?.error || 'מנוע יצירת התמונות לא החזיר תמונה.');
      return data;
    },
    // Permanently deletes the signed-in account (Edge Function delete-account), then signs out locally.
    async deleteAccount() {
      if (!client || !currentUser) throw new Error('צריך להתחבר כדי למחוק את החשבון.');
      const { data, error } = await client.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
      if (error || !data?.deleted) {
        let message = error?.message || 'המחיקה נכשלה.';
        try { const response = error?.context; if (response && typeof response.json === 'function') { const body = await response.json(); if (typeof body?.error === 'string' && body.error.trim()) message = body.error; } } catch (_) {}
        throw new Error(message);
      }
      try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
      return true;
    },
    // Photographs for an AI-built website (hero / about / ambience). Saved in the user's media folder; returns public URLs.
    async generateSiteImages(payload) {
      if (!client) throw new Error('Account service is not configured.');
      if (!currentUser) throw new Error('כדי ליצור תמונות לאתר צריך להתחבר לחשבון.');
      const { data, error } = await client.functions.invoke('generate-site-images', { body: payload });
      if (error) {
        let message = error.message || 'לא הצלחנו ליצור תמונות לאתר.';
        try { const response = error.context; if (response && typeof response.json === 'function') { const body = await response.json(); if (typeof body?.error === 'string' && body.error.trim()) message = body.error; } } catch (_) {}
        throw new Error(message);
      }
      if (!data || !data.images || typeof data.images !== 'object') throw new Error('לא התקבלו תמונות לאתר.');
      return data;
    },
    // AI image from Cloudflare Workers AI, served by the app's own Worker (/api/ai-image). Used when the Supabase
    // image functions could not make a picture. Returns { imageBase64, mimeType }.
    async imageViaWorker(prompt) {
      if (!client || !currentUser) throw new Error('צריך להתחבר לחשבון.');
      const { data } = await client.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) throw new Error('צריך להתחבר לחשבון.');
      const r = await fetch('/api/ai-image', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ prompt: String(prompt || '') }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.imageBase64) throw new Error(body.error || 'מנוע התמונות לא זמין כרגע.');
      return body;
    },
    // Saves a base64 image in the user's own media folder and returns its public URL (used for website photos).
    async saveImageToMedia(base64, mimeType, name) {
      if (!client || !currentUser) throw new Error('צריך להתחבר לחשבון.');
      const bin = atob(base64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      const path = currentUser.id + '/site-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '-' + String(name || 'img').replace(/[^a-z0-9-]/gi, '') + '.' + ext;
      const { error } = await client.storage.from('media').upload(path, new Blob([bytes], { type: mimeType || 'image/jpeg' }), { contentType: mimeType || 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (error) throw new Error(error.message || 'שמירת התמונה נכשלה.');
      return client.storage.from('media').getPublicUrl(path).data.publicUrl;
    }
  };
  if (window.supabase?.createClient && config.supabaseUrl && config.supabaseAnonKey &&
      /^https:\/\/[^/]+\.supabase\.co$/.test(config.supabaseUrl) &&
      !/YOUR_SUPABASE|PASTE_|REPLACE_ME/i.test(config.supabaseAnonKey)) {
    client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}
    });
    setMessage(''); // replaces the "Checking backend configuration…" placeholder
    client.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      if (event === 'PASSWORD_RECOVERY') {
        passwordRecoveryMode = true;
        // Opened from the reset email: take the owner straight to "choose a new password" (not the home page).
        setTimeout(() => {
          document.querySelector('.nav-item[data-view="account"]')?.click();
          recoveryForm?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setMessage('בחר סיסמה חדשה ולחץ שמירה.');
          setTimeout(() => newPassword?.focus(), 400);
        }, 900);
      }
      if (event === 'PASSWORD_UPDATED') passwordRecoveryMode = false;
      if (!currentUser) { businessProfile = null; profileLoadedFor = null; activeSubscription = null; if(document.getElementById('quickNoBusiness'))document.getElementById('quickNoBusiness').checked=false; }
      else Promise.all([loadBusinessProfile(), loadSubscription()]).catch(error => setMessage(error.message || 'Could not load account data.', true));
      refreshControls();
    });
  } else setMessage('שירות החשבונות לא זמין כרגע. נסה לרענן את העמוד.');
  loadSession();
})();
