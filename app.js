const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
function showView(name) {
  const target = document.getElementById('view-' + name);
  if (!target) return;
  $$('.view').forEach(view => view.classList.toggle('active', view === target));
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === name));
  const activeButton = $('.nav-item[data-view="' + name + '"]');
  $('#crumb').textContent = activeButton ? [...activeButton.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().replace(/\s+/g, ' ') : name;
  $('#sidebar').classList.remove('open');
  window.scrollTo({top: 0, behavior: 'smooth'});
}
$$('[data-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-pro-feature]');
  if (!trigger || window.NovaBuildAuth?.isPro?.()) return;
  event.preventDefault();
  event.stopPropagation();
  showView('pricing');
  const status = $('#proInterestStatus');
  if (status) status.textContent = 'הפעולה הזו מיועדת ל־Pro. חבילת Pro והחיוב עדיין בהכנה; לא יתבצע חיוב עד שהסליקה תחובר ותופעל.';
}, true);
$('#menuToggle').addEventListener('click', () => {
  const isOpen = $('#sidebar').classList.toggle('open');
  $('#menuToggle').setAttribute('aria-expanded', String(isOpen));
  $('#menuToggle').setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
});
// Close the mobile drawer. On phones the bottom tab bar's "עוד" opens it and the topbar hamburger is hidden,
// so the drawer must also close by tapping the dimmed backdrop or the ✕ inside it (not only by picking an item).
function closeSidebar() {
  $('#sidebar').classList.remove('open');
  const toggle = $('#menuToggle');
  if (toggle) { toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open navigation'); }
}
$('#navScrim')?.addEventListener('click', closeSidebar);
$('#sidebarClose')?.addEventListener('click', closeSidebar);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && $('#sidebar').classList.contains('open')) {
    $('#sidebar').classList.remove('open');
    $('#menuToggle').setAttribute('aria-expanded', 'false');
    $('#menuToggle').setAttribute('aria-label', 'Open navigation');
    $('#menuToggle').focus();
  }
});

$('#quickPrompt').addEventListener('submit', event => {
  event.preventDefault();
  const prompt = $('#quickPromptText').value.trim();
  if (!prompt) {
    window.NovaBuildAssistant?.open();
    document.getElementById('nb-help-input')?.focus();
    return;
  }

  // Turn clear website-building requests into an actual builder workflow instead of leaving them in chat.
  const wantsWebsite = /(?:\bwebsite\b|\bweb site\b|\blanding page\b|\bonline store\b|\bwebsite builder\b|\bshop\b|\bstore\b|\bshopify\b|\be-?commerce\b|\bjewelry store\b|\bjewellery store\b|אתר|דף נחיתה|חנות|תכשיט|איקומרס|אי-?קומרס|בנה לי אתר|לבנות אתר)/i.test(prompt);
  if (wantsWebsite) {
    const briefField = $('#siteBrief');
    if (briefField) briefField.value = prompt;
    const storeRequest = /(?:\bonline store\b|\bshop\b|\bstore\b|\bshopify\b|\be-?commerce\b|\bjewelry\b|\bjewellery\b|חנות|תכשיט|מוצר|איקומרס|אי-?קומרס)/i.test(prompt);
    if (storeRequest && $('#siteType')) { const storeOption = [...$('#siteType').options].find(o => o.value === 'Online store' || /online store|חנות אונליין/i.test(o.textContent)); if (storeOption) $('#siteType').value = storeOption.value; }
    showView('builder');
    $('#quickPromptText').value = '';
    const status = $('#aiWebsiteStatus');
    if (status) status.textContent = 'העברתי את הבקשה לבונה האתרים. מתחיל להכין טיוטה באמצעות AI…';
    const makeButton = $('#makeAIWebsite');
    if (makeButton) makeButton.click();
    return;
  }

  window.NovaBuildAssistant?.open();
  window.NovaBuildAssistant?.ask(prompt);
  $('#quickPromptText').value = '';
});

function renderOutput(id, heading, body) {
  const output = document.getElementById(id);
  output.replaceChildren();
  const title = document.createElement('h3');
  title.textContent = heading;
  const paragraph = document.createElement('p');
  paragraph.textContent = body;
  output.append(title, paragraph);
  output.classList.remove('hidden');
}


const businessProfileFields = {
  business_name: 'profileBusinessName', industry: 'profileIndustry', description: 'profileDescription',
  services: 'profileServices', target_audience: 'profileAudience', service_area: 'profileArea',
  communication_style: 'profileTone', preferred_language: 'profileLanguage', website_url: 'profileWebsite',
  public_phone: 'profilePublicPhone', whatsapp_phone: 'profileWhatsapp', instagram_url:'profileInstagram', logo_url:'profileLogo'
};
function fillBusinessProfile(profile) {
  if (!profile) return;
  if ($('#profileImages')) $('#profileImages').value=(Array.isArray(profile.image_urls)?profile.image_urls:[]).join('\n');
  Object.entries(businessProfileFields).forEach(([key,id]) => {
    const field = document.getElementById(id);
    if (field && profile[key] !== undefined && document.activeElement !== field) field.value = profile[key] || '';
  });


}
// Give-once: when the owner types business details on ANY screen (builder, store, promote),
// quietly save them into the central profile — but only fields that are still empty, never
// overwriting what they set on purpose. Every other screen then prefills from it (via the
// novabuild:business-profile event saveBusinessProfile dispatches), so they are not asked again.
window.NovaBackfillProfile = async function (candidate) {
  try {
    const auth = window.NovaBuildAuth;
    if (!auth?.getCurrentUser?.() || !auth.saveBusinessProfile || auth.isIndependentBuild?.()) return false;
    const before = auth.getCurrentUser().id;
    const current = (await auth.getBusinessProfile?.()) || {};
    if (auth.getCurrentUser?.()?.id !== before) return false; // account switched mid-load — never cross accounts
    const limits = { business_name: 160, industry: 120, description: 1800, services: 1800, target_audience: 500, service_area: 240 };
    const patch = {};
    for (const [key, raw] of Object.entries(candidate || {})) {
      if (!(key in limits)) continue;
      const val = String(raw || '').trim();
      if (val.length >= 2 && !String(current[key] || '').trim()) patch[key] = val.slice(0, limits[key]);
    }
    if (!Object.keys(patch).length) return false; // nothing missing — do not touch the profile
    if (patch.business_name && current.onboarding_skipped) patch.onboarding_skipped = false;
    await auth.saveBusinessProfile(patch);
    if (auth.getCurrentUser?.()?.id !== before) return false;
    novaToast(patch.business_name ? 'שמרנו את פרטי העסק לפרופיל — לא תצטרך להקליד שוב 🎯' : 'השלמנו פרטי עסק לפרופיל — ימולאו אוטומטית בכל מקום.');
    return true;
  } catch (_) { return false; }
};
// Small, self-contained confirmation toast (no dependency on any view). Text only.
function novaToast(message) {
  try {
    let box = document.getElementById('novaToast');
    if (!box) { box = document.createElement('div'); box.id = 'novaToast'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    box.textContent = message; box.classList.add('show');
    clearTimeout(novaToast._t); novaToast._t = setTimeout(() => box.classList.remove('show'), 4200);
  } catch (_) {}
}
// Contact settings live in the owner's database/project; never inherit a different account's local browser data.
// Live check under the WhatsApp fields: shows where inquiries will go and lets the owner test the button.
function updateWaPreview() {
  const box = document.getElementById('waPreview'); if (!box) return;
  const en = (document.documentElement.lang || '').startsWith('en');
  const raw = document.getElementById('siteWhatsapp')?.value.trim() || '';
  const num = whatsappDigits(raw);
  const msg = document.getElementById('siteWaMessage')?.value.trim() || (en ? "Hi, I'm interested in " : 'היי, אני מתעניין ב') + (document.getElementById('siteName')?.value.trim() || '');
  box.replaceChildren();
  const line = (text, cls) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; box.append(p); };
  if (!raw) return line(en ? 'Add your WhatsApp number so customers can message you straight from the website.' : 'הוסף מספר וואטסאפ כדי שלקוחות יוכלו לכתוב לך ישירות מהאתר.', 'wa-hint');
  if (!num) return line(en ? 'This does not look like a phone number. Example: 050-1234567' : 'זה לא נראה כמו מספר טלפון. דוגמה: 050-1234567', 'wa-bad');
  line(en ? '✓ Inquiries will go to ' : '✓ הפניות יגיעו למספר ', 'wa-ok');
  const bdi = document.createElement('bdi'); bdi.dir = 'ltr'; bdi.textContent = '+' + num; box.lastChild.append(bdi);
  const a = document.createElement('a'); a.className = 'wa-test'; a.target = '_blank'; a.rel = 'noopener';
  a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(msg);
  a.textContent = en ? 'Test the button (opens WhatsApp)' : 'בדוק את הכפתור (נפתח וואטסאפ)';
  box.append(a);
}
['siteWhatsapp', 'siteWaMessage', 'siteName'].forEach(id => document.getElementById(id)?.addEventListener('input', updateWaPreview));
setTimeout(updateWaPreview, 0);
// International WhatsApp digits from what the owner typed (Israeli 05x → 9725x). '' when it is not a phone number.
// Instagram handle typed into the brief or contact text ("instagram.com/x", "אינסטגרם: @x", "IG @x"); '' if none.
function findInstagram(textValue) {
  const s = String(textValue || '');
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i) || s.match(/(?:אינסטגרם|אינסטה|instagram|insta|\bIG\b)[^@\n]{0,20}@([A-Za-z0-9._]{1,30})/i);
  return m ? m[1] : '';
}
function whatsappDigits(value) {
  const digits = String(value || '').replace(/[\s().-]/g, '').replace(/^\+/, '');
  if (!/^\d{9,15}$/.test(digits)) return '';
  return digits.replace(/^0(?=5\d{8}$)/, '972').replace(/^0(?=[2-9]\d{7}$)/, '972');
}
window.addEventListener('novabuild:business-profile', event => fillBusinessProfile(event.detail?.profile));
window.addEventListener('novabuild:auth-state',event=>{if(!event.detail?.signedIn){for(const id of Object.values(businessProfileFields))if($('#'+id))$('#'+id).value='';if($('#profileImages'))$('#profileImages').value='';for(const id of ['siteContact','siteWhatsapp','siteInstagram','siteImage','siteImageAbout','siteImageAmbience','siteImageService1','siteImageService2','siteImageService3','siteImageService1For','siteImageService2For','siteImageService3For','siteGallery'])if($('#'+id))$('#'+id).value='';}});
$('#businessProfileForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#saveBusinessProfile'), status = $('#businessProfileStatus');
  const payload = {};
  Object.entries(businessProfileFields).forEach(([key,id]) => { payload[key] = $('#' + id)?.value.trim() || ''; });
  payload.image_urls=($('#profileImages')?.value||'').split('\n').map(s=>s.trim()).filter(Boolean);payload.onboarding_skipped=false;
  if (!window.NovaBuildAuth?.saveBusinessProfile) { status.textContent = 'שירות החשבון עדיין נטען. רענן את העמוד ונסה שוב.'; return; }
  button.disabled = true; status.textContent = 'שומר את פרופיל העסק…';
  try {
    const profile = await window.NovaBuildAuth.saveBusinessProfile(payload);
    fillBusinessProfile(profile);
    status.textContent = 'פרטי העסק נשמרו. הסוכנים ישתמשו בהם במשימות הבאות.';
  } catch (error) {
    status.textContent = error?.message || 'לא הצלחתי לשמור את פרטי העסק.';
  } finally { button.disabled = false; }
});

let generatedSiteHtml = '';
let generatedSiteDesign = null;
const autofilledProfileFields=new Map();
$('#siteNoBusiness')?.addEventListener('change', e=>{if(e.target.checked){for(const [id,v] of autofilledProfileFields){const field=$('#'+id);if(field?.value===v)field.value='';}autofilledProfileFields.clear();if(generatedSiteDesign)delete generatedSiteDesign.logoUrl;}});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

// Turn what the owner typed into a working link: website, email, phone or WhatsApp. Anything else scrolls to the contact section.
function contactLink(value) {
  const v = String(value || '').trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(v)) return v;
  if (/^[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}$/i.test(v)) return 'mailto:' + v;
  const digits = v.replace(/[\s().-]/g, '');
  if (/^\+?\d{9,15}$/.test(digits)) {
    const intl = digits.replace(/^\+/, '').replace(/^0(?=5\d{8}$)/, '972');
    return /^9725\d{8}$/.test(intl) ? 'https://wa.me/' + intl : 'tel:' + digits;
  }
  return '#contact';
}
// Phone / email the owner gave (in the contact field, or written inside the business description).
function findContact(...texts) {
  const all = texts.map(t => String(t || '')).join(' ');
  const email = (all.match(/[^\s@"'<>,;]+@[^\s@"'<>,;]+\.[a-z]{2,}/i) || [''])[0];
  const phone = (all.match(/(?:\+972[\s-]?|0)(?:[2-9])(?:[\s-]?\d){7,8}/) || [''])[0].trim();
  return { phone, email };
}
// Visible contact details for the customer's site: real numbers and buttons, not just a scroll link.
function contactDetailsHtml(contactValue, brief, isHe) {
  const own = String(contactValue || '').trim();
  const found = findContact(own, brief);
  const items = [];
  const digits = found.phone.replace(/[^\d+]/g, '');
  if (digits) {
    const wa = contactLink(found.phone);
    if (wa.startsWith('https://wa.me/')) items.push(['WhatsApp', found.phone, wa]);
    items.push([isHe ? 'טלפון' : 'Phone', found.phone, 'tel:' + digits]);
  }
  if (found.email) items.push([isHe ? 'מייל' : 'Email', found.email, 'mailto:' + found.email]);
  if (/^https?:\/\//i.test(own)) items.push([isHe ? 'אתר' : 'Website', own.replace(/^https?:\/\//i, '').replace(/\/$/, '').slice(0, 40), own]);
  if (!items.length) return '';
  return '<ul class="contact-details">' + items.map(([label, value, href]) =>
    '<li><span>' + escapeHtml(label) + '</span><a href="' + escapeHtml(href) + '"' + (href.startsWith('http') ? ' target="_blank" rel="noopener"' : '') + ' dir="ltr">' + escapeHtml(value) + '</a></li>').join('') + '</ul>';
}
function buildStarterWebsite(name, type, brief, contactUrl, headline, buttonText, accent, sectionEdits, contactHeading, contactCopy) {
  const isHebrew = /[\u0590-\u05FF]/.test([name, brief, headline, contactHeading].join(' '));
  const safeName = escapeHtml(name);
  const safeBrief = escapeHtml(brief);
  const safeAccent = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#6d5dfc';
  const reachValue = String(contactUrl || '').trim() || (() => { const f = findContact(brief); return f.phone || f.email; })();
  const safeContact = contactLink(reachValue);
  const detailsHtml = contactDetailsHtml(reachValue, brief, isHebrew).replace('class="contact-details"', 'class="contact-details" style="justify-content:center"');
  const contactHref = escapeHtml(safeContact);
  const description = safeBrief.length > 210 ? safeBrief.slice(0, 207) + '…' : safeBrief;
  const copy = isHebrew ? {
    lang:'he', dir:'rtl', siteType:({'Online store':'חנות אונליין','Portfolio':'תיק עבודות','Landing page':'דף נחיתה','Web application':'אפליקציית Web'})[type] || 'אתר עסקי',
    headline:'אתר מקצועי שמקדם את העסק שלך', button:'דברו איתנו',
    labels:type==='Online store'?['המוצרים שלנו','למה לקנות אצלנו','יצירת קשר']:type==='Portfolio'?['עבודות נבחרות','מה אני מציע','יצירת קשר']:['השירותים שלנו','למה לבחור בנו','יצירת קשר'],
    cards:type==='Online store'?[['מוצרים שנבחרו בקפידה','מוצרים איכותיים שנבחרו כדי לתת לכם חוויית קנייה טובה.'],['שירות אישי','נשמח לעזור לכם למצוא בדיוק את מה שאתם צריכים.'],['קנייה בראש שקט','צרו קשר לקבלת פרטים והמלצה אישית.']]:type==='Portfolio'?[['חשיבה יצירתית','רעיונות ברורים ועיצוב שמתאים למטרות שלכם.'],['תשומת לב לפרטים','עבודה מדויקת משלב הרעיון ועד לתוצאה הסופית.'],['עובדים ביחד','הצרכים והמטרות שלכם מובילים כל החלטה.']]:[['שירות אישי','פתרונות שמותאמים לצרכים ולמטרות שלכם.'],['איכות לפני הכול','עבודה מקצועית, תקשורת ברורה ותשומת לב לפרטים.'],['מתחילים בקלות','ספרו לנו מה אתם צריכים ונעזור לכם להתקדם.']],
    intro:'פתרונות מקצועיים, יחס אישי ותהליך ברור מהצעד הראשון.',
    contactEyebrow:'הצעד הבא מתחיל כאן', contactHeading:'בואו נדבר', contactText:'יש לכם שאלה או רעיון? נשמח לשמוע מכם.',
    talk:'דברו איתנו', contact:'יצירת קשר', rights:'כל הזכויות שמורות'
  } : {
    lang:'en', dir:'ltr', siteType:type,
    headline:'A better website for your next big step', button:'Let’s talk',
    labels:type==='Online store'?['Featured products','Why shop with us','Get in touch']:type==='Portfolio'?['Selected work','What I do','Contact']:['Our services','Why choose us','Get in touch'],
    cards:type==='Online store'?[['Thoughtfully selected','Quality products chosen to make your experience better.'],['Personal service','Friendly help to find what works best for you.'],['Shop with confidence','Contact us for details and tailored recommendations.']]:type==='Portfolio'?[['Creative direction','Clear ideas and thoughtful design shaped around your goals.'],['Craft & detail','A careful process from first concept to final delivery.'],['Made together','Your goals guide every decision along the way.']]:[['Personal service','Solutions shaped around your goals, needs, and customers.'],['Quality first','A thoughtful approach, clear communication, and attention to detail.'],['Simple next steps','Get in touch to discuss what you need and how to get started.']],
    intro:'Professional service, thoughtful details, and a clear path forward.',
    contactEyebrow:'YOUR NEXT STEP', contactHeading:'Let’s make it happen', contactText:'Have a question or an idea? We’d love to hear from you.',
    talk:'Let’s talk', contact:'Contact', rights:'All rights reserved'
  };
  const safeHeadline = escapeHtml(headline || copy.headline);
  const safeButton = escapeHtml(buttonText || copy.button);
  const safeContactHeading = escapeHtml(contactHeading || copy.contactHeading);
  const safeContactCopy = escapeHtml(contactCopy || copy.contactText);
  const editedCards = copy.cards.map((card,index)=>({
    title:(sectionEdits[index]&&sectionEdits[index].title.trim())||card[0],
    text:(sectionEdits[index]&&sectionEdits[index].text.trim())||card[1]
  }));
  const cardMarkup = editedCards.map((card,index)=>'<article class="card"><span class="number">0'+(index+1)+'</span><h3>'+escapeHtml(card.title)+'</h3><p>'+escapeHtml(card.text)+'</p></article>').join('');
  const pageTitle = escapeHtml(name) + (isHebrew ? ' | האתר הרשמי' : ' | Official website');
  return '<!doctype html>\n<html lang="'+copy.lang+'" dir="'+copy.dir+'">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="description" content="'+escapeHtml(description)+'">\n<meta name="theme-color" content="'+safeAccent+'">\n<title>'+pageTitle+'</title>\n<style>\n:root{color-scheme:light;--ink:#172033;--muted:#667085;--accent:'+safeAccent+';--paper:#f7f8fc;--line:#e6e9f2}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:24px}body{margin:0;font-family:Arial,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);background:var(--paper);line-height:1.75}a{color:inherit}.nav{min-height:76px;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:14px max(6vw,22px);background:#ffffffed;border-bottom:1px solid var(--line);position:relative}.brand{font-weight:850;font-size:20px;letter-spacing:-.6px;text-decoration:none}.nav .nav-link{text-decoration:none;color:var(--muted);font-size:14px;font-weight:650}.nav .cta,.hero .cta{background:var(--accent);color:#fff;padding:12px 20px;border-radius:999px;box-shadow:0 8px 22px color-mix(in srgb,var(--accent),transparent 78%)}.cta{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;font-weight:750;transition:transform .18s,box-shadow .18s}.cta:hover{transform:translateY(-2px);box-shadow:0 12px 28px #17203322}.hero{padding:clamp(68px,10vw,116px) max(8vw,24px) 96px;background:radial-gradient(ellipse at 85% 8%,color-mix(in srgb,var(--accent),white 82%) 0,transparent 36%),linear-gradient(135deg,#fff,#f2f4fc);text-align:center}.hero .eyebrow{display:inline-flex;padding:6px 12px;border-radius:999px;background:color-mix(in srgb,var(--accent),white 91%);color:var(--accent);font-size:12px;font-weight:800}.hero h1{font-size:clamp(36px,6.5vw,72px);letter-spacing:-1.8px;line-height:1.12;max-width:960px;margin:22px auto 18px}.hero p{max-width:700px;margin:0 auto 30px;color:var(--muted);font-size:clamp(16px,2vw,19px);overflow-wrap:anywhere}.section{padding:76px max(8vw,24px)}.section h2{text-align:center;font-size:clamp(28px,4vw,42px);letter-spacing:-1px;margin:0 0 12px}.intro{text-align:center;max-width:650px;margin:0 auto 38px;color:var(--muted)}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;max-width:1120px;margin:auto}.card{background:#fff;border:1px solid var(--line);border-radius:20px;padding:28px;box-shadow:0 12px 34px #18244b08;transition:transform .18s,border-color .18s}.card:hover{transform:translateY(-3px);border-color:color-mix(in srgb,var(--accent),white 45%)}.number{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:14px;background:color-mix(in srgb,var(--accent),white 90%);color:var(--accent);font-weight:850}.card h3{margin:18px 0 8px;font-size:19px}.card p{color:var(--muted);margin:0}.contact{background:#171d32;color:#fff;text-align:center;padding:74px 24px}.contact .eyebrow{color:#c9c2ff;font-size:12px;font-weight:800;letter-spacing:1px}.contact h2{font-size:clamp(28px,4vw,42px);margin:12px 0}.contact p{color:#c2c8d8;margin:0 auto 24px;max-width:620px}.contact .cta{background:#fff;color:#242341;padding:13px 22px}.contact-details{list-style:none;margin:0 auto 24px;padding:0;display:flex;flex-wrap:wrap;gap:10px;max-width:620px}.contact-details li{display:flex;flex-direction:column;gap:3px;min-width:150px;padding:12px 16px;border:1px solid #ffffff2e;border-radius:14px;background:#ffffff0f}.contact-details span{font-size:10px;letter-spacing:1.5px;color:#ffffff99}.contact-details a{color:#fff;font-weight:700;text-decoration:none}.footer{text-align:center;padding:24px;color:#858ca0;font-size:12px}@media(max-width:700px){.nav{min-height:65px;padding:12px 20px}.nav .nav-link{display:none}.hero{padding-top:72px;padding-bottom:72px}.hero h1{letter-spacing:-.8px}.hero p{font-size:16px}.cards{grid-template-columns:1fr}.section{padding:58px 22px}.card{padding:23px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{transition:none!important}}\n</style>\n</head>\n<body>\n<header class="nav"><a class="brand" href="#top">'+safeName+'</a><a class="nav-link" href="#services">'+copy.labels[0]+'</a><a class="cta" href="'+contactHref+'">'+copy.talk+'</a></header>\n<main id="top"><section class="hero"><div class="eyebrow">'+copy.siteType+'</div><h1>'+safeHeadline+'</h1><p>'+safeBrief+'</p><a class="cta" href="'+contactHref+'">'+safeButton+' ↗</a></section>\n<section class="section" id="services"><h2>'+copy.labels[0]+'</h2><p class="intro">'+copy.intro+'</p><div class="cards">'+cardMarkup+'</div></section>\n<section class="contact" id="contact"><div class="eyebrow">'+copy.contactEyebrow+'</div><h2>'+safeContactHeading+'</h2><p>'+safeContactCopy+'</p>'+detailsHtml+'<a class="cta" href="'+contactHref+'">'+copy.contact+' '+safeName+'</a></section></main>\n<footer class="footer">© '+new Date().getFullYear()+' '+safeName+' · '+copy.rights+'</footer>\n</body>\n</html>';
}

function buildPremiumBusinessWebsite(name, type, brief, contactUrl, headline, buttonText, accent, sectionEdits, contactHeading, contactCopy, ai = null) {
  const isHebrew = /[\u0590-\u05FF]/.test([name, brief, headline, contactHeading].join(' '));
  const lang = isHebrew ? 'he' : 'en';
  const dir = isHebrew ? 'rtl' : 'ltr';
  const t = (he,en) => isHebrew ? he : en;
  const esc = escapeHtml;
  const text = (value, fallback) => String(value || fallback || '').trim();
  const palettes = {
    midnight: {paper:'#f4f3ef',surface:'#fff',ink:'#142533',muted:'#687782',accent:'#b9925c',dark:'#102332',soft:'#e8e3d9'},
    atelier: {paper:'#f2eee7',surface:'#fffdfa',ink:'#272622',muted:'#77736c',accent:'#98744f',dark:'#25241f',soft:'#e8dfd2'},
    blueprint: {paper:'#f3f7fb',surface:'#fff',ink:'#142a42',muted:'#64778a',accent:'#2b689b',dark:'#102a45',soft:'#e3edf5'},
    forest: {paper:'#f1f3ed',surface:'#fff',ink:'#203127',muted:'#6c786f',accent:'#637d68',dark:'#1d3127',soft:'#e1e9de'},
    graphite: {paper:'#f2f2f1',surface:'#fff',ink:'#202326',muted:'#71777b',accent:'#697f8d',dark:'#20282d',soft:'#e5e8e8'}
  };
  const palette = palettes[ai?.palette] || palettes.atelier;
  const preferredStyle = document.getElementById('siteStyle')?.value;
  const choices = ['luxury','editorial','minimal','corporate','architectural'];
  const designStyle = choices.includes(preferredStyle) ? preferredStyle : choices.includes(ai?.designStyle) ? ai.designStyle : 'editorial';
  const layout = ['split','centered','editorial'].includes(ai?.layout) ? ai.layout : 'split';
  const safeName = esc(text(name,t('העסק שלך','Your Business')));
  const safeType = esc(text(type,t('עסק מקצועי','Professional business')));
  const safeHeadline = esc(text(ai?.headline,headline || t('פתרונות מקצועיים שמקדמים את העסק שלך','Professional solutions that move your business forward')));
  const safeSubheadline = esc(text(ai?.subheadline,brief));
  const safeEyebrow = esc(text(ai?.eyebrow,t('פתרונות עסקיים בהתאמה אישית','Business solutions, thoughtfully tailored')));
  const safeButton = esc(text(ai?.buttonText,buttonText || t('קובעים שיחת היכרות','Book an introduction')));
  const safeContactHeading = esc(text(ai?.contactHeading,contactHeading || t('בואו נדבר על הצעד הבא','Let’s discuss your next step')));
  const safeContactCopy = esc(text(ai?.contactText,contactCopy || brief));
  const reachValue = String(contactUrl || '').trim() || (() => { const f = findContact(brief); return f.phone || f.email; })();
  const contact = contactLink(reachValue);
  const detailsHtml = contactDetailsHtml(reachValue, brief, lang === 'he');
  const contactHref = esc(contact);
  const TH = window.NovaBuildThemes || null;
  const themeKey = TH ? TH.resolve({ name, type, brief, ai, choice: document.getElementById('siteTheme')?.value }) : '';
  const themeCss = TH ? TH.css(themeKey) : '';
  const heroImg = TH ? TH.safeImage(document.getElementById('siteImage')?.value) : '';
  const stickyCta = '<a class="sticky-cta" href="'+contactHref+'">'+safeButton+'</a>';
  const waDigits = whatsappDigits(document.getElementById('siteWhatsapp')?.value) || (contact.startsWith('https://wa.me/') ? contact.slice(14) : '');
  const waText = document.getElementById('siteWaMessage')?.value.trim() || t('היי, אני מתעניין ב','Hi, I am interested in ') + text(name,'');
  const waBtn = waDigits ? '<a class="wa-float" href="'+esc('https://wa.me/'+waDigits+'?text='+encodeURIComponent(waText))+'" target="_blank" rel="noopener" aria-label="WhatsApp">WA</a>' : '';
  const services = Array.isArray(ai?.sections) && ai.sections.length >= 3 ? ai.sections.slice(0,3) : [];
  const cards = [0,1,2].map(i => ({
    title: sectionEdits?.[i]?.title?.trim() || services[i]?.title || [t('תכנון מדויק','Clear strategy'),t('ביצוע מקצועי','Professional delivery'),t('ליווי אישי','Personal guidance')][i],
    text: sectionEdits?.[i]?.text?.trim() || services[i]?.text || [t('ספרו לנו מה אתם צריכים, ונציע את הדרך המתאימה.','Tell us what you need and we will suggest the right option.'),t('הפרטים, המועד והמחיר נקבעים ישירות מול העסק.','Details, timing and price are agreed directly with the business.'),t('יש שאלה? אפשר לפנות אלינו לפני שמחליטים.','Have a question? Contact us before you decide.')][i]
  }));
  const benefits = Array.isArray(ai?.benefits) && ai.benefits.length >= 3 ? ai.benefits.slice(0,3) : [
    {title:t('פנייה ישירה','Direct contact'),text:t('מדברים ישירות עם העסק, בטלפון או בהודעה.','Talk to the business directly, by phone or message.')},
    {title:t('התאמה לצורך','Fitted to your need'),text:t('מספרים מה חשוב לכם, והעסק מציע פתרון מתאים.','Say what matters to you and the business suggests a suitable option.')},
    {title:t('סיכום ברור','Clear agreement'),text:t('מסכמים את הפרטים לפני שמתחילים.','Agree the details before starting.')}
  ];
  const faqs = Array.isArray(ai?.faqs) && ai.faqs.length >= 4 ? ai.faqs.slice(0,4) : [
    {question:t('מה כולל השירות?','What does the service include?'),answer:t('היקף השירות יוגדר בהתאם לצורך ולפרטים שיסוכמו מראש.','The scope will be defined based on your needs and the details agreed in advance.')},
    {question:t('איך מתחילים?','How do we get started?'),answer:t('פנו לעסק דרך פרטי הקשר כדי לתאם שיחה ולהבין את הצורך.','Contact the business to arrange a conversation and clarify your needs.')},
    {question:t('האם אפשר לקבל פתרון מותאם?','Can I get a tailored solution?'),answer:t('כן. הפתרון יותאם לאחר בירור הצרכים והיקף העבודה.','Yes. The solution will be tailored after clarifying your needs and project scope.')},
    {question:t('איך מקבלים הצעת מחיר?','How can I get a quote?'),answer:t('אפשר ליצור קשר ולמסור פרטים כדי לקבל הצעה מתאימה.','Get in touch and share the details to receive a suitable proposal.')}
  ];
  const steps = Array.isArray(ai?.processSteps) && ai.processSteps.length >= 3 ? ai.processSteps.slice(0,3) : [
    {title:t('מגדירים מטרה','Define the goal'),text:t('מחדדים את הצורך ואת התוצאה הרצויה.','Clarify the need and desired outcome.')},
    {title:t('בונים פתרון','Build the solution'),text:t('מתכננים ומבצעים תהליך מסודר.','Plan and deliver a clear process.')},
    {title:t('מתקדמים יחד','Move forward'),text:t('בודקים, משפרים וממשיכים לשלב הבא.','Review, improve and move to the next stage.')}
  ];
  const cardsHtml = cards.map((item,i)=>'<article class="service-card"><span class="index">0'+(i+1)+'</span><h3>'+esc(item.title)+'</h3><p>'+esc(item.text)+'</p></article>').join('');
  const marqueeHtml = cards.map(c=>'<span>'+esc(c.title)+'</span>').join('<i>◆</i>');
  const badgeList = Array.isArray(ai?.badges) && ai.badges.length === 3 ? ai.badges : benefits.slice(0,3).map(b=>b.title);
  const chipsHtml = badgeList.map(b=>'<span class="float-chip">'+esc(b)+'</span>').join('');
  const hl = Array.isArray(ai?.highlights) && ai.highlights.length === 4 ? ai.highlights : [];
  const highlightsHtml = hl.length ? '<section class="section highlights" aria-label="'+esc(t('נקודות עיקריות','Key points'))+'"><div class="highlight-grid">'+hl.map((h,i)=>'<div class="highlight"><b>0'+(i+1)+'</b><h3>'+esc(h.title)+'</h3><p>'+esc(h.text)+'</p></div>').join('')+'</div></section>' : '';
  const rs = Array.isArray(ai?.reasons) && ai.reasons.length === 3 ? ai.reasons : [];
  const reasonsHtml = rs.length ? '<section class="section reasons" id="why"><div class="section-heading"><span class="eyebrow">'+t('למה אנחנו','WHY US')+'</span><h2>'+esc(text(ai?.benefitsTitle,t('למה לבחור בנו','Why choose us')))+'</h2></div><div class="reason-list">'+rs.map((r,i)=>'<article class="reason"><span class="reason-num">0'+(i+1)+'</span><div><h3>'+esc(r.title)+'</h3><p>'+esc(r.text)+'</p></div></article>').join('')+'</div></section>' : '';
  const ctaBandHtml = text(ai?.ctaTitle,'') ? '<section class="cta-band"><div><h2>'+esc(ai.ctaTitle)+'</h2>'+(text(ai?.ctaText,'')?'<p>'+esc(ai.ctaText)+'</p>':'')+'</div><a class="cta cta-light" href="'+contactHref+'">'+safeButton+'</a></section>' : '';
  const benefitsHtml = benefits.map(item=>'<article class="benefit"><span class="benefit-line"></span><div><h3>'+esc(item.title)+'</h3><p>'+esc(item.text)+'</p></div></article>').join('');
  const stepsHtml = steps.map((item,i)=>'<article class="process-step"><span>0'+(i+1)+'</span><h3>'+esc(item.title)+'</h3><p>'+esc(item.text)+'</p></article>').join('');
  const faqHtml = faqs.map(item=>'<details class="faq-item"><summary>'+esc(item.question)+'</summary><p>'+esc(item.answer)+'</p></details>').join('');
  const description = safeSubheadline.length > 180 ? safeSubheadline.slice(0,177)+'…' : safeSubheadline;
  const title = safeName + (isHebrew ? ' | האתר הרשמי' : ' | Official website');
  const servicesTitle = esc(text(ai?.servicesTitle,t('השירותים שלנו','Our services')));
  const benefitsTitle = esc(text(ai?.benefitsTitle,t('למה לעבוד איתנו','Why work with us')));
  const processTitle = esc(text(ai?.processTitle,t('תהליך ברור. תוצאה מדויקת.','A clear process. A considered result.')));
  const faqTitle = esc(text(ai?.faqTitle,t('שאלות נפוצות','Frequently asked questions')));
  const aboutTitle = esc(text(ai?.aboutTitle,t('גישה מקצועית, יחס אישי','Professional standards. Personal service.')));
  const aboutText = esc(text(ai?.aboutText,brief));
  const visualLabel = esc(text(ai?.visualLabel,t('תכנון · איכות · תוצאה','Strategy · Quality · Results')));
  const visualNote = esc(text(ai?.visualNote,t('ממוקדים במה שחשוב לעסק שלך','Focused on what matters to your business')));
  // Default renderer: the "Luxe" design (site-luxe.js) — full-screen photo hero, editorial sections, no scripts.
  // The older template below stays as a fallback if site-luxe.js is missing or throws.
  if (window.NovaBuildLuxe && !window.NOVABUILD_CLASSIC_SITES) {
    try {
      const theme = (TH && TH.THEMES[themeKey]) || null;
      const aiImages = ai && ai.images && typeof ai.images === 'object' ? {...ai.images} : {};
      const imagePolicy = window.NovaBuildImagePolicy;
      // Old stored drafts remain compatible via their original AI section title.
      for (let i=1;i<=3;i++) if (aiImages['service'+i] && !imagePolicy?.serviceMatch(ai?.imageServiceTitles?.[i-1] || ai?.sections?.[i-1]?.title,cards[i-1].title)) delete aiImages['service'+i];
      const safe = TH ? TH.safeImage : (u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || '')) ? String(u) : '');
      let ownGallery = []; try { ownGallery = JSON.parse(document.getElementById('siteGallery')?.value || '[]'); } catch (_) {}
      const ownerImages = { hero: heroImg, about: safe(document.getElementById('siteImageAbout')?.value), ambience: safe(document.getElementById('siteImageAmbience')?.value), gallery: ownGallery };
      for(let i=1;i<=3;i++) if(imagePolicy?.serviceMatch(document.getElementById('siteImageService'+i+'For')?.value,cards[i-1].title)) ownerImages['service'+i]=safe(document.getElementById('siteImageService'+i)?.value);
      const chosenImages = window.NovaBuildImagePolicy?.select(ownerImages, aiImages) || { ...aiImages, ...ownerImages };
      return window.NovaBuildLuxe.build({
        lang, logoUrl: ai?.logoUrl || '', recipe: ai?.recipe && document.getElementById('siteTheme')?.value && theme ? {...ai.recipe, customPalette:{dark:theme.v.dark,accent:theme.v.accent,paper:theme.v.paper}} : ai?.recipe || null, layout: choices.includes(preferredStyle) ? ({luxury:'editorial',editorial:'split',minimal:'centered',corporate:'split',architectural:'editorial'})[designStyle] : layout, designStyle, siteType: type, products: Array.isArray(ai?.products) ? ai.products.slice(0, 8) : [], name: text(name, t('העסק שלך','Your Business')), monogram: TH ? TH.monogram(name) : 'NB',
        colors: (document.getElementById('siteTheme')?.value && theme) ? theme.v : (choices.includes(preferredStyle) ? palettes[({luxury:'midnight',editorial:'atelier',minimal:'graphite',corporate:'blueprint',architectural:'forest'})[designStyle]] : theme ? theme.v : palette), serif: theme ? theme.serif : '',
        eyebrow: text(ai?.eyebrow, t('פתרונות בהתאמה אישית','Thoughtfully tailored')),
        headline: text(ai?.headline, headline || t('פתרונות מקצועיים שמקדמים את העסק שלך','Professional solutions that move your business forward')),
        subheadline: text(ai?.subheadline, brief), button: text(ai?.buttonText, buttonText || t('דברו איתנו','Get in touch')),
        contactHref: contact, detailsHtml,
        whatsapp: whatsappDigits(document.getElementById('siteWhatsapp')?.value) || whatsappDigits(findContact(reachValue, brief).phone),
        whatsappMessage: document.getElementById('siteWaMessage')?.value.trim() || '',
        instagram: document.getElementById('siteInstagram')?.value.trim() || findInstagram(reachValue + '\n' + brief),
        address: document.getElementById('siteAddress')?.value.trim() || '',
        hours: (document.getElementById('siteHours')?.value || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 7),
        // Only reviews the owner typed in. The renderer never invents reviews.
        testimonials: (document.getElementById('siteTestimonials')?.value || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6).map(line => { const m = line.split(/\s[-–—:]\s|:\s/); return m.length > 1 ? { name: m[0].trim(), text: m.slice(1).join(' - ').trim() } : { name: '', text: line }; }),
        services: cards, benefits, reasons: rs, highlights: hl, steps, faqs, badges: badgeList,
        servicesTitle: text(ai?.servicesTitle, t('השירותים שלנו','Our services')), benefitsTitle: text(ai?.benefitsTitle, t('למה לבחור בנו','Why choose us')),
        processTitle: text(ai?.processTitle, t('תהליך ברור. תוצאה מדויקת.','A clear process. A considered result.')), faqTitle: text(ai?.faqTitle, t('שאלות נפוצות','Frequently asked questions')),
        aboutTitle: text(ai?.aboutTitle, t('גישה מקצועית, יחס אישי','Professional standards. Personal service.')), aboutText: text(ai?.aboutText, brief),
        contactHeading: text(ai?.contactHeading, contactHeading || t('בואו נדבר על הצעד הבא','Let’s discuss your next step')), contactText: text(ai?.contactText, contactCopy || brief),
        ctaTitle: text(ai?.ctaTitle, t('מוכנים לצעד הבא?','Ready for the next step?')), ctaText: text(ai?.ctaText, ''),
        credits: ai && ai.imageCredits && typeof ai.imageCredits === 'object' ? Object.values(ai.imageCredits) : [],
        images: { hero: safe(chosenImages.hero), about: safe(chosenImages.about), ambience: safe(chosenImages.ambience), services: [1,2,3].map(n => safe(chosenImages['service' + n])), gallery: chosenImages.gallery || [] }
      });
    } catch (error) { console.warn('Luxe renderer failed; using the classic template.', error); }
  }
  return '<!doctype html>\n<html lang="'+lang+'" dir="'+dir+'">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="'+description+'"><meta name="theme-color" content="'+palette.dark+'"><title>'+title+'</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&family=Heebo:wght@400;500;600;700;800&'+(TH?TH.FONT_LINK+'&':'')+'display=swap" rel="stylesheet">\n<style>\n:root{--paper:'+palette.paper+';--surface:'+palette.surface+';--ink:'+palette.ink+';--muted:'+palette.muted+';--accent:'+palette.accent+';--dark:'+palette.dark+';--soft:'+palette.soft+';--line:color-mix(in srgb,var(--ink),transparent 88%);--radius:'+(designStyle==='luxury'||designStyle==='architectural'?'3px':designStyle==='minimal'?'8px':'18px')+'}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:85px}body{margin:0;background:var(--paper);color:var(--ink);font-family:DM Sans,Heebo,Arial,sans-serif;line-height:1.7}a{color:inherit}.site-nav{height:82px;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:0 max(5vw,22px);background:color-mix(in srgb,var(--paper),white 55%);border-bottom:1px solid var(--line)}.brand{font:800 18px Manrope,Heebo,sans-serif;letter-spacing:-.5px;text-decoration:none;max-width:38%;overflow-wrap:anywhere}.nav-links{display:flex;gap:30px;align-items:center}.nav-links a{font-size:12px;text-decoration:none;color:var(--muted);font-weight:650}.nav-links a:hover{color:var(--ink)}.cta{display:inline-flex;justify-content:center;align-items:center;min-height:48px;padding:0 22px;background:var(--accent);color:#fff;border-radius:999px;text-decoration:none;font-size:12px;font-weight:750;box-shadow:0 9px 24px color-mix(in srgb,var(--accent),transparent 78%);transition:transform .18s,box-shadow .18s}.cta:hover{transform:translateY(-2px);box-shadow:0 14px 28px color-mix(in srgb,var(--accent),transparent 72%)}.hero{position:relative;isolation:isolate;overflow:hidden;min-height:620px;display:grid;align-items:center;grid-template-columns:minmax(0,1fr) minmax(300px,.86fr);gap:5vw;padding:90px max(8vw,28px);background:radial-gradient(ellipse at 82% 22%,color-mix(in srgb,var(--accent),transparent 84%),transparent 35%),linear-gradient(120deg,color-mix(in srgb,var(--paper),white 40%),var(--paper))}.hero.centered{display:flex;min-height:600px;justify-content:center;text-align:center}.hero.centered .hero-copy{max-width:880px}.hero.centered .hero-copy p{margin-inline:auto}.hero.centered .hero-actions{justify-content:center}.hero.editorial{grid-template-columns:1.15fr .7fr}.hero-copy{position:relative;z-index:2;max-width:760px}.eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:10px;letter-spacing:2px;font-weight:800;color:var(--accent);text-transform:uppercase}.eyebrow:before{content:"";width:24px;height:1px;background:var(--accent)}.hero h1{max-width:790px;margin:24px 0 19px;font:800 clamp(42px,6vw,78px)/1.08 Manrope,Heebo,sans-serif;letter-spacing:-2.8px}.hero p{max-width:650px;color:var(--muted);font-size:clamp(16px,1.7vw,19px);line-height:1.9;margin:0 0 30px}.hero-actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.text-link{display:inline-flex;padding:12px 4px;text-decoration:none;color:var(--ink);font-size:12px;font-weight:700}.hero-visual{min-height:390px;position:relative;display:grid;place-items:center}.visual-frame{position:relative;width:min(100%,440px);min-height:330px;border-radius:var(--radius);background:linear-gradient(145deg,color-mix(in srgb,var(--dark),white 9%),var(--dark));padding:30px;color:#fff;box-shadow:0 28px 70px #10203026;overflow:hidden}.visual-frame:before{content:"";position:absolute;width:300px;height:300px;border:1px solid color-mix(in srgb,var(--accent),transparent 55%);border-radius:50%;right:-80px;top:-100px;box-shadow:0 0 0 28px color-mix(in srgb,var(--accent),transparent 91%),0 0 0 58px color-mix(in srgb,var(--accent),transparent 95%)}.visual-kicker{position:relative;font-size:9px;letter-spacing:2px;color:color-mix(in srgb,var(--accent),white 18%);font-weight:800}.visual-title{position:relative;font:700 clamp(27px,3vw,42px)/1.2 Manrope,Heebo,sans-serif;max-width:330px;margin:70px 0 15px;letter-spacing:-1.2px}.visual-rule{position:relative;width:75%;height:1px;background:#ffffff35;margin:24px 0}.visual-note{position:relative;color:#ffffffb8;font-size:12px}.visual-corner{position:absolute;bottom:25px;inset-inline-end:30px;font-size:9px;letter-spacing:1.8px;color:#ffffff8a}.hero.centered .hero-visual{display:none}.section{padding:100px max(8vw,28px)}.section-heading{max-width:780px;margin:0 auto 46px;text-align:center}.section-heading .eyebrow{justify-content:center}.section-heading .eyebrow:after{content:"";width:24px;height:1px;background:var(--accent)}.section-heading h2{font:750 clamp(30px,4vw,48px)/1.15 Manrope,Heebo,sans-serif;letter-spacing:-1.6px;margin:17px 0 12px}.section-heading p{margin:0;color:var(--muted);font-size:15px}.service-grid{max-width:1160px;margin:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.service-card{position:relative;padding:30px 28px 34px;min-height:235px;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);transition:transform .2s,border-color .2s,box-shadow .2s}.service-card:hover{transform:translateY(-5px);border-color:color-mix(in srgb,var(--accent),transparent 50%);box-shadow:0 18px 38px #15263a0b}.index{display:inline-block;color:var(--accent);font:800 11px Manrope,sans-serif;letter-spacing:1px;margin-bottom:32px}.service-card h3,.benefit h3,.process-step h3{font:750 19px Manrope,Heebo,sans-serif;letter-spacing:-.4px;margin:0 0 11px}.service-card p,.benefit p,.process-step p{font-size:13px;color:var(--muted);line-height:1.85;margin:0}.approach{background:var(--surface)}.benefit-grid{max-width:1040px;margin:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}.benefit{display:flex;gap:15px;align-items:flex-start}.benefit-line{width:2px;height:58px;flex:0 0 2px;background:var(--accent);margin-top:4px}.benefit h3{font-size:16px}.process-grid{max-width:1120px;margin:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0}.process-step{padding:26px 28px;border-top:1px solid var(--line);border-inline-start:1px solid var(--line)}.process-step>span{display:block;color:var(--accent);font:800 12px Manrope,sans-serif;letter-spacing:1.5px;margin-bottom:27px}.process-step h3{font-size:18px}.about-strip{display:grid;grid-template-columns:.65fr 1fr;gap:7vw;align-items:center;max-width:1120px;margin:auto;padding:36px 0}.about-strip h2{font:750 clamp(27px,3.5vw,42px)/1.2 Manrope,Heebo,sans-serif;letter-spacing:-1.3px;margin:16px 0}.about-strip p{color:var(--muted);font-size:15px;line-height:1.95;margin:0}.faq-grid{max-width:880px;margin:auto;display:grid;gap:10px}.faq-item{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px 21px}.faq-item summary{cursor:pointer;list-style:none;font:700 14px Manrope,Heebo,sans-serif;color:var(--ink)}.faq-item summary::-webkit-details-marker{display:none}.faq-item summary:after{content:"+";float:inline-end;color:var(--accent);font-size:20px;line-height:1}.faq-item[open] summary:after{content:"−"}.faq-item p{margin:13px 0 0;color:var(--muted);font-size:13px;line-height:1.8}.contact-section{padding:78px max(8vw,28px);background:var(--dark);color:#fff}.contact-inner{max-width:1120px;margin:auto;display:flex;gap:35px;align-items:center;justify-content:space-between}.contact-inner .eyebrow{color:color-mix(in srgb,var(--accent),white 20%)}.contact-inner h2{font:750 clamp(31px,4vw,50px)/1.15 Manrope,Heebo,sans-serif;letter-spacing:-1.3px;margin:15px 0 9px}.contact-inner p{max-width:640px;color:#ffffffb8;font-size:14px;margin:0}.contact-details{list-style:none;margin:22px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:10px}.contact-details li{display:flex;flex-direction:column;gap:3px;min-width:150px;padding:12px 16px;border:1px solid #ffffff2e;border-radius:14px;background:#ffffff0f}.contact-details span{font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#ffffff99}.contact-details a{color:#fff;font-weight:700;font-size:15px;text-decoration:none;unicode-bidi:plaintext}.contact-details a:hover{text-decoration:underline}.cta-light{background:#fff;color:var(--dark);box-shadow:none;white-space:nowrap}.footer{padding:25px max(5vw,22px);display:flex;gap:18px;justify-content:space-between;color:var(--muted);font-size:11px} [data-style="luxury"] .service-card,[data-style="luxury"] .visual-frame,[data-style="architectural"] .service-card{border-radius:3px}[data-style="architectural"] .service-card{box-shadow:none}[data-style="minimal"] .hero{min-height:570px}[data-style="corporate"] .service-card{box-shadow:0 12px 30px #15263a08}@media(max-width:850px){.hero,.hero.editorial{grid-template-columns:1fr;padding-top:74px;padding-bottom:70px;gap:35px;min-height:auto}.hero-visual{min-height:300px}.visual-frame{min-height:260px}.visual-title{margin-top:42px}.service-grid,.benefit-grid,.process-grid{grid-template-columns:1fr}.service-card{min-height:0}.index{margin-bottom:17px}.benefit-grid{gap:22px}.process-grid{gap:12px}.process-step{border-inline-start:0;padding:20px 0}.process-step>span{margin-bottom:10px}.about-strip{grid-template-columns:1fr;gap:18px}.contact-inner{align-items:flex-start;flex-direction:column}.site-nav{height:70px}.nav-links{display:none}}@media(max-width:600px){.site-nav{padding-inline:18px}.site-nav>.cta{min-height:42px;padding-inline:15px}.brand{max-width:55%;font-size:15px}.hero{padding:62px 22px 55px}.hero h1{font-size:clamp(37px,11vw,54px);letter-spacing:-1.6px}.hero p{font-size:15px}.hero-visual{min-height:245px}.visual-frame{min-height:230px;padding:22px}.visual-title{margin-top:36px;font-size:28px}.section{padding:70px 22px}.section-heading{margin-bottom:30px}.section-heading h2{font-size:32px}.service-card{padding:23px}.contact-section{padding:60px 22px}.footer{padding:20px 22px;flex-direction:column;gap:6px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{transition:none!important}}'+themeCss+'\n</style></head>\n<body data-style="'+designStyle+'"'+(themeKey?' data-theme="'+themeKey+'"':'')+'><header class="site-nav"><a class="brand" href="#top">'+safeName+'</a><nav class="nav-links" aria-label="Main navigation"><a href="#services">'+t('השירותים','Services')+'</a><a href="#approach">'+t('הגישה שלנו','Our approach')+'</a><a href="#contact">'+t('יצירת קשר','Contact')+'</a></nav><a class="cta" href="'+contactHref+'">'+safeButton+'</a></header>\n<main id="top"><section class="hero '+layout+'"><div class="hero-copy"><span class="eyebrow">'+safeEyebrow+'</span><h1>'+safeHeadline+'</h1><p>'+safeSubheadline+'</p><div class="hero-actions"><a class="cta" href="'+contactHref+'">'+safeButton+'</a><a class="text-link" href="#services">'+t('לגלות את השירותים','Explore services')+' ↓</a></div></div><div class="hero-visual" aria-hidden="true"><div class="visual-frame'+(heroImg?' has-photo':'')+'"'+(heroImg?' style="background-image:url(\''+heroImg+'\')"':'')+'>'+(themeKey?'<span class="monogram">'+esc(TH.monogram(name))+'</span>':'')+'<span class="visual-kicker">'+safeType+'</span><div class="visual-title">'+safeName+'</div><div class="visual-rule"></div><div class="visual-note">'+visualNote+'</div><div class="visual-corner">'+visualLabel+'</div></div>'+chipsHtml+'</div></section>\n<div class="marquee" aria-hidden="true"><div class="marquee-track">'+marqueeHtml+'<i>◆</i>'+marqueeHtml+'<i>◆</i></div></div>\n<section class="section" id="services"><div class="section-heading"><span class="eyebrow">'+t('השירותים שלנו','OUR SERVICES')+'</span><h2>'+servicesTitle+'</h2><p>'+safeSubheadline+'</p></div><div class="service-grid">'+cardsHtml+'</div></section>\n'+highlightsHtml+'<section class="section approach" id="approach"'+(rs.length?' hidden':'')+'><div class="section-heading"><span class="eyebrow">'+t('היתרונות שלנו','THE DIFFERENCE')+'</span><h2>'+benefitsTitle+'</h2></div><div class="benefit-grid">'+benefitsHtml+'</div></section>\n'+reasonsHtml+'<section class="section" id="process"><div class="section-heading"><span class="eyebrow">'+t('איך עובדים יחד','HOW WE WORK')+'</span><h2>'+processTitle+'</h2></div><div class="process-grid">'+stepsHtml+'</div></section>\n<section class="section faq-section" id="faq"><div class="section-heading"><span class="eyebrow">'+t('תשובות ברורות','GOOD TO KNOW')+'</span><h2>'+faqTitle+'</h2></div><div class="faq-grid">'+faqHtml+'</div></section>\n<section class="section"><div class="about-strip"><div><span class="eyebrow">'+t('על העסק','ABOUT THE BUSINESS')+'</span><h2>'+aboutTitle+'</h2></div><p>'+aboutText+'</p></div></section>\n'+ctaBandHtml+'<section class="contact-section" id="contact"><div class="contact-inner"><div><span class="eyebrow">'+t('מתחילים בשיחה','START WITH A CONVERSATION')+'</span><h2>'+safeContactHeading+'</h2><p>'+safeContactCopy+'</p>'+detailsHtml+'</div><a class="cta cta-light" href="'+contactHref+'">'+safeButton+'</a></div></section></main>\n<footer class="footer"><strong>'+safeName+'</strong><nav aria-label="Footer"><a href="#services">'+t('השירותים','Services')+'</a><a href="#approach">'+t('הגישה שלנו','Our approach')+'</a><a href="#faq">'+t('שאלות','FAQ')+'</a><a href="#contact">'+t('יצירת קשר','Contact')+'</a></nav><span>© '+new Date().getFullYear()+' · '+t('כל הזכויות שמורות','All rights reserved')+'</span></footer>'+waBtn+stickyCta+'</body></html>';
}


// ---- AI Design Learning: renderer knobs ("style tokens") ------------------------------------------------------
// Saved design preferences can carry a few safe visual knobs. They are applied as one extra <style> block on top of
// the normal renderer, so a site without tokens is rendered exactly as before. Only known values are used.
const STYLE_TOKEN_SECTIONS = '.about,.services,.why,.process,.products,.reviews,.gallery,.faq,.contact,.section';
function styleTokensCss(tokens) {
  const tk = tokens && typeof tokens === 'object' ? tokens : {};
  const css = [];
  if (tk.fontPair === 'sans') css.push('html:root{--display:"Assistant","Inter","Heebo",system-ui,sans-serif}h1,h2,h3{font-family:"Assistant","Inter","Heebo",system-ui,sans-serif!important;letter-spacing:-.02em}');
  if (tk.density === 'airy') css.push(STYLE_TOKEN_SECTIONS + '{padding-block:clamp(110px,14vw,190px)!important}');
  if (tk.density === 'compact') css.push(STYLE_TOKEN_SECTIONS + '{padding-block:clamp(52px,7vw,92px)!important}');
  const radius = { sharp: '2px', soft: '14px', round: '26px' }[tk.corners];
  if (radius) css.push('html:root{--radius:' + radius + '}.product-card,.service-card,.faq-item,.highlight,.reason,.benefit,.gallery img,.about img{border-radius:' + radius + '!important}');
  if (tk.motion === 'none') css.push('*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}');
  if (tk.nav === 'solid') css.push('.nav,.site-nav{background:var(--dark)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}');
  if ([2, 3, 4].includes(Number(tk.productColumns))) css.push('@media(min-width:900px){.product-grid{grid-template-columns:repeat(' + Number(tk.productColumns) + ',minmax(0,1fr))!important}}');
  return css.join('');
}
function applyStyleTokens(html, tokens) {
  const css = styleTokensCss(tokens);
  if (!css || typeof html !== 'string' || !html.includes('</head>')) return html;
  return html.replace('</head>', '<style id="nb-design-tokens">' + css + '</style></head>');
}
// Fields an approved change may touch (same whitelist as the design-learning Edge Function).
const DESIGN_PATCH_TEXT = { eyebrow: 80, headline: 140, subheadline: 320, buttonText: 40, servicesTitle: 90, benefitsTitle: 90, processTitle: 90, faqTitle: 90, aboutTitle: 100, aboutText: 900, contactHeading: 100, contactText: 300, ctaTitle: 90, ctaText: 240 };
const DESIGN_TOKEN_VALUES = { fontPair: ['serif', 'sans'], density: ['airy', 'balanced', 'compact'], corners: ['sharp', 'soft', 'round'], motion: ['none', 'subtle', 'lively'], nav: ['glass', 'solid'], productColumns: [2, 3, 4], theme: ['nova-lavender', 'bronze', 'noir', 'sage', 'blush', 'ink', 'terracotta', 'emerald', 'copper', 'aurora', 'sunrise', 'mint'] };
function mergeDesignChange(design, patch, tokens) {
  const next = JSON.parse(JSON.stringify(design && typeof design === 'object' ? design : {}));
  const p = patch && typeof patch === 'object' ? patch : {};
  if (['luxury', 'editorial', 'minimal', 'corporate', 'architectural'].includes(p.designStyle)) next.designStyle = p.designStyle;
  if (['midnight', 'atelier', 'blueprint', 'forest', 'graphite'].includes(p.palette)) next.palette = p.palette;
  if (['split', 'centered', 'editorial'].includes(p.layout)) next.layout = p.layout;
  for (const [k, max] of Object.entries(DESIGN_PATCH_TEXT)) if (typeof p[k] === 'string' && p[k].trim()) next[k] = p[k].trim().slice(0, max);
  if (Array.isArray(p.sections) && p.sections.length === 3 && p.sections.every(x => x && x.title && x.text)) next.sections = p.sections.map(x => ({ title: String(x.title).slice(0, 80), text: String(x.text).slice(0, 300) }));
  const st = Object.assign({}, next.styleTokens || {});
  for (const [k, v] of Object.entries(tokens && typeof tokens === 'object' ? tokens : {})) {
    const value = k === 'productColumns' ? Number(v) : v;
    if (!DESIGN_TOKEN_VALUES[k] || !DESIGN_TOKEN_VALUES[k].includes(value)) continue;
    if (k === 'theme') next.theme = value; else st[k] = value;
  }
  next.styleTokens = st;
  return next;
}

function generateWebsite(silent = false) {
  const name = $('#siteName').value.trim() || 'Your Business';
  const type = $('#siteType').value;
  const brief = $('#siteBrief').value.trim() || $('#siteName').value.trim();
  const contact = $('#siteContact').value.trim();
  if (!brief) {
    $('#siteBrief').focus();
    $('#siteBrief').placeholder = 'Describe your offer and ideal customer first.';
    return;
  }
  const sectionEdits = [1, 2, 3].map(index => ({ title: $('#service' + index + 'Title').value, text: $('#service' + index + 'Text').value }));
  generatedSiteHtml = applyStyleTokens(buildPremiumBusinessWebsite(name, type, brief, contact, $('#siteHeadline').value.trim(), $('#siteButton').value.trim(), $('#siteAccent').value, sectionEdits, $('#contactHeadline').value.trim(), $('#contactText').value.trim(), generatedSiteDesign), generatedSiteDesign?.styleTokens);
  $('#sitePreview').srcdoc = generatedSiteHtml;
  $('#previewStatus').textContent = (/[֐-׿]/.test(brief) ? 'התצוגה המקדימה מוכנה · ' : 'Preview generated · ') + type;
  $('#downloadSite').disabled = false;
  const output = $('#siteOutput');
  output.replaceChildren();
  const title = document.createElement('h3');
  title.textContent = name + (/[֐-׿]/.test(brief) ? ' — האתר נוצר' : ' — website created');
  const list = document.createElement('ul');
  [
    (/[֐-׿]/.test(brief) ? 'נוצר אתר ראשוני שמתאים גם לנייד.' : 'A responsive starter website has been generated.'),
    (/[֐-׿]/.test(brief) ? 'התצוגה המקדימה מופיעה לצד הטופס.' : 'The live preview is shown beside this form.'),
    (/[֐-׿]/.test(brief) ? 'אפשר להוריד את קובץ האתר ולפרסם אותו בהמשך.' : 'Download the HTML file to save it or upload it to a hosting provider.'),
    (/[֐-׿]/.test(brief) ? 'אפשר לערוך את התוכן והצבעים בהגדרות הנוספות.' : 'Customize the content and colors in the optional settings.')
  ].forEach(line => { const item = document.createElement('li'); item.textContent = line; list.append(item); });
  const note = document.createElement('p');
  note.className = 'fine-print';
  note.textContent = generatedSiteDesign && generatedSiteDesign.source !== 'starter' ? 'נוצרה טיוטת אתר עסקית מותאמת באמצעות AI. בדוק את התוכן והעיצוב לפני פרסום.' : (/[֐-׿]/.test(brief) ? 'זו טיוטה בסיסית. האתר עדיין לא פורסם באינטרנט.' : 'This is a starter draft. The website has not been published online.');
  output.append(title, list, note);
  output.classList.remove('hidden');
  if (!silent) output.scrollIntoView({behavior:'smooth',block:'nearest'});
}

const liveEditIds = ['siteStyle','siteTheme','siteImage','siteImageAbout','siteImageAmbience','siteImageService1','siteImageService2','siteImageService3','siteImageService1For','siteImageService2For','siteImageService3For','siteGallery','siteName','siteType','siteBrief','siteContact','siteHeadline','siteButton','siteAccent','service1Title','service1Text','service2Title','service2Text','service3Title','service3Text','contactHeadline','contactText'];
let previewEditTimer = null;
liveEditIds.forEach(id => {
  const field = $('#' + id);
  if (!field) return; // an older cached page may not have every field
  field.addEventListener('input', () => {
    if(id==='siteStyle' && generatedSiteDesign && window.NovaBuildDesignSystem && ['luxury','editorial','minimal','corporate','architectural'].includes(field.value)){generatedSiteDesign.designStyle=field.value;generatedSiteDesign.recipe=window.NovaBuildDesignSystem.normalize({},field.value);}
    if (!generatedSiteHtml || !($('#siteBrief').value.trim() || $('#siteName').value.trim())) return;
    if (previewEditTimer) clearTimeout(previewEditTimer);
    previewEditTimer = setTimeout(() => {
      previewEditTimer = null;
      generateWebsite(true);
      if (window.NovaBuildAuth?.getCurrentUser?.()) autoSaveProject(900);
    }, 260);
  });
  field.addEventListener('change', () => {
    if (previewEditTimer) clearTimeout(previewEditTimer);
    previewEditTimer = null;
    if (generatedSiteHtml && ($('#siteBrief').value.trim() || $('#siteName').value.trim())) generateWebsite(true);
  });
});


// "cut, beard trim; care" -> up to three short service names.
function starterServices(text) {
  return [...new Set(String(text || '').split(/[,،;\n•·|]+/).map(v => v.trim()).filter(v => v.length >= 2 && v.length <= 60))].slice(0, 3);
}
// Saved business facts fill only empty fields; anything the owner typed always wins.
function fillSiteFromProfile(profile) {
  if (!profile || profile.onboarding_skipped) return;
  const fill=(id,v)=>{const e=$('#'+id);if(e&&!e.value.trim()&&v){e.value=v;autofilledProfileFields.set(id,v);}};
  fill('siteName',profile.business_name);fill('siteBrief',[profile.industry,profile.description,profile.services,profile.target_audience,profile.service_area].filter(Boolean).join(' · '));fill('siteContact',profile.whatsapp_phone||profile.public_phone);fill('siteWhatsapp',profile.whatsapp_phone);fill('siteInstagram',profile.instagram_url);
  const assets=Array.isArray(profile.image_urls)?profile.image_urls:[];fill('siteImage',assets[0]);fill('siteImageAbout',assets[1]);fill('siteImageAmbience',assets[2]);if ($('#siteGallery')?.value==='[]'&&assets.length>3){$('#siteGallery').value=JSON.stringify(assets.slice(3));autofilledProfileFields.set('siteGallery',$('#siteGallery').value);}
}
$('#makeAIWebsite').addEventListener('click', async () => {
  const status = $('#aiWebsiteStatus');
  const button = $('#makeAIWebsite');
  const noBusiness=$('#siteNoBusiness')?.checked===true||window.NovaBuildAuth?.isIndependentBuild?.()===true;
  const profile=!noBusiness ? await window.NovaBuildAuth?.getGenerationProfile?.().catch(()=>null) : null;
  fillSiteFromProfile(profile);
  const brief = $('#siteBrief').value.trim();
  if (!brief && !$('#siteName').value.trim()) { status.textContent = 'כתבו כמה מילים על העסק (שם או תחום) ולחצו שוב.'; $('#siteBrief').focus(); return; }
  button.disabled = true;
  startNewProject(); // A new AI build should never overwrite the saved project that was open.
  resetWebsiteResult();
  status.textContent = 'ה-AI כותב ומעצב את האתר שלך…';
  try {
    const website = await generateWebsiteCopyWithAI({
      businessName: $('#siteName').value.trim() || 'Your Business',
      siteType: $('#siteType').value,
      siteStyle: $('#siteStyle')?.value || 'ai', noBusiness,
      recentRecipes: JSON.stringify(window.NovaBuildDesignSystem?.history(window.NovaBuildAuth?.getCurrentUser?.()?.id||'').slice(0,6)||[]),
      conversionGoal: $('#siteGoal')?.value || 'leads',
      brief,
      contactUrl: $('#siteContact').value.trim()
    });
    let storeSync = null;
    if (String($('#siteType').value).toLowerCase() === 'online store' && window.NovaBuildAuth?.syncEcommerceStoreFromWebsite) {
      try {
        storeSync = await window.NovaBuildAuth.syncEcommerceStoreFromWebsite({
          name: $('#siteName').value.trim() || website.name || 'החנות שלי',
          description: brief,
          products: Array.isArray(website.products) ? website.products : []
        });
        if (storeSync.store?.slug) $('#siteContact').value = location.origin + '/shop/' + encodeURIComponent(storeSync.store.slug);
      } catch (storeError) {
        storeSync = { error: storeError?.message || 'לא הצלחנו לשמור את קטלוג החנות.' };
      }
    }
    generatedSiteDesign = website;
    if(profile?.logo_url&&!profile.onboarding_skipped) website.logoUrl=profile.logo_url;
    if (window.NovaBuildDesignSystem) { website.recipe = window.NovaBuildDesignSystem.normalize(website.recipe || {palette:website.palette}, website.designStyle); window.NovaBuildDesignSystem.remember(window.NovaBuildAuth?.getCurrentUser?.()?.id, website.recipe); }
    $('#siteHeadline').value = website.headline || '';
    $('#siteButton').value = website.buttonText || 'Contact us';
    $('#service1Title').value = website.sections?.[0]?.title || '';
    $('#service1Text').value = website.sections?.[0]?.text || '';
    $('#service2Title').value = website.sections?.[1]?.title || '';
    $('#service2Text').value = website.sections?.[1]?.text || '';
    $('#service3Title').value = website.sections?.[2]?.title || '';
    $('#service3Text').value = website.sections?.[2]?.text || '';
    $('#contactHeadline').value = website.contactHeading || '';
    $('#contactText').value = website.contactText || '';
    generateWebsite(true);
    if (storeSync) {
      const storeNote = document.createElement('p');
      storeNote.className = 'fine-print';
      storeNote.textContent = storeSync.error
        ? 'האתר נוצר, אבל שמירת קטלוג החנות נכשלה: ' + storeSync.error
        : storeSync.alreadyConfigured
          ? 'החנות קושרה לקטלוג הקיים. לא דרסתי מוצרים שכבר שמרת.'
          : 'נשמרו ' + storeSync.created + ' מוצרי AI כטיוטות לא פעילות. בדוק את הפרטים, המחירים והמלאי במסך „בניית חנות אונליין” לפני הפעלה.';
      $('#siteOutput').append(storeNote);
    }
    status.textContent = 'טיוטת האתר נוצרה' + (website.generationModel?' באמצעות '+website.generationModel:'') + '. עכשיו מוסיפים תמונות לפי העסק…';
    autoSaveProject();
    window.dispatchEvent(new CustomEvent('novabuild:site-generated', { detail: { designProfile: website.designProfile || null } }));
    addSiteImages(website, status);
  } catch (error) {
    status.textContent = 'יצירת AI נכשלה. לחצו שוב לנסות מחדש. ' + (error?.message || '');
    window.dispatchEvent(new CustomEvent('novabuild:site-generation-failed'));
  } finally { button.disabled = false; }
});

// Original photographs for the AI website (hero / about / ambience). Runs after the copy so the owner sees the
// site immediately; when the photos arrive the preview re-renders with them. Failure keeps the site without photos.
// Every AI-built site is saved to the signed-in user's account automatically (new project the first time,
// then updates of the same project), so nothing is lost on refresh. The manual "save" button still works.
let autoSaveTimer = null;
function autoSaveProject(delay = 600) {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    if (!generatedSiteHtml || !window.NovaBuildAuth?.getCurrentUser?.()) return;
    const button = document.getElementById('saveWebsiteProject');
    if (!button) return;
    if (button.disabled) { autoSaveProject(600); return; }
    button.click();
  }, Math.max(0, Number(delay) || 0));
}
function startNewProject() { currentProjectId = ''; currentPublishedSlug = ''; }
function resetWebsiteResult() {
  clearTimeout(autoSaveTimer); autoSaveTimer = null;
  ++siteImagesRun;
  generatedSiteHtml = ''; generatedSiteDesign = null;
  $('#downloadSite').disabled = true; $('#resultActions')?.classList.add('hidden');
  $('#siteOutput')?.classList.add('hidden'); $('#publishPanel')?.classList.add('hidden');
  $('#sitePreview').srcdoc = '';
  $('#previewStatus').textContent = 'מכינים אתר…';
}
let siteImagesRun = 0;
async function addSiteImages(website, status) {
  const run = ++siteImagesRun;
  if (!window.NovaBuildAuth?.generateSiteImages) { status.textContent = 'האתר מוכן. בדקו וערכו לפני פרסום.'; return; }
  const name = $('#siteName').value.trim(), brief = $('#siteBrief').value.trim() || name;
  const policy = window.NovaBuildImagePolicy;
  const sectionEdits = [1,2,3].map(i=>({title:$('#service'+i+'Title')?.value.trim()||website.sections?.[i-1]?.title||'',text:$('#service'+i+'Text')?.value.trim()||website.sections?.[i-1]?.text||''}));
  const roles = policy.roles({...website,sections:sectionEdits}, name, brief);
  let ownGallery = []; try { ownGallery = JSON.parse($('#siteGallery')?.value || '[]'); } catch (_) {}
  const owner = { hero: $('#siteImage')?.value, about: $('#siteImageAbout')?.value, ambience: $('#siteImageAmbience')?.value, gallery: ownGallery };
  for(let i=1;i<=3;i++)if(policy.serviceMatch($('#siteImageService'+i+'For')?.value,sectionEdits[i-1].title))owner['service'+i]=$('#siteImageService'+i)?.value;
  const fields = {hero:'siteImage',about:'siteImageAbout',ambience:'siteImageAmbience',service1:'siteImageService1',service2:'siteImageService2',service3:'siteImageService3'};
  for (const key of Object.keys(fields)) {
    if (owner[key] && !(await policy.check(owner[key]))) {
      const original=owner[key];owner[key]='';const field=$('#'+fields[key]);
      if(run===siteImagesRun&&field?.value===original){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
    }
  }
  if (run !== siteImagesRun || generatedSiteDesign !== website) return;
  owner.gallery=(await Promise.all(owner.gallery.map(async u=>await policy.check(u)?u:''))).filter(Boolean);
  if(run!==siteImagesRun||generatedSiteDesign!==website)return;
  if($('#siteGallery'))$('#siteGallery').value=JSON.stringify(owner.gallery);
  const selected = policy.select(owner, {});
  const wanted = Object.keys(roles).filter(k => !selected[k]);
  let result = { images: {}, credits: {}, stock: [] };
  if (wanted.length) try {
    result = await window.NovaBuildAuth.generateSiteImages({ businessName: name, brief, palette: website?.palette || '', prompts: roles, mode: 'ai-only', slots: wanted });
  } catch (error) { console.warn('Supabase site images failed; trying Workers AI', error); }
  if (run !== siteImagesRun || generatedSiteDesign !== website) return;
  const images = {};
  const used = new Set(Object.values(selected).flat());
  async function accept(key, url) {
    if (!wanted.includes(key) || used.has(url) || !(await policy.check(url)) || used.has(url)) return;
    used.add(url); images[key] = url;
  }
  await Promise.all(Object.entries(result.images || {}).map(([k,u]) => accept(k,u)));
  const missing = wanted.filter(k => !images[k]);
  if (missing.length && window.NovaBuildAuth.imageViaWorker) {
    status.textContent = 'יוצרים תמונות בהתאם לשירותים של העסק…';
    const made = await Promise.allSettled(missing.map(async key => {
      const img = await window.NovaBuildAuth.imageViaWorker(roles[key]);
      await accept(key, await window.NovaBuildAuth.saveImageToMedia(img.imageBase64, img.mimeType, key));
    }));
    made.forEach(r => { if (r.status === 'rejected') console.warn('Worker image failed', r.reason); });
  }
  const stillMissing = wanted.filter(k => !images[k]);
  let credits = result.credits && typeof result.credits === 'object' ? result.credits : {};
  if (stillMissing.length) {
    try {
      const stock = await window.NovaBuildAuth.generateSiteImages({ businessName: name, brief, prompts: roles, mode: 'stock-only', slots: stillMissing });
      await Promise.all(Object.entries(stock.images || {}).map(([k,u]) => accept(k,u)));
      credits = { ...credits, ...(stock.credits || {}) };
    } catch (error) { console.warn('Relevant stock photos unavailable', error); }
  }
  if (run !== siteImagesRun || generatedSiteDesign !== website) return;
  const count = Object.keys(images).length + Object.keys(selected).filter(k => k !== "gallery").length;
  if (!count) { status.textContent = 'האתר מוכן, אבל התמונות לא נוצרו כרגע. נסו שוב בעוד דקה, או הדביקו קישור לתמונה משלכם בהגדרות.'; return; }
  website.images = images;
  website.imageServiceTitles=sectionEdits.map(s=>s.title);
  website.imageCredits = Object.fromEntries(Object.entries(credits).filter(([key]) => images[key]));
  generateWebsite(true);
  autoSaveProject();
  status.textContent = ['hero','about','ambience'].some(k => !images[k] && !selected[k]) ? 'האתר מוכן עם חלק מהתמונות. בדקו וערכו לפני פרסום.' : 'האתר מוכן עם תמונות. בדקו וערכו לפני פרסום.';
}
$('#makeBrief').addEventListener('click', async () => {
  const noBusiness = $('#siteNoBusiness')?.checked === true || window.NovaBuildAuth?.isIndependentBuild?.() === true;
  const profile = noBusiness ? null : await window.NovaBuildAuth?.getGenerationProfile?.().catch(() => null);
  fillSiteFromProfile(profile);
  // Without AI the service cards show the owner's own saved services instead of generic titles.
  if (profile) starterServices(profile.services).forEach((title, i) => { const f = $('#service' + (i + 1) + 'Title'); if (f && !f.value.trim()) { f.value = title; autofilledProfileFields.set(f.id, title); } });
  if (!($('#siteBrief').value.trim() || $('#siteName').value.trim())) { generateWebsite(); return; }
  startNewProject(); resetWebsiteResult(); generateWebsite(); autoSaveProject(600);
  // The basic version gets photos too (AI image engines, then free stock photos), so a site is never left without images.
  if (window.NovaBuildAuth?.getCurrentUser?.()) {
    if (!generatedSiteDesign) generatedSiteDesign = {source:'starter'};
    const status = $('#aiWebsiteStatus');
    if (status) status.textContent = 'האתר מוכן. עכשיו מוסיפים לו תמונות (בערך דקה)…';
    addSiteImages(generatedSiteDesign, status || { set textContent(_) {} });
  }
});
$('#saveWebsiteProject').addEventListener('click', async () => {
  const button = $('#saveWebsiteProject');
  const status = $('#saveWebsiteStatus');
  if (!generatedSiteHtml) {
    status.textContent = 'צור קודם טיוטת אתר ואז שמור.';
    return;
  }
  if (!window.NovaBuildAuth?.isConfigured?.()) {
    status.textContent = 'שירות החשבונות לא זמין כרגע.';
    return;
  }
  button.disabled = true;
  status.textContent = 'שומר את האתר בחשבון שלך…';
  try {
    const result = await window.NovaBuildAuth.saveWebsiteProject({
      id: currentProjectId,
      name: $('#siteName').value.trim() || 'אתר ללא שם',
      siteType: $('#siteType').value,
      brief: $('#siteBrief').value.trim(),
      contactUrl: $('#siteContact').value.trim(),
      settings: {
        headline: $('#siteHeadline').value.trim(),
        buttonText: $('#siteButton').value.trim(),
        accent: $('#siteAccent').value,
        sections: [1, 2, 3].map(index => ({
          title: $('#service' + index + 'Title').value.trim(),
          text: $('#service' + index + 'Text').value.trim()
        })),
        contactHeading: $('#contactHeadline').value.trim(),
        contactText: $('#contactText').value.trim(),
        design: generatedSiteDesign || null,
        publishedSlug: currentPublishedSlug || '',
        images: { hero: $('#siteImage')?.value.trim() || '', about: $('#siteImageAbout')?.value.trim() || '', ambience: $('#siteImageAmbience')?.value.trim() || '', servicePhotos:[1,2,3].map(i=>({url:$('#siteImageService'+i)?.value||'',service:$('#siteImageService'+i+'For')?.value||''})), gallery: (() => { try { return JSON.parse($('#siteGallery')?.value || '[]'); } catch (_) { return []; } })() }
      },
      html: generatedSiteHtml
    });
    currentProjectId = result.id || currentProjectId;
    status.textContent = 'האתר נשמר בחשבון שלך. אפשר לפתוח אותו שוב מ"האתרים שלי".';
    window.dispatchEvent(new Event('novabuild:projects-changed'));
    if (!$('#siteNoBusiness')?.checked) window.NovaBackfillProfile({ business_name: $('#siteName').value, services: $('#siteBrief').value });
  } catch (error) {
    status.textContent = error?.message || 'לא הצלחנו לשמור את האתר.';
  } finally {
    button.disabled = false;
  }
});

let currentProjectId = '';
let currentPublishedSlug = '';
window.NovaBuildSite = {
  getHtml: () => generatedSiteHtml,
  generateAiImages: status => {
    if (!generatedSiteHtml) { status.textContent = 'קודם בונים את האתר, ואז מוסיפים תמונות AI.'; return; }
    if (!generatedSiteDesign) generatedSiteDesign = {};
    status.textContent = 'ה-AI יוצר תמונות לאתר…';
    return addSiteImages(generatedSiteDesign, status);
  },
  // The live address (/s/<slug>) of this project, so "publish" after an edit updates the same site.
  getPublishedSlug: () => currentPublishedSlug,
  setPublishedSlug(slug) {
    currentPublishedSlug = String(slug || '');
    // Remember it in the saved project too (quietly; only if the project was saved before).
    autoSaveProject();
  },
  getName: () => $('#siteName').value.trim(),
  getProjectId: () => currentProjectId,
  getSiteType: () => $('#siteType').value,
  // AI Design Learning: read the current design, preview a change without touching anything, apply an approved one.
  setRecipe(recipe) {
    if (!generatedSiteHtml) return false;
    if($('#siteTheme'))$('#siteTheme').value='';
    generatedSiteDesign = {...(generatedSiteDesign||{source:'starter'}), recipe: window.NovaBuildDesignSystem.normalize(recipe, generatedSiteDesign?.designStyle)};
    generateWebsite(true); autoSaveProject(900); return true;
  },
  previewRecipe(recipe) {
    const d=generatedSiteDesign||{}; const name=$('#siteName').value.trim()||'Your business', type=$('#siteType').value, brief=$('#siteBrief').value.trim()||name;
    const edits=[1,2,3].map(i=>({title:$('#service'+i+'Title').value,text:$('#service'+i+'Text').value}));
    return buildPremiumBusinessWebsite(name,type,brief,$('#siteContact').value.trim(),$('#siteHeadline').value.trim(),$('#siteButton').value.trim(),$('#siteAccent').value,edits,$('#contactHeadline').value.trim(),$('#contactText').value.trim(),{...d,recipe});
  },
  getDesign: () => (generatedSiteDesign ? JSON.parse(JSON.stringify(generatedSiteDesign)) : null),
  previewDesign(patch, tokens) {
    if (!generatedSiteHtml) return '';
    const name = $('#siteName').value.trim() || 'Your Business', type = $('#siteType').value;
    const brief = $('#siteBrief').value.trim() || $('#siteName').value.trim();
    const design = mergeDesignChange(generatedSiteDesign, patch, tokens);
    const sectionEdits = [1, 2, 3].map(i => ({ title: $('#service' + i + 'Title').value, text: $('#service' + i + 'Text').value }));
    const html = buildPremiumBusinessWebsite(name, type, brief, $('#siteContact').value.trim(), design.headline || $('#siteHeadline').value.trim(), design.buttonText || $('#siteButton').value.trim(), $('#siteAccent').value, design.sections || sectionEdits, design.contactHeading || $('#contactHeadline').value.trim(), design.contactText || $('#contactText').value.trim(), design);
    return applyStyleTokens(html, design.styleTokens);
  },
  // Applies an approved change through the normal edit path: fields + re-render + the existing (RLS) project save.
  applyDesign(patch, tokens) {
    if (!generatedSiteHtml) return false;
    generatedSiteDesign = mergeDesignChange(generatedSiteDesign, patch, tokens);
    const d = generatedSiteDesign, set = (id, v) => { const e = $('#' + id); if (e && typeof v === 'string' && v) e.value = v; };
    set('siteHeadline', d.headline); set('siteButton', d.buttonText); set('contactHeadline', d.contactHeading); set('contactText', d.contactText);
    (Array.isArray(d.sections) ? d.sections : []).slice(0, 3).forEach((sec, i) => { set('service' + (i + 1) + 'Title', sec?.title); set('service' + (i + 1) + 'Text', sec?.text); });
    generateWebsite(true);
    autoSaveProject(300);
    return true;
  },
  // Reopen a saved website project: fills the builder fields and shows the saved site in the preview.
  load(project) {
    if (!project || typeof project.html !== 'string' || !project.html) return false;
    const st = project.settings || {};
    const set = (id, v) => { const e = $('#' + id); if (e && v != null) e.value = v; };
    set('siteName', project.name || ''); set('siteBrief', project.brief || ''); set('siteContact', project.contact_url || '');
    set('siteHeadline', st.headline || ''); set('siteButton', st.buttonText || ''); if (/^#[0-9a-f]{6}$/i.test(st.accent || '')) set('siteAccent', st.accent);
    (st.sections || []).slice(0, 3).forEach((sec, i) => { set('service' + (i + 1) + 'Title', sec?.title || ''); set('service' + (i + 1) + 'Text', sec?.text || ''); });
    set('contactHeadline', st.contactHeading || ''); set('contactText', st.contactText || '');
    const typeSel = $('#siteType'); if (typeSel && [...typeSel.options].some(o => o.value === project.site_type)) typeSel.value = project.site_type;
    generatedSiteHtml = project.html;
    generatedSiteDesign = st.design && typeof st.design === 'object' ? st.design : null;
    currentPublishedSlug = typeof st.publishedSlug === 'string' ? st.publishedSlug : '';
    set('siteImageAbout', st.images?.about || ''); set('siteImageAmbience', st.images?.ambience || ''); set('siteImage', st.images?.hero || '');
    set('siteGallery', JSON.stringify(Array.isArray(st.images?.gallery) ? st.images.gallery : []));
    for(let i=1;i<=3;i++){set('siteImageService'+i,st.images?.servicePhotos?.[i-1]?.url||'');set('siteImageService'+i+'For',st.images?.servicePhotos?.[i-1]?.service||'');}
    set('siteStyle', st.design?.designStyle || 'ai');
    currentProjectId = project.id || '';
    window.dispatchEvent(new Event('novabuild:project-loaded'));
    $('#sitePreview').srcdoc = generatedSiteHtml;
    $('#previewStatus').textContent = 'נפתח מהאתרים השמורים · ' + (project.name || '');
    $('#downloadSite').disabled = false;
    $('#resultActions')?.classList.remove('hidden');
    return true;
  }
};
$('#downloadSite').addEventListener('click', () => {
  if (!generatedSiteHtml) return;
  const blob = new Blob([generatedSiteHtml], {type:'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const baseName = ($('#siteName').value.trim() || 'my-website').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'my-website';
  anchor.href = url;
  anchor.download = baseName + '.html';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
});
$('#clearSite').addEventListener('click', () => {
  $('#siteName').value = '';
  $('#siteType').selectedIndex = 0;
  if ($('#siteStyle')) $('#siteStyle').value = 'ai';
  if ($('#siteGoal')) $('#siteGoal').value = 'leads';
  $('#siteBrief').value = '';
  $('#siteContact').value = '';
  $('#siteHeadline').value = '';
  $('#siteButton').value = '';
  $('#siteAccent').value = '#6d5dfc';
  ['service1Title','service1Text','service2Title','service2Text','service3Title','service3Text','contactHeadline','contactText'].forEach(id => { $('#' + id).value = ''; });
  generatedSiteHtml = '';
  generatedSiteDesign = null;
  $('#sitePreview').srcdoc = window.NovaBuildI18n?.getLanguage() === 'en' ? '<html lang="en" dir="ltr"><body style="font-family:Arial,system-ui;padding:32px;color:#526079;background:#f7f8fc"><h2>Your website will appear here</h2><p>Describe your business and create a first draft.</p></body></html>' : '<html lang="he" dir="rtl"><body style="font-family:Arial,system-ui;padding:32px;color:#526079;background:#f7f8fc;text-align:right"><h2>האתר שלך יופיע כאן</h2><p>ספר לי על העסק ולחץ על „תכין לי טיוטה”.</p></body></html>';
  $('#previewStatus').textContent = window.NovaBuildI18n?.getLanguage() === 'en' ? 'Your website will appear here' : 'האתר שלך יופיע כאן';
  $('#downloadSite').disabled = true;
  $('#siteOutput').classList.add('hidden');
});

async function generateWebsiteCopyWithAI(payload) {
  if (!window.NovaBuildAuth?.generateWebsiteWithAI) {
    throw new Error('שירות החשבון עדיין נטען. רענן את העמוד ונסה שוב.');
  }
  return window.NovaBuildAuth.generateWebsiteWithAI(payload);
}

async function callBusinessAgent(mode, payload) {
  if (!window.NovaBuildAuth?.runBusinessAgent) {
    throw new Error('שירות החשבון עדיין נטען. רענן את העמוד ונסה שוב.');
  }
  const data = await window.NovaBuildAuth.runBusinessAgent(mode, payload);
  if (!data.result || typeof data.result !== 'string') {
    throw new Error(data.error || 'ה-AI החזיר תשובה ריקה או לא תקינה. נסה שוב.');
  }
  return data.result;
}
function showAgentResult(id, heading, result) {
  const output = document.getElementById(id);
  output.replaceChildren();
  const title = document.createElement('h3'); title.textContent = heading;
  const body = document.createElement('div'); body.style.whiteSpace = 'pre-wrap'; body.textContent = result;
  output.append(title, body); output.classList.remove('hidden');
}
$('#makeMarketing').addEventListener('click', async () => {
  const button = $('#makeMarketing');
  const profile = await window.NovaBuildAuth?.getGenerationProfile?.().catch(() => null);
  const business = $('#marketingBusiness').value.trim() || profile?.business_name || '';
  const audience = $('#marketingAudience').value.trim() || profile?.target_audience || '';
  const offer = $('#marketingOffer').value.trim() || profile?.services || profile?.description || '';
  const goal = $('#marketingGoal').value;
  const channel = $('#marketingChannel').value;
  const budget = $('#marketingBudget').value;
  if (!business || !offer) {
    renderOutput('marketingOutput', 'צריך עוד פרטים כדי לתכנן נכון', 'השלם את שם העסק ואת ההצעה שלו, או שמור אותם בפרופיל העסק. כך ה־AI יוכל לבנות תוכנית שיווק אמיתית ולא לנחש.');
    return;
  }
  button.disabled = true;
  button.textContent = 'מנהל השיווק מנתח…';
  try {
    const result = await callBusinessAgent('marketing', {
      business, audience, goal, budget: '₪' + budget, offer, platforms: [channel]
    });
    showAgentResult('marketingOutput', 'תוכנית שיווק שנבנתה עבור ' + business, result);
  } catch (error) {
    renderOutput('marketingOutput', 'לא הצלחנו ליצור תוכנית', error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'בנה תוכנית שיווק עם AI';
  }
});
$('#runGrowthAI').addEventListener('click', async () => {
  const button = $('#runGrowthAI'), status = $('#growthStatus');
  const business = $('#growthBusiness').value.trim(), audience = $('#growthAudience').value.trim(), offer = $('#growthOffer').value.trim();
  if (!business || !offer) { status.textContent = 'מלא לפחות את שם העסק ואת ההצעה שלו.'; return; }
  const platforms = $$('.growth-platform:checked').map(el => el.value);
  button.disabled = true; status.textContent = 'סוכן השיווק מנתח את העסק ובונה תוכנית…';
  try {
    const result = await callBusinessAgent('marketing', { business, audience, goal: $('#growthGoal').value, budget: $('#growthBudget').value, offer, platforms });
    showAgentResult('growthOutput', 'תוכנית השיווק שלך', result); status.textContent = 'התוכנית מוכנה. עדיין לא פורסמו מודעות ולא בוצעה הוצאה.';
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});
$('#runLeadAI').addEventListener('click', async () => {
  const button = $('#runLeadAI'), status = $('#leadBotStatus');
  const message = $('#leadMessage').value.trim(), business = $('#leadBusiness').value.trim();
  if (!message || !business) { status.textContent = 'מלא את פרטי העסק ואת הודעת הלקוח.'; return; }
  button.disabled = true;
  status.textContent = 'סוכן הלידים מנתח את הפנייה וכותב תשובה…';
  try {
    const result = await callBusinessAgent('lead', {
      business,
      message,
      context: $('#leadContext').value.trim(),
      intent: $('#leadIntent').value,
      channel: $('#leadChannel')?.value || 'WhatsApp'
    });
    showAgentResult('leadBotOutput', 'ניתוח הליד ותשובה מוצעת', result);
    const actions = document.createElement('div');
    actions.className = 'builder-actions';
    const copy = document.createElement('button');
    copy.className = 'secondary';
    copy.type = 'button';
    copy.textContent = 'העתק תשובה';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(result); copy.textContent = 'הועתק'; }
      catch { status.textContent = 'העתקה אוטומטית לא זמינה בדפדפן הזה.'; }
    });
    actions.append(copy);

    const phoneField = $('#leadPhone');
    const phone = phoneField ? phoneField.value.trim() : '';
    if (phone) {
      const whatsapp = document.createElement('button');
      whatsapp.className = 'primary';
      whatsapp.type = 'button';
      whatsapp.textContent = 'פתח WhatsApp עם תשובה מוכנה';
      whatsapp.addEventListener('click', () => {
        let digits = phone.replace(/\D/g, '');
        if (digits.startsWith('0')) digits = '972' + digits.slice(1);
        if (!/^[1-9]\d{7,14}$/.test(digits)) {
          status.textContent = 'מספר הטלפון אינו תקין. הזן מספר עם קידומת מדינה או מספר ישראלי שמתחיל ב־0.';
          return;
        }
        const url = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(result);
        window.open(url, '_blank', 'noopener,noreferrer');
      });
      actions.append(whatsapp);
    }
    $('#leadBotOutput').append(actions);
    status.textContent = phone
      ? 'התשובה מוכנה. אפשר להעתיק או לפתוח שיחת WhatsApp; ההודעה לא נשלחת עד שתלחץ Send ב-WhatsApp.'
      : 'התשובה מוכנה לבדיקה. היא לא נשלחה ללקוח. אפשר להוסיף מספר כדי לפתוח WhatsApp עם הטיוטה.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
$('#runSecurityAI').addEventListener('click', async () => {
  const button = $('#runSecurityAI'), status = $('#securityStatus');
  const details = $('#securityDetails').value.trim();
  if (!details) { status.textContent = 'הוסף כתובת אתר או תיאור של המערכת.'; return; }
  button.disabled = true; status.textContent = 'מכין הערכת סיכונים ורשימת בדיקות…';
  try {
    const result = await callBusinessAgent('security', { target: $('#securityTarget').value, details, concerns: $('#securityConcerns').value.trim() });
    showAgentResult('securityOutput', 'הערכת אבטחה ותוכנית פעולה', result);
    status.textContent = 'ההערכה מוכנה. לא בוצעה סריקה חיה של האתר.';
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});

$('#planAds').addEventListener('click', async () => {
  const button = $('#planAds');
  const budget = Number($('#adBudget').value);
  if (!Number.isFinite(budget) || budget < 0) { $('#adBudget').focus(); return; }
  const channels = $('.check-list input:checked').map(input => input.value || input.parentElement.textContent.trim());
  if (!channels.length) {
    renderOutput('adsOutput', 'בחר לפחות ערוץ פרסום אחד', 'סמן את הפלטפורמות שתרצה שמנהל השיווק ישקול בתוכנית.');
    return;
  }
  const profile = await window.NovaBuildAuth?.getGenerationProfile?.().catch(() => null);
  const business = profile?.business_name || 'העסק שלי';
  const offer = profile?.services || profile?.description || 'הצע תוכנית ראשונית ובקש פרטים שחסרים לפני המלצה על תקציב.';
  button.disabled = true;
  button.textContent = 'מנתח ערוצים ותקציב…';
  try {
    const result = await callBusinessAgent('ads', {
      business,
      audience: profile?.target_audience || '',
      goal: $('#adGoal').value,
      budget: '₪' + budget,
      offer,
      platforms: channels
    });
    showAgentResult('adsOutput', 'תוכנית פרסום רב־ערוצית · ' + business, result);
  } catch (error) {
    renderOutput('adsOutput', 'לא הצלחנו לבנות את התוכנית', error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'בנה תוכנית פרסום עם AI';
  }
});
$('#proInterestButton')?.addEventListener('click', () => {
  const status = $('#proInterestStatus');
  if (window.NovaBuildAuth?.isPro?.()) {
    status.textContent = 'חשבון Pro פעיל. אפשר להמשיך לכלי Pro.';
  } else {
    status.textContent = 'חבילת Pro נמצאת בהכנה. כרגע אין סליקה פעילה ולא ניתן לבצע רכישה. החשבון החינמי נשאר פתוח לשימוש.';
  }
});

// The store's product form (#addProduct / #productForm) is handled only by ecommerce.js, which saves to Supabase.
// An older demo handler here reset the form before the real save read it, so products were sent with an empty name.

$('#addLead').addEventListener('click', () => {
  $('#leadForm').classList.toggle('hidden');
  if (!$('#leadForm').classList.contains('hidden')) $('#leadName').focus();
});
$('#leadForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#leadName').value.trim(), source = $('#leadSource').value.trim();
  if (!name || !source) return;
  const row = document.createElement('tr');
  const nameCell = document.createElement('td'); nameCell.textContent = name;
  const sourceCell = document.createElement('td'); sourceCell.textContent = source;
  const stageCell = document.createElement('td');
  const tag = document.createElement('span'); tag.className = 'tag green-tag'; tag.textContent = 'חדש';
  stageCell.append(tag); row.append(nameCell, sourceCell, stageCell); $('#leadRows').append(row);
  event.target.reset(); event.target.classList.add('hidden');
});

const seoChecks = $$('#seoChecklist input[type="checkbox"]');
function updateSeoProgress() {
  const complete = seoChecks.filter(input => input.checked).length;
  $('#seoCount').textContent = complete + ' of ' + seoChecks.length + ' complete';
  $('#seoProgress').style.width = (complete / seoChecks.length * 100) + '%';
}
seoChecks.forEach(input => input.addEventListener('change', updateSeoProgress));
updateSeoProgress();
// External audit data stays out of AI prompts. A user explicitly reviews these fields before creating a separate local draft.
window.NovaExternalDraft = ({name,description,services,phone}) => {
  startNewProject();resetWebsiteResult();
  ['siteImage','siteImageAbout','siteImageAmbience','siteImageService1','siteImageService2','siteImageService3','siteImageService1For','siteImageService2For','siteImageService3For','siteHeadline','siteButton','siteWhatsapp','siteInstagram','siteWaMessage','siteAddress','siteHours','siteTestimonials','service1Title','service1Text','service2Title','service2Text','service3Title','service3Text','contactHeadline','contactText'].forEach(id=>{const el=$('#'+id);if(el)el.value='';});
  $('#siteGallery').value='[]';$('#siteType').value='Business website';$('#siteStyle').value='ai';$('#siteTheme').value='';
  $('#siteName').value=String(name||'').slice(0,80);
  $('#siteBrief').value=[description,services].filter(Boolean).join(' · ').slice(0,1800);
  $('#siteContact').value=String(phone||'').slice(0,200);
  generateWebsite(true);
  autoSaveProject(600);
};
