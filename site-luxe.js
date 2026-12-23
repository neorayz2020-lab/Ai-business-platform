/* NovaBuild AI: "Luxe" website renderer — the default look for websites made by the website builder bot.
   Original design (no third-party brand or code): full-screen photographic hero, serif display type,
   editorial split sections, dark "why us" band, photo call-to-action, two-column FAQ and a refined contact block.
   Output is ONE self-contained HTML page with NO JavaScript (published sites run under a script-free CSP);
   every animation is CSS-only and switched off for prefers-reduced-motion.
   All text passed in is escaped here. Images must be https URLs (checked by NovaBuildThemes.safeImage). */
(() => {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cssUrl = u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || '')) ? String(u) : '';
  const two = i => String(i + 1).padStart(2, '0');

  function build(d) {
    const he = d.lang === 'he';
    const t = (h, e) => he ? h : e;
    const DS=window.NovaBuildDesignSystem; const recipe=DS && d.recipe ? DS.normalize(d.recipe,d.designStyle) : null; const v = recipe ? DS.colors(recipe) : d.colors;
    const img = d.images || {};
    const display = he ? '"Frank Ruhl Libre","David Libre",Georgia,serif' : '"' + (d.serif || 'Cormorant Garamond') + '","Cormorant Garamond",Georgia,serif';
    const body = he ? '"Assistant","Heebo",system-ui,sans-serif' : '"Inter","DM Sans",system-ui,sans-serif';
    const fonts = 'https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@300;400;500;700&family=Assistant:wght@300;400;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Playfair+Display:wght@400;500&family=Inter:wght@300;400;500;600&display=swap';
    const href = esc(d.contactHref || '#contact');
    const ext = /^https?:/i.test(d.contactHref || '') ? ' target="_blank" rel="noopener"' : '';
    const button = esc(d.button);
    const list = (arr, n) => (Array.isArray(arr) ? arr : []).filter(x => x && (x.title || x.question)).slice(0, n);
    const services = list(d.services, 3), benefits = list(d.benefits, 3), reasons = list(d.reasons, 3);
    const storeMode = /online store|חנות|e-?commerce/i.test(String(d.siteType || ""));
    const products = storeMode && Array.isArray(d.products) ? d.products.filter(p => p && p.name && p.description).slice(0, 8) : [];
    const layout = ['split','centered','editorial'].includes(d.layout) ? d.layout : 'editorial';
    const style = ['luxury','editorial','minimal','corporate','architectural'].includes(d.designStyle) ? d.designStyle : 'editorial';
    const effectiveLayout=recipe ? (DS.heroes[recipe.hero]==='split'?'split':(['centered','minimal','stacked'].includes(DS.heroes[recipe.hero])?'centered':'editorial')) : layout;
    const splitPhoto = !recipe && effectiveLayout === 'split' && /^https:\/\//i.test(String(img.hero || ''));
    const browseAnchor = storeMode ? (products.length ? '#products' : '#contact') : (services.length ? '#services' : '#about');
    const browseText = storeMode && products.length ? t('לקולקציה','Shop the collection') : t('לגלות עוד','Discover more');
    const highlights = list(d.highlights, 4), steps = list(d.steps, 3), faqs = list(d.faqs, 4);
    const badges = (Array.isArray(d.badges) ? d.badges : []).filter(Boolean).slice(0, 3);
    const galleryImages = (Array.isArray(img.gallery) ? img.gallery : []).filter(u => /^https:\/\//i.test(String(u || ''))).slice(0, 8);
    const why = reasons.length ? reasons : benefits;

    const heroBg = recipe && cssUrl(img.hero) ? '--recipe-photo:url(\'' + esc(cssUrl(img.hero)) + '\')' : img.hero && !splitPhoto
      ? 'background-image:linear-gradient(' + (he ? '270deg' : '90deg') + ',rgba(8,8,10,.78) 0%,rgba(8,8,10,.45) 48%,rgba(8,8,10,.12) 100%),linear-gradient(0deg,rgba(8,8,10,.55),transparent 45%),url(\'' + cssUrl(img.hero) + '\')'
      : '';
    const aboutBg = cssUrl(img.about) ? 'background-image:linear-gradient(0deg,rgba(8,8,12,.90),rgba(8,8,12,.66)),url(\'' + esc(cssUrl(img.about)) + '\')' : '';
    const ambBg = img.ambience ? 'background-image:linear-gradient(0deg,rgba(8,8,10,.62),rgba(8,8,10,.62)),url(\'' + cssUrl(img.ambience) + '\')' : '';

    const nav = '<header class="nav"><a class="brand" href="#top">' + (cssUrl(d.logoUrl)?'<img style="max-height:48px;width:auto" src="'+esc(d.logoUrl)+'" alt="'+esc(d.name)+'">':esc(d.name)) + '</a><nav class="links" aria-label="' + t('ניווט', 'Navigation') + '">'
      + (storeMode ? (products.length ? '<a href="#products">' + t('הקולקציה', 'Collection') + '</a>' : '') : (services.length ? '<a href="#services">' + t('שירותים', 'Services') + '</a>' : ''))
      + '<a href="#about">' + t('אודות', 'About') + '</a>'
      + (galleryImages.length ? '<a href="#gallery">' + t('גלריה', 'Gallery') + '</a>' : '')
      + (faqs.length ? '<a href="#faq">' + t('שאלות', 'FAQ') + '</a>' : '') + '<a href="#contact">' + t('צור קשר', 'Contact') + '</a></nav>'
      + '<a class="btn btn-sm" href="' + href + '"' + ext + '>' + button + '</a></header>';

    const hero = '<section class="hero hero--' + effectiveLayout + ' style--' + style + (img.hero ? ' has-photo' : '') + (splitPhoto ? ' has-split-photo' : '') + (storeMode ? ' shop-hero' : '') + '" id="top"' + (heroBg ? ' style="' + heroBg + '"' : '') + '>'
      + (img.hero ? '' : '<span class="hero-mono" aria-hidden="true">' + esc(d.monogram) + '</span>')
      + '<div class="hero-inner"><p class="kicker">' + esc(d.eyebrow) + '</p><h1>' + esc(d.headline) + '</h1>'
      + '<p class="lede">' + esc(d.subheadline) + '</p><div class="actions"><a class="btn" href="' + href + '"' + ext + '>' + button + '</a>'
      + (browseAnchor === (d.contactHref || '#contact') ? '' : '<a class="btn btn-ghost" href="' + browseAnchor + '">' + browseText + '</a>') + '</div></div>'
      + (recipe && cssUrl(img.hero) ? '<div class="recipe-visual" aria-hidden="true"></div>' : '')
      + (splitPhoto ? '<figure class="hero-split-photo"><img src="' + esc(img.hero) + '" alt="" fetchpriority="high" decoding="async"></figure>' : '')
      + (badges.length ? '<ul class="hero-badges">' + badges.map(b => '<li>' + esc(b) + '</li>').join('') + '</ul>' : '')
      + '</section>';

    const marqueeItems = (services.length ? services.map(s => s.title) : badges).filter(Boolean);
    const marqueeRun = marqueeItems.map(x => '<span>' + esc(x) + '</span><i>✦</i>').join('');
    const marquee = marqueeItems.length ? '<div class="marquee" aria-hidden="true"><div class="track">' + marqueeRun + marqueeRun + marqueeRun + marqueeRun + '</div></div>' : '';

    const hl = highlights.length ? '<div class="hl">' + highlights.map((h, i) => '<div><b>' + two(i) + '</b><h3>' + esc(h.title) + '</h3><p>' + esc(h.text) + '</p></div>').join('') + '</div>' : '';
    const about = '<section class="about'+(aboutBg?' has-section-photo':'')+'" id="about"'+(aboutBg?' style="'+aboutBg+'"':'')+'><div class="wrap about-grid">'
      + (aboutBg ? ''
        : '<div class="about-photo about-art" aria-hidden="true"><span>' + esc(d.monogram) + '</span></div>')
      + '<div class="about-copy"><p class="kicker dark">' + t('הסיפור שלנו', 'Our story') + '</p><h2>' + esc(d.aboutTitle) + '</h2><p class="big">' + esc(d.aboutText) + '</p>' + hl + '</div></div></section>';

    const servicesHtml = services.length ? '<section class="services" id="services"><div class="wrap"><div class="head"><p class="kicker dark">' + t('מה אנחנו עושים', 'What we do') + '</p><h2>' + esc(d.servicesTitle) + '</h2></div>'
      + '<div class="cards">' + services.map((s, i) => { const si = cssUrl((Array.isArray(img.services) ? img.services : [])[i]); return '<article class="card' + (si ? ' has-img' : '') + '"' + (si ? ' style="background-image:linear-gradient(180deg,rgba(8,8,12,.60),rgba(8,8,12,.92)),url(\'' + esc(si) + '\')"' : '') + '>'  + '<span class="num">' + two(i) + '</span><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p><a href="' + href + '"' + ext + ' class="more">' + t('לפרטים', 'Enquire') + ' <span aria-hidden="true">' + (he ? '←' : '→') + '</span></a></article>'; }).join('') + '</div></div></section>' : '';

    const productsHtml = products.length ? '<section class="products" id="products"><div class="wrap"><div class="head"><p class="kicker dark">' + t('הקולקציה שלנו', 'Our collection') + '</p><h2>' + t('מוצרים נבחרים', 'Featured products') + '</h2><p class="muted">' + t('מוצרי הדגמה — יש לאשר מחירים, מלאי ותמונות לפני פרסום.', 'Demo products — confirm prices, inventory and imagery before publishing.') + '</p></div><div class="product-grid">' + products.map((p, i) => { const price = Number(p.price); const priceText = price > 0 ? (String(p.currency || 'ILS').toUpperCase() === 'ILS' ? '₪' + price.toLocaleString('he-IL') : price.toLocaleString('en-US') + ' ' + esc(p.currency || '')) : t('מחיר בבירור', 'Price on request'); const photo = /^https:\/\//i.test(String(p.image || '')) ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '<div class="product-placeholder" aria-hidden="true">' + esc(String(p.category || 'NB').slice(0, 2)) + '</div>'; return '<article class="product-card">' + photo + '<div class="product-info"><span class="product-category">' + esc(p.category || t('מוצר נבחר', 'Featured')) + '</span><h3>' + esc(p.name) + '</h3><p>' + esc(p.description) + '</p><div class="product-buy"><strong>' + priceText + '</strong><a class="btn btn-sm" href="' + href + '"' + ext + '>' + t('לפרטים ולהזמנה', 'Enquire / order') + '</a></div><small class="product-sku">' + t('מק״ט הדגמה: ', 'Demo SKU: ') + esc(p.sku || ('DEMO-' + (i + 1))) + '</small></div></article>'; }).join('') + '</div></div></section>' : '';

    const galleryHtml = galleryImages.length ? '<section class="gallery" id="gallery"><div class="wrap"><div class="head"><p class="kicker dark">' + t('העבודות שלנו', 'Our work') + '</p><h2>' + t('גלריית עבודות', 'Project gallery') + '</h2></div><div class="gallery-grid">' + galleryImages.map((u, i) => '<figure><img src="' + esc(u) + '" alt="' + esc(t('תמונה מגלריית העסק ', 'Business gallery image ') + (i + 1)) + '" loading="lazy" decoding="async"></figure>').join('') + '</div></div></section>' : '';

    const whyHtml = why.length ? '<section class="why"><div class="wrap why-grid"><div class="why-head"><p class="kicker">' + t('למה אנחנו', 'Why us') + '</p><h2>' + esc(d.benefitsTitle) + '</h2></div><ol class="why-list">'
      + why.map((r, i) => '<li><span class="num">' + two(i) + '</span><div><h3>' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p></div></li>').join('') + '</ol></div></section>' : '';

    // Reviews: only what the owner typed in (never generated).
    const reviews = (Array.isArray(d.testimonials) ? d.testimonials : []).filter(r => r && r.text).slice(0, 6);
    const reviewsHtml = reviews.length ? '<section class="reviews" id="reviews"><div class="wrap"><div class="head"><p class="kicker dark">' + t('לקוחות מספרים', 'Client stories') + '</p><h2>' + t('מה אומרים עלינו', 'What clients say') + '</h2></div><div class="rv-grid">'
      + reviews.map(r => '<figure class="rv"><span class="rv-stars" aria-hidden="true">★★★★★</span><blockquote>' + esc(r.text) + '</blockquote>' + (r.name ? '<figcaption>' + esc(r.name) + '</figcaption>' : '') + '</figure>').join('') + '</div></div></section>' : '';
    const hours = (Array.isArray(d.hours) ? d.hours : []).filter(Boolean).slice(0, 7);
    const address = String(d.address || '').trim().slice(0, 140);
    const infoHtml = (hours.length || address) ? '<div class="info">'
      + (address ? '<div class="info-box"><span>' + t('כתובת', 'Address') + '</span><p>' + esc(address) + '</p><div class="nav-links"><a href="https://waze.com/ul?q=' + encodeURIComponent(address) + '&navigate=yes" target="_blank" rel="noopener">Waze</a><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) + '" target="_blank" rel="noopener">Google Maps</a></div></div>' : '')
      + (hours.length ? '<div class="info-box"><span>' + t('שעות פתיחה', 'Opening hours') + '</span><ul>' + hours.map(h => '<li>' + esc(h).replace(/(\d[\d:.\s–-]*\d)/g, '<bdi dir="ltr">$1</bdi>') + '</li>').join('') + '</ul></div>' : '') + '</div>' : '';
    const processHtml = steps.length ? '<section class="process"><div class="wrap"><div class="head"><p class="kicker dark">' + t('איך זה עובד', 'How it works') + '</p><h2>' + esc(d.processTitle) + '</h2></div><ol class="steps">'
      + steps.map((s, i) => '<li><span class="dot">' + two(i) + '</span><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p></li>').join('') + '</ol></div></section>' : '';

    const ctaHtml = d.ctaTitle ? '<section class="cta-photo' + (img.ambience ? ' has-photo' : '') + '"' + (ambBg ? ' style="' + ambBg + '"' : '') + '><div class="wrap"><h2>' + esc(d.ctaTitle) + '</h2>'
      + (d.ctaText ? '<p>' + esc(d.ctaText) + '</p>' : '') + '<a class="btn btn-light" href="' + href + '"' + ext + '>' + button + '</a></div></section>' : '';

    const faqHtml = faqs.length ? '<section class="faq" id="faq"><div class="wrap faq-grid"><div><p class="kicker dark">' + t('שאלות ותשובות', 'Questions') + '</p><h2>' + esc(d.faqTitle) + '</h2><p class="muted">' + t('לא מצאתם תשובה? נשמח לענות אישית.', "Can't find an answer? We're happy to help.") + '</p></div><div class="qa">'
      + faqs.map((f, i) => '<details' + (i === 0 ? ' open' : '') + '><summary>' + esc(f.question) + '</summary><p>' + esc(f.answer) + '</p></details>').join('') + '</div></div></section>' : '';

    // WhatsApp: the owner's own number (not only when the main button is WhatsApp), opening with a ready message.
    const waNum = String(d.whatsapp || '').replace(/\D/g, '');
    const waMsg = d.whatsappMessage || t('היי, אני מתעניין ב' + (services[0]?.title || d.name || 'השירות שלכם'), "Hi, I'm interested in " + (services[0]?.title || d.name || 'your services'));
    const waHref = /^\d{9,15}$/.test(waNum) ? 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(waMsg) : (/wa\.me/i.test(d.contactHref || '') ? String(d.contactHref).split('?')[0] + '?text=' + encodeURIComponent(waMsg) : '');
    const igUser = String(d.instagram || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
    const igHref = /^[A-Za-z0-9._]{1,30}$/.test(igUser) ? 'https://www.instagram.com/' + igUser + '/' : '';
    const waSvg = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
    const igSvg = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none"/></svg>';
    const socialRow = (waHref || igHref) ? '<div class="social-row">'
      + (waHref ? '<a class="soc soc-wa" href="' + esc(waHref) + '" target="_blank" rel="noopener">' + waSvg + '<span>' + t('שלחו הודעה בוואטסאפ', 'Message us on WhatsApp') + '</span></a>' : '')
      + (igHref ? '<a class="soc soc-ig" href="' + esc(igHref) + '" target="_blank" rel="noopener">' + igSvg + '<span>@' + esc(igUser) + '</span></a>' : '') + '</div>' : '';
    // "Leave your details" form. In the editor preview it does nothing; publish-site.js sets the real endpoint and the site's slug,
    // and supabase/functions/submit-site-lead saves the lead for the owner (it then pops up inside the app).
    // Message box that goes straight to the owner's WhatsApp: a plain GET form to wa.me (works with no scripts).
    // The customer can edit the opening message; it opens in their WhatsApp, addressed to the owner, ready to send.
    const waBox = /^\d{9,15}$/.test(waNum) ? '<form class="wa-box" action="https://wa.me/' + waNum + '" method="get" target="_blank" rel="noopener">'
      + '<div class="wa-box-head">' + waSvg + '<div><b>' + t('כתבו לנו ישירות בוואטסאפ', 'Message us directly on WhatsApp') + '</b><small>' + t('ההודעה תגיע ישר לבעל העסק', 'Goes straight to the business owner') + '</small></div></div>'
      + '<textarea name="text" rows="3" maxlength="900" aria-label="' + t('ההודעה שלך', 'Your message') + '">' + esc(waMsg) + '</textarea>'
      + '<button type="submit">' + t('שליחה בוואטסאפ', 'Send on WhatsApp') + '</button></form>' : '';
    const leadForm = '<div class="wrap"><div class="lead-wrap' + (waBox ? ' has-wa' : '') + '">' + waBox + '<div class="lead" data-novabuild-lead-form><div class="lead-head"><p class="kicker">' + t('השאירו פרטים', 'Leave your details') + '</p><h3>' + t('נחזור אליכם בהקדם', "We'll get back to you shortly") + '</h3></div>'
      + '<form data-nb-lead action="#contact" method="post" accept-charset="UTF-8"><input type="hidden" name="site_slug" value="">'
      + '<div class="lead-grid"><label>' + t('שם מלא', 'Full name') + '<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label>'
      + '<label>' + t('טלפון או מייל', 'Phone or email') + '<input name="contact" required minlength="5" maxlength="180" autocomplete="tel" inputmode="text" dir="auto"></label></div>'
      + '<label>' + t('במה נוכל לעזור? (לא חובה)', 'How can we help? (optional)') + '<textarea name="message" maxlength="900" rows="3"></textarea></label>'
      + '<div class="hp" aria-hidden="true"><label>Website<input name="company_website" tabindex="-1" autocomplete="off"></label></div>'
      + '<button class="btn" type="submit">' + t('שליחה', 'Send') + '</button><small>' + t('הפרטים נשלחים רק לבעל העסק כדי לחזור אליכם.', 'Your details go only to the business owner, to get back to you.') + '</small></form></div></div></div>';
    const contact = '<section class="contact" id="contact"><div class="wrap contact-grid"><div><p class="kicker">' + t('נשמח לשמוע מכם', "We'd love to hear from you") + '</p><h2>' + esc(d.contactHeading) + '</h2><p class="lede">' + esc(d.contactText) + '</p></div>'
      + '<div class="contact-side">' + (d.detailsHtml || '') + infoHtml + socialRow + '<a class="btn btn-light" href="' + href + '"' + ext + '>' + button + '</a></div></div>' + leadForm + '</section>';

    // Accessibility statement (Israeli standard 5568 / WCAG 2.0 AA) — have the wording reviewed before launch.
    const a11y = '<details class="a11y"><summary>' + t('הצהרת נגישות', 'Accessibility statement') + '</summary><p>' + (he
      ? 'אנו פועלים להנגיש את האתר לכלל הציבור, כולל אנשים עם מוגבלות, בהתאם לתקן הישראלי 5568 (WCAG 2.0 ברמה AA). באתר: ניווט מלא במקלדת, קישור דילוג לתוכן, כותרות מסודרות, טקסט חלופי לתמונות, טופס עם תוויות ועצירת אנימציות למי שהגדיר הפחתת תנועה. נתקלתם בבעיית נגישות? נשמח לשמוע ולתקן — פנו אלינו דרך פרטי הקשר באתר.'
      : 'We aim to make this website accessible to everyone, including people with disabilities, following WCAG 2.0 level AA: full keyboard navigation, a skip link, structured headings, image descriptions, a labelled contact form and reduced motion when requested. Found a problem? Please contact us using the details on this page.') + '</p></details>';
    // Stock photos under CC BY need a visible credit (name + licence + link to the source).
    const creditsHtml = (Array.isArray(d.credits) ? d.credits : []).filter(c => c && c.license).slice(0, 3).map(c =>
      '<small class="photo-credit">' + t('צילום: ', 'Photo: ') + esc(c.creator || t('לא ידוע', 'unknown')) + ' · '
      + (/^https:\/\//.test(String(c.source || '')) ? '<a href="' + esc(c.source) + '" rel="noopener nofollow" target="_blank">' + esc(c.license) + '</a>' : esc(c.license)) + '</small>').join('');
    const footer = '<footer class="foot"><div class="wrap foot-grid"><a class="brand" href="#top">' + esc(d.name) + '</a><nav><a href="#about">' + t('אודות', 'About') + '</a>' + (storeMode ? (products.length ? '<a href="#products">' + t('הקולקציה', 'Collection') + '</a>' : '') : (services.length ? '<a href="#services">' + t('שירותים', 'Services') + '</a>' : '')) + '<a href="#contact">' + t('צור קשר', 'Contact') + '</a></nav>' + a11y + '<small>© ' + new Date().getFullYear() + ' ' + esc(d.name) + ' · ' + t('כל הזכויות שמורות', 'All rights reserved') + '</small>' + creditsHtml + '</div></footer>';

    const floating = ((waHref || igHref) ? '' : '<a class="sticky" href="' + href + '"' + ext + '>' + button + '</a>')
      + (waHref ? '<a class="wa" href="' + esc(waHref) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + waSvg + '</a>' : '')
      + (igHref ? '<a class="ig' + (waHref ? '' : ' ig-solo') + '" href="' + esc(igHref) + '" target="_blank" rel="noopener" aria-label="Instagram">' + igSvg + '</a>' : '');

    const DARK_LUXE_CSS = `
/* ===== Dark luxe all the way down: the sections under the hero keep the hero's dark, premium look ===== */
body{--deep:color-mix(in srgb,var(--dark) 52%,#060606);--deep2:color-mix(in srgb,var(--dark) 74%,#0c0c0c);--gold:color-mix(in srgb,var(--accent),white 28%);background:var(--deep)}
.about,.services,.gallery,.reviews,.process,.faq{--paper:var(--deep);--surface:rgba(255,255,255,.05);--soft:var(--deep2);--ink:#f5f0e9;--muted:rgba(245,240,233,.68);--line:rgba(255,255,255,.11);color:var(--ink);position:relative;overflow:hidden;isolation:isolate}
.about,.gallery,.process{background:var(--deep)}.services,.reviews,.faq{background:var(--deep2)}
.contact{background:linear-gradient(180deg,var(--deep2),var(--deep))}
.about::before,.services::before,.reviews::before,.process::before,.faq::before{content:"";position:absolute;z-index:-1;width:70vmax;height:70vmax;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--accent),transparent 74%),transparent 70%);top:-30vmax;inset-inline-end:-30vmax;pointer-events:none;animation:orb 16s ease-in-out infinite alternate}
.services::before,.process::before{inset-inline-end:auto;inset-inline-start:-32vmax;top:auto;bottom:-34vmax;animation-duration:19s}
@keyframes orb{to{transform:translate(5vmax,6vmax) scale(1.15)}}
.services,.reviews,.faq,.why{background:linear-gradient(180deg,var(--deep) 0%,var(--deep2) 22%,var(--deep2) 78%,var(--deep) 100%)}
.why{--ink:#f5f0e9;color:#fff;position:relative;overflow:hidden}
.contact{background:linear-gradient(180deg,var(--deep) 0%,var(--deep2) 40%)}
.marquee{background:var(--deep);border-color:rgba(255,255,255,.06)}
.card.has-img{padding-top:0;overflow:hidden}.card-img{margin:0 -38px 26px;aspect-ratio:16/10;overflow:hidden;border-radius:14px 14px 0 0;position:relative}
.card-img img{width:100%;height:100%;object-fit:cover;transition:transform 1.2s cubic-bezier(.2,.7,.2,1)}
.card-img:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 45%,rgba(0,0,0,.45))}
.card:hover .card-img img{transform:scale(1.07)}
.card.has-img .num{position:absolute;margin:0;top:18px;inset-inline-end:22px;z-index:2;font-size:40px;-webkit-text-stroke:1px #fff;opacity:.9}
.card{position:relative}
.about h2,.services h2,.gallery h2,.reviews h2,.process h2,.faq h2{background:linear-gradient(115deg,#fff 35%,var(--gold) 75%,#fff);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:shine 8s ease-in-out infinite alternate}
@keyframes shine{to{background-position:100% 0}}
.kicker.dark{color:var(--gold)}
.card,.rv{background:linear-gradient(160deg,rgba(255,255,255,.08),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.1);border-top:2px solid var(--accent);border-radius:16px;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 30px 60px -34px rgba(0,0,0,.8)}
.card:hover,.rv:hover{transform:translateY(-8px);box-shadow:0 40px 80px -34px color-mix(in srgb,var(--accent),transparent 35%);border-color:color-mix(in srgb,var(--accent),transparent 40%)}
.rv{transition:transform .5s cubic-bezier(.2,.7,.2,1),box-shadow .5s}
.num{-webkit-text-stroke:1px var(--gold)}
.about-photo img{border-radius:16px;box-shadow:0 40px 90px -40px color-mix(in srgb,var(--accent),transparent 30%)}
.about-photo:after{border-radius:18px;border-color:color-mix(in srgb,var(--accent),transparent 30%)}
.gallery-grid img{border-radius:14px;transition:transform .7s cubic-bezier(.2,.7,.2,1),filter .7s;filter:saturate(.92)}.gallery-grid img:hover{transform:scale(1.03);filter:saturate(1.1)}
.dot{background:var(--deep);border-color:var(--gold);color:var(--gold);box-shadow:0 0 0 6px color-mix(in srgb,var(--accent),transparent 85%),0 0 28px color-mix(in srgb,var(--accent),transparent 55%)}
.qa details{border-color:rgba(255,255,255,.1)}.qa summary:after{color:var(--gold)}
@media (prefers-reduced-motion:reduce){.about::before,.services::before,.reviews::before,.process::before,.faq::before,.about h2,.services h2,.gallery h2,.reviews h2,.process h2,.faq h2{animation:none}}
/* small WhatsApp + Instagram buttons on the side */
.wa,.ig{inset-block-end:22px;inset-inline-start:16px;width:52px;height:52px}.wa svg{width:26px;height:26px}
.wa{background:var(--accent);border-color:color-mix(in srgb,var(--accent),white 25%);box-shadow:0 10px 26px -8px rgba(0,0,0,.55)}
.wa::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--accent);opacity:0;animation:waRing 2.6s ease-out infinite;pointer-events:none}
@keyframes waRing{0%{opacity:.7;transform:scale(.85)}100%{opacity:0;transform:scale(1.35)}}
.ig{inset-block-end:86px;inset-inline-start:20px;width:44px;height:44px;background:var(--deep2,var(--dark));border:1px solid var(--gold,var(--accent));color:var(--gold,#fff)}.ig svg{width:22px;height:22px}.ig.ig-solo{inset-block-end:22px}
@media (max-width:700px){.wa{inset-block-end:18px}.ig{inset-block-end:80px}.ig.ig-solo{inset-block-end:18px}body.has-float{padding-bottom:0}}
`;
    const css = `
:root{--paper:${v.paper};--surface:${v.surface};--ink:${v.ink};--muted:${v.muted};--accent:${v.accent};--dark:${v.dark};--soft:${v.soft};--display:${display};--body:${body};--line:color-mix(in srgb,var(--ink),transparent 86%)}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:84px}body{margin:0;background:var(--paper);color:var(--ink);font:400 17px/1.8 var(--body);-webkit-font-smoothing:antialiased;overflow-x:hidden}
img{max-width:100%;display:block}a{color:inherit}h1,h2,h3{font-family:var(--display);font-weight:400;line-height:1.08;margin:0;letter-spacing:-.01em;text-wrap:balance}
.wrap{width:min(1200px,100% - 2*max(5vw,22px));margin-inline:auto}
.kicker{display:inline-flex;align-items:center;gap:14px;margin:0 0 22px;font:600 12px/1 var(--body);letter-spacing:.32em;text-transform:uppercase;color:color-mix(in srgb,var(--accent),white 35%)}
.kicker:before{content:"";width:34px;height:1px;background:currentColor}.kicker.dark{color:var(--accent)}
html[dir=rtl] .kicker,html[dir=rtl] .hero-badges,html[dir=rtl] .links a,html[dir=rtl] .more,html[dir=rtl] .btn,html[dir=rtl] .contact-details span,html[dir=rtl] .brand{letter-spacing:.04em}html[dir=rtl] .kicker{font-size:14px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 32px;border-radius:999px;background:var(--accent);color:#fff;text-decoration:none;font:600 14px/1 var(--body);letter-spacing:.08em;border:1px solid var(--accent);transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .35s,background .35s}
.btn:hover{transform:translateY(-2px);box-shadow:0 18px 40px -16px var(--accent)}.btn-sm{min-height:42px;padding:0 22px;font-size:13px}
.btn-ghost{background:transparent;border-color:rgba(255,255,255,.55)}.btn-ghost:hover{background:rgba(255,255,255,.1);box-shadow:none}
.btn-light{background:#fff;color:var(--dark);border-color:#fff}
.nav{position:fixed;inset-inline:0;top:0;z-index:40;display:flex;align-items:center;justify-content:space-between;gap:24px;height:74px;padding:0 max(4vw,20px);color:#fff;background:color-mix(in srgb,var(--dark),transparent 22%);backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);border-bottom:1px solid rgba(255,255,255,.08)}
.brand{font:500 22px/1 var(--display);letter-spacing:.06em;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46vw}
.links{display:flex;gap:34px}.links a{font-size:13px;letter-spacing:.14em;text-decoration:none;opacity:.78;transition:opacity .25s}.links a:hover{opacity:1}
.hero{position:relative;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;justify-content:flex-end;padding:140px max(5vw,22px) 56px;color:#fff;background:radial-gradient(90% 70% at 80% 10%,color-mix(in srgb,var(--accent),transparent 55%),transparent 70%),radial-gradient(70% 60% at 0% 100%,color-mix(in srgb,var(--accent),transparent 78%),transparent 70%),linear-gradient(160deg,color-mix(in srgb,var(--dark),white 8%),var(--dark));background-size:cover;background-position:center;overflow:hidden;isolation:isolate}
.hero-mono{position:absolute;inset-inline-end:-2vw;top:50%;transform:translateY(-50%);font:400 clamp(180px,34vw,520px)/1 var(--display);color:rgba(255,255,255,.05);z-index:-1;letter-spacing:-.04em;pointer-events:none}
.hero-inner{max-width:880px;animation:up 1.1s cubic-bezier(.2,.7,.2,1) both}
.hero h1{font-size:clamp(46px,7.6vw,112px);margin-bottom:26px}
.lede{font-size:clamp(17px,1.6vw,21px);line-height:1.75;max-width:620px;margin:0 0 38px;opacity:.86}
.actions{display:flex;flex-wrap:wrap;gap:14px}
.hero-badges{list-style:none;margin:64px 0 0;padding:28px 0 0;border-top:1px solid rgba(255,255,255,.18);display:flex;flex-wrap:wrap;gap:12px 44px;font-size:13px;letter-spacing:.2em;text-transform:uppercase;opacity:.85;animation:up 1.1s .25s cubic-bezier(.2,.7,.2,1) both}
.hero-badges li:before{content:"✦";color:var(--accent);margin-inline-end:12px}
@keyframes up{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.marquee{background:var(--dark);color:#fff;overflow:hidden;padding:22px 0;white-space:nowrap;border-top:1px solid rgba(255,255,255,.06)}
.track{display:inline-flex;gap:36px;align-items:center;animation:mq 46s linear infinite;font:400 clamp(20px,2.4vw,30px)/1 var(--display);letter-spacing:.02em}
.track i{font-style:normal;color:var(--accent);font-size:.6em}@keyframes mq{to{transform:translateX(-50%)}}html[dir=rtl] .track{animation-name:mqr}@keyframes mqr{to{transform:translateX(50%)}}
section{position:relative}.about,.services,.process,.faq{padding:clamp(88px,12vw,160px) 0}
.about-grid{display:grid;grid-template-columns:.9fr 1.1fr;gap:clamp(40px,7vw,110px);align-items:center}
.about-photo{margin:0;position:relative}.about-photo img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:2px}
.about-photo:after{content:"";position:absolute;inset:26px -26px -26px 26px;border:1px solid color-mix(in srgb,var(--accent),transparent 40%);z-index:-1}html[dir=rtl] .about-photo:after{inset:26px 26px -26px -26px}
.about-art{aspect-ratio:4/5;display:grid;place-items:center;background:radial-gradient(80% 60% at 30% 20%,color-mix(in srgb,var(--accent),white 40%),transparent 60%),linear-gradient(160deg,var(--accent),var(--dark))}
.about-art span{font:400 clamp(90px,14vw,180px)/1 var(--display);color:rgba(255,255,255,.88)}
.about-copy h2,.head h2,.faq h2{font-size:clamp(36px,4.6vw,64px);margin-bottom:26px}.big{font-size:clamp(17px,1.5vw,20px);color:var(--muted);margin:0}
.hl{display:grid;grid-template-columns:1fr 1fr;gap:34px 40px;margin-top:48px;padding-top:40px;border-top:1px solid var(--line)}
.hl b{font:400 15px var(--display);color:var(--accent);letter-spacing:.1em}.hl h3{font-size:24px;margin:8px 0 6px}.hl p{margin:0;font-size:15px;color:var(--muted);line-height:1.7}
.services{background:var(--soft)}.head{max-width:760px;margin:0 auto 70px;text-align:center}.head .kicker{justify-content:center}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
.card{background:var(--surface);padding:48px 38px 40px;border-radius:2px;border-top:2px solid var(--accent);display:flex;flex-direction:column;transition:transform .5s cubic-bezier(.2,.7,.2,1),box-shadow .5s}
.card:hover{transform:translateY(-8px);box-shadow:0 40px 70px -40px color-mix(in srgb,var(--dark),transparent 30%)}
.num{font:400 54px/1 var(--display);color:transparent;-webkit-text-stroke:1px var(--accent);margin-bottom:30px}
.card h3{font-size:30px;margin-bottom:14px}.card p{margin:0 0 30px;color:var(--muted);font-size:16px;flex:1}
.more{font-size:13px;letter-spacing:.16em;text-decoration:none;color:var(--accent);font-weight:600}
.why{background:var(--dark);color:#fff;padding:clamp(88px,12vw,160px) 0}
.why-grid{display:grid;grid-template-columns:.8fr 1.2fr;gap:clamp(40px,7vw,110px)}.why h2{font-size:clamp(36px,4.6vw,64px)}
.why-list{list-style:none;margin:0;padding:0}.why-list li{display:grid;grid-template-columns:90px 1fr;gap:20px;padding:36px 0;border-top:1px solid rgba(255,255,255,.14)}.why-list li:last-child{border-bottom:1px solid rgba(255,255,255,.14)}
.why .num{-webkit-text-stroke-color:color-mix(in srgb,var(--accent),white 25%);margin:0}.why h3{font-size:28px;margin-bottom:10px}.why p{margin:0;color:rgba(255,255,255,.7)}
.steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:40px;position:relative}
.steps:before{content:"";position:absolute;top:28px;inset-inline:8%;height:1px;background:linear-gradient(90deg,transparent,var(--accent),transparent)}
.steps li{position:relative;text-align:center}.dot{display:inline-grid;place-items:center;width:56px;height:56px;border-radius:50%;background:var(--paper);border:1px solid var(--accent);color:var(--accent);font:400 18px var(--display);margin-bottom:26px}
.steps h3{font-size:26px;margin-bottom:10px}.steps p{margin:0 auto;color:var(--muted);max-width:320px;font-size:16px}
.cta-photo{padding:clamp(110px,16vw,210px) 0;text-align:center;color:#fff;background:radial-gradient(70% 90% at 50% 0%,color-mix(in srgb,var(--accent),transparent 50%),transparent 70%),var(--dark);background-size:cover;background-position:center}
.cta-photo h2{font-size:clamp(40px,6vw,88px);max-width:950px;margin:0 auto 22px}.cta-photo p{max-width:620px;margin:0 auto 40px;opacity:.85;font-size:19px}
.faq-grid{display:grid;grid-template-columns:.8fr 1.2fr;gap:clamp(40px,7vw,110px)}.muted{color:var(--muted)}
.qa details{border-bottom:1px solid var(--line);padding:26px 0}.qa details:first-child{border-top:1px solid var(--line)}
.qa summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:20px;font:400 clamp(21px,2vw,26px)/1.3 var(--display)}
.qa summary::-webkit-details-marker{display:none}.qa summary:after{content:"+";color:var(--accent);font:300 30px/1 var(--body);transition:transform .3s}.qa details[open] summary:after{transform:rotate(45deg)}
.qa p{margin:16px 0 0;color:var(--muted);max-width:640px}
.contact{background:var(--dark);color:#fff;padding:clamp(88px,12vw,150px) 0}
.contact-grid{display:grid;grid-template-columns:1.2fr .8fr;gap:clamp(40px,7vw,110px);align-items:end}.contact h2{font-size:clamp(40px,5.4vw,76px);margin-bottom:22px}.contact .lede{margin:0}
.contact-side{display:grid;gap:22px;justify-items:start}
.contact-details{list-style:none;margin:0;padding:0;display:grid;gap:0;width:100%}.contact-details li{display:flex;justify-content:space-between;gap:20px;padding:16px 0;border-bottom:1px solid rgba(255,255,255,.14)}
.contact-details span{font-size:12px;letter-spacing:.22em;text-transform:uppercase;opacity:.6}.contact-details a{text-decoration:none;font-weight:600;unicode-bidi:plaintext}
.contact [data-novabuild-lead-form]{margin-top:70px!important}
.foot{background:var(--dark);color:rgba(255,255,255,.7);padding:38px 0 46px;border-top:1px solid rgba(255,255,255,.1)}
.foot-grid{display:flex;flex-wrap:wrap;gap:18px 40px;align-items:center;justify-content:space-between}.foot .brand{color:#fff}.foot nav{display:flex;gap:26px}.foot a{text-decoration:none;font-size:13px}.foot small{font-size:12px;letter-spacing:.06em}
.foot .photo-credit{flex-basis:100%;opacity:.55;font-size:11px}.foot .photo-credit a{font-size:11px;text-decoration:underline}
.reviews{padding:clamp(80px,11vw,140px) 0;background:var(--soft)}.rv-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.rv{margin:0;padding:34px 30px;background:var(--surface);border-radius:2px;border-top:2px solid var(--accent);display:flex;flex-direction:column;gap:16px}.rv-stars{color:var(--accent);letter-spacing:.2em;font-size:14px}.rv blockquote{margin:0;font:400 clamp(19px,1.7vw,23px)/1.5 var(--display);flex:1}.rv figcaption{font-size:13px;letter-spacing:.14em;color:var(--muted);text-transform:uppercase}
.info{display:grid;gap:14px;width:100%}.info-box{padding:16px 0;border-bottom:1px solid rgba(255,255,255,.14)}.info-box span{font-size:12px;letter-spacing:.22em;text-transform:uppercase;opacity:.6}.info-box p{margin:6px 0 10px}.info-box ul{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}.nav-links{display:flex;gap:8px}.nav-links a{padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);text-decoration:none;font-size:13px;font-weight:600}
.gallery{padding:clamp(70px,10vw,130px) 0;background:var(--surface)}.product-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.product-card{overflow:hidden;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);min-width:0}.product-card>img,.product-placeholder{width:100%;aspect-ratio:4/3;object-fit:cover;background:var(--soft);display:grid;place-items:center;color:var(--accent);font:500 54px var(--display)}.product-info{padding:22px}.product-category,.product-sku{color:var(--muted);font-size:11px}.product-info h3{font:600 22px/1.25 var(--display);margin:8px 0}.product-info p{color:var(--muted);font-size:13px;min-height:44px}.product-buy{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 10px}.product-buy strong{font-size:19px}.product-sku{display:block}.gallery-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.gallery-grid figure{margin:0;overflow:hidden;background:var(--dark);aspect-ratio:4/3}.gallery-grid img{width:100%;height:100%;object-fit:cover;transition:transform .5s}.gallery-grid figure:hover img{transform:scale(1.035)}
.skip{position:fixed;top:-100px;inset-inline-start:16px;z-index:60;background:#fff;color:#111;padding:12px 18px;border-radius:10px;font-weight:700;text-decoration:none}.skip:focus{top:12px}
:focus-visible{outline:3px solid color-mix(in srgb,var(--accent),white 20%);outline-offset:3px;border-radius:4px}main:focus{outline:none}
.a11y{flex-basis:100%;font-size:13px;color:rgba(255,255,255,.7)}.a11y summary{cursor:pointer;text-decoration:underline;width:max-content}.a11y p{max-width:760px;margin:10px 0 0;line-height:1.8}
.sticky{display:none}.wa,.ig{position:fixed;inset-block-end:24px;inset-inline-start:24px;z-index:45;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:#fff;border:1px solid color-mix(in srgb,var(--accent),white 30%);box-shadow:0 18px 36px -12px rgba(0,0,0,.45);transition:transform .25s}.wa:hover,.ig:hover{transform:scale(1.07)}.ig{inset-block-end:94px;width:50px;height:50px;inset-inline-start:28px;background:var(--dark);border-color:color-mix(in srgb,var(--accent),transparent 30%)}.ig.ig-solo{inset-block-end:24px}.social-row{display:flex;flex-wrap:wrap;gap:10px}.soc{display:inline-flex;align-items:center;gap:10px;min-height:46px;padding:0 18px;border-radius:999px;text-decoration:none;font:600 14px/1 var(--body);border:1px solid rgba(255,255,255,.25);color:#fff}.soc-wa{background:var(--accent);border-color:var(--accent)}.soc svg{width:20px;height:20px}.lead-wrap{margin-top:clamp(50px,7vw,80px);display:grid;gap:20px}.lead-wrap.has-wa{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);align-items:start}.lead-wrap .lead{margin-top:0}.wa-box{display:grid;gap:14px;padding:clamp(22px,3vw,32px);border-radius:4px;background:var(--accent);color:#fff}.wa-box-head{display:flex;gap:12px;align-items:center}.wa-box-head svg{width:34px;height:34px;flex:none}.wa-box-head b{display:block;font:500 clamp(20px,2vw,26px)/1.2 var(--display)}.wa-box-head small{opacity:.8;font-size:13px}.wa-box textarea{width:100%;padding:14px;border-radius:4px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.15);color:#fff;font:inherit;font-size:16px;resize:vertical}.wa-box button{min-height:52px;border:0;border-radius:999px;background:#fff;color:var(--dark);font:700 15px/1 var(--body);cursor:pointer}.lead{margin-top:clamp(50px,7vw,80px);padding:clamp(24px,4vw,44px);border:1px solid rgba(255,255,255,.14);border-radius:4px;background:rgba(255,255,255,.04)}.lead h3{font-size:clamp(28px,3.4vw,44px);margin-bottom:26px}.lead form{display:grid;gap:16px}.lead-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.lead label{display:grid;gap:8px;font-size:14px;color:rgba(255,255,255,.8)}.lead input,.lead textarea{width:100%;padding:15px 16px;border-radius:4px;border:1px solid rgba(255,255,255,.22);background:rgba(0,0,0,.18);color:#fff;font:inherit;font-size:16px}.lead input:focus,.lead textarea:focus{border-color:var(--accent);outline:none}.lead textarea{resize:vertical}.lead .btn{justify-self:start;cursor:pointer}.lead small{opacity:.6;font-size:12px}.lead{position:relative}.hp{position:absolute;inset-inline-start:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0;pointer-events:none}
@supports (animation-timeline:view()){.about-grid>*,.card,.why-list li,.steps li,.qa details,.head,.cta-photo .wrap{animation:rise both linear;animation-timeline:view();animation-range:entry 0% cover 28%}@keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}}
@media (max-width:900px){.links{display:none}.about-grid,.why-grid,.faq-grid,.contact-grid{grid-template-columns:1fr}.cards,.steps{grid-template-columns:1fr}.gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.rv-grid{grid-template-columns:1fr}.steps:before{display:none}
.hero{padding-top:120px}.hero-badges{margin-top:40px;gap:10px 26px}.about-photo:after{inset:16px -12px -12px 16px}html[dir=rtl] .about-photo:after{inset:16px 16px -12px -12px}.hl{grid-template-columns:1fr}.why-list li{grid-template-columns:64px 1fr}.num{font-size:42px}}
@media (max-width:700px){.nav .btn-sm{display:none}.sticky{display:flex;position:fixed;inset-inline:14px;inset-block-end:14px;z-index:44;min-height:54px;align-items:center;justify-content:center;border-radius:999px;background:var(--accent);color:#fff;text-decoration:none;font:600 15px var(--body);letter-spacing:.06em;box-shadow:0 18px 34px -12px rgba(0,0,0,.5)}.wa{inset-block-end:82px}.ig{inset-block-end:150px}.ig.ig-solo{inset-block-end:82px}.lead-grid{grid-template-columns:1fr}.lead-wrap.has-wa{grid-template-columns:1fr}body{padding-bottom:84px}}
/* Embedded photos: no decorative frames, edge-to-edge gallery, photos that bleed to the screen edge on phones */
.about-photo:after{display:none!important}.about-photo img{border-radius:0!important;box-shadow:none!important}
.card-img{border-radius:0!important}
.gallery{overflow-x:clip}.gallery>.wrap>.gallery-grid{width:100vw;margin-inline:calc(50% - 50vw);gap:3px}.gallery-grid figure{border-radius:0}.gallery-grid img{border-radius:0!important}
@media (min-width:901px){.gallery-grid figure:first-child{grid-column:span 2;grid-row:span 2;aspect-ratio:auto}}
@media (max-width:900px){.about-photo{margin-inline:calc(-1 * max(5vw,22px))}.about-photo img{aspect-ratio:4/3}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*:before,*:after{animation:none!important;transition:none!important}}
`;
    const layoutCss = `
body.design--minimal,body.design--corporate{background:var(--paper)}
body.design--minimal :is(.about,.services,.gallery,.reviews,.process,.faq),body.design--corporate :is(.about,.services,.gallery,.reviews,.process,.faq){--ink:#181c23;--muted:#414854;--surface:#fff;--line:#d2d7dc;background:#f8fafc;color:var(--ink)}
body.design--minimal :is(.about,.services,.gallery,.reviews,.process,.faq) h2,body.design--corporate :is(.about,.services,.gallery,.reviews,.process,.faq) h2{background:none;color:var(--ink);animation:none}
body.design--minimal h1,body.design--minimal h2,body.design--minimal h3,body.design--corporate h1,body.design--corporate h2,body.design--corporate h3{font-family:var(--body);font-weight:700}
body.design--minimal .nav{position:relative;background:#fff;color:#161c24}body.design--minimal .nav .btn{color:#fff}
body.design--corporate .cards{gap:10px}.design--corporate .card,.design--minimal .card{border-radius:0;background:#fff;box-shadow:none}.design--corporate .card.has-img,.design--minimal .card.has-img{background-color:#373b40}
body.design--minimal .hero{min-height:65svh}.design--architectural .nav{border-bottom:2px solid var(--accent)}.design--architectural .cards{grid-template-columns:repeat(2,minmax(0,1fr))}
body.design--editorial .nav{height:88px}.design--editorial .card{border-radius:0}
body.design--luxury .hero{min-height:100svh}.design--luxury .links{letter-spacing:.08em}
@media(max-width:700px){.design--architectural .cards{grid-template-columns:1fr}body.design--minimal .hero{padding-top:42px}body.design--editorial .nav{height:68px}}

.card.has-img{padding:clamp(30px,5vw,52px);min-height:360px;background-position:center;background-size:cover;border:0;border-radius:0;box-shadow:none;color:#fff;isolation:isolate}
.about.has-section-photo{background-position:center;background-size:cover;color:#fff}.about.has-section-photo .about-grid{display:block;max-width:860px}.about.has-section-photo :is(h2,h3,p,b){color:#fff!important;background:none!important}.card.has-img .num{position:static;margin:0 0 18px}.card.has-img h3,.card.has-img p,.card.has-img .more{color:#fff}.card.has-img .num{-webkit-text-stroke-color:#fff}
.card.has-img:hover{transform:none;box-shadow:none}

.hero--centered{text-align:center;align-items:center;justify-content:center}
.hero--centered .actions,.hero--centered .hero-badges{justify-content:center}
.hero--centered.has-photo{background-blend-mode:multiply,normal,normal}
.hero--split.has-split-photo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:clamp(20px,5vw,82px);min-height:82svh}
.hero--split h1{font-size:clamp(40px,5.8vw,88px);overflow-wrap:anywhere}
.hero-split-photo{margin:0;min-width:0;overflow:hidden;background:var(--dark)}
.hero-split-photo img{width:100%;aspect-ratio:5/4;display:block;object-fit:cover}
.hero--split .hero-badges{grid-column:1/-1;margin-top:0}
.hero.style--corporate h1,.hero.style--minimal h1{font-family:var(--body);font-weight:700;letter-spacing:-.035em}
.shop-hero{min-height:min(76svh,760px)}
.shop-hero + .products,.hero + .services{padding-block-start:clamp(44px,7vw,100px)}
@media(max-width:700px){.hero--split.has-split-photo{grid-template-columns:1fr;min-height:0;gap:22px;padding-top:105px}.hero-split-photo img{aspect-ratio:16/11}.shop-hero{padding-bottom:36px}.hero--centered h1{font-size:clamp(36px,9vw,56px)}}
`;
    const desc = esc(String(d.subheadline || '').slice(0, 170));
    return '<!doctype html>\n<html lang="' + (he ? 'he' : 'en') + '" dir="' + (he ? 'rtl' : 'ltr') + '">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
      + '<title>' + esc(d.name) + ' | ' + esc(d.headline).slice(0, 70) + '</title><meta name="description" content="' + desc + '"><meta name="theme-color" content="' + esc(v.dark) + '">'
      + '<meta property="og:title" content="' + esc(d.name) + '"><meta property="og:description" content="' + desc + '">' + (img.hero ? '<meta property="og:image" content="' + esc(img.hero) + '">' : '')
      + '<meta name="generator" content="NovaBuild AI · Luxe">'
      + '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="' + fonts + '" rel="stylesheet">' + (recipe ? '<link href="'+DS.fontSet(recipe,he).link+'" rel="stylesheet">' : '')
      + (img.hero ? '<link rel="preload" as="image" href="' + esc(img.hero) + '">' : '')
      + '\n<style>' + css + DARK_LUXE_CSS + layoutCss + (recipe ? DS.css(recipe,he) : '') + '</style>\n</head>\n<body class="design--' + style + (recipe ? ' design-modular recipe-' + recipe.hero : '') + ((waHref || igHref) ? ' has-float' : '') + '"' + '>\n<a class="skip" href="#main">' + t('דילוג לתוכן', 'Skip to content') + '</a>\n' + nav + '\n<main id="main" tabindex="-1">' + hero + (recipe ? (storeMode ? productsHtml : '') + DS.orders[recipe.order].map(k=>({services:storeMode?'':servicesHtml,marquee,about,gallery:galleryHtml,why:whyHtml,reviews:reviewsHtml,process:processHtml,cta:ctaHtml,faq:faqHtml})[k]||'').join('') : (storeMode ? productsHtml + about + whyHtml : style === 'minimal' ? about + servicesHtml + whyHtml : style === 'corporate' ? servicesHtml + processHtml + about + whyHtml : servicesHtml + marquee + about + whyHtml) + galleryHtml + reviewsHtml + (style === 'corporate' && !storeMode ? '' : processHtml) + ctaHtml + faqHtml) + contact + '</main>\n' + footer + floating + '\n</body>\n</html>';
  }

  window.NovaBuildLuxe = { build };
})();
