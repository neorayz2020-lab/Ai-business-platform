/* NovaBuild AI: luxury visual themes for generated websites. Original designs inspired by premium editorial boutique sites:
   serif display type, letter-spaced labels, warm/rich palettes, framed monogram hero, pill buttons.
   No photos are invented: the hero is a rich gradient with the business monogram, or the owner's own https image. */
(() => {
  const THEMES = {
    'nova-lavender':     { he: 'Nova Lavender · סגול מודרני ונקי', modern: true, kw: /modern|מודרני|סגול|lavender|purple/i,
                  v: { paper: '#f8f7ff', surface: '#ffffff', ink: '#211d35', muted: '#706b86', accent: '#7257e8', dark: '#211d35', soft: '#eeeaff', top: '#e7e0ff' }, serif: 'Rubik' },
    bronze:     { he: 'ברונזה · יופי וטיפוח',   kw: /שיזוף|יופי|קוסמט|ספא|(?<![\u0590-\u05FF])עור(?![\u0590-\u05FF])|טיפולי פנים|בוטיק|טיפוח|ריסים|גבות|\btann?ing\b|\btan\b|beauty|\bspa\b|skin|cosmet|lash|brow|glow/i,
                  v: { paper: '#f8f4ee', surface: '#fffdf9', ink: '#2c211b', muted: '#7d6c60', accent: '#a47c5a', dark: '#3a2a20', soft: '#efe3d6', top: '#9a7a5e' }, serif: 'Playfair Display' },
    noir:       { he: 'נואר וזהב · משפט ופיננסים', kw: /עורך דין|עו"ד|משפט|רואה חשבון|פיננס|השקעות|ביטוח|יהלום|תכשיט|law|attorney|legal|finance|account|invest|jewel|insurance/i,
                  v: { paper: '#f5f2ec', surface: '#fffefb', ink: '#14120f', muted: '#6d675c', accent: '#b8934a', dark: '#14120f', soft: '#e9e2d3', top: '#27231c' }, serif: 'Cormorant Garamond' },
    sage:       { he: 'מרווה · בריאות ושלווה',   kw: /בריאות|יוגה|תזונ|פסיכולוג|טיפול|קליניק|רפוא|מדיטצ|wellness|yoga|nutrition|therap|clinic|health|mindful/i,
                  v: { paper: '#f4f5ef', surface: '#fcfdf8', ink: '#223027', muted: '#6a776d', accent: '#738a6f', dark: '#26372c', soft: '#e3e9dc', top: '#7e9479' }, serif: 'Playfair Display' },
    blush:      { he: 'בלאש · אופנה וחתונות',     kw: /אופנה|חתונ|אירוע|ציפורני|מספרה|שיער|פרחים|פרח|איפור|fashion|wedding|event|nail|hair|salon|florist|flower|makeup/i,
                  v: { paper: '#fbf3f1', surface: '#fffdfc', ink: '#2e1f22', muted: '#85686c', accent: '#b66f78', dark: '#3a2327', soft: '#f3dfdc', top: '#c58c93' }, serif: 'Cormorant Garamond' },
    ink:        { he: 'דיו · טכנולוגיה וייעוץ',   kw: /טכנולוג|תוכנה|ייעוץ|יעוץ|שיווק|סוכנות|דיגיטל|אפליקצ|tech|software|consult|agency|digital|saas|marketing/i,
                  v: { paper: '#f3f6fa', surface: '#ffffff', ink: '#11213a', muted: '#62728a', accent: '#2f5fb0', dark: '#0f1d36', soft: '#e2eaf4', top: '#1c3560' }, serif: 'Playfair Display' },
    terracotta: { he: 'טרקוטה · אוכל ועיצוב',     kw: /מסעדה|קפה|אפיה|אפייה|מאפה|קייטרינג|שף|עיצוב פנים|רהיט|restaurant|cafe|coffee|bakery|catering|chef|interior|furniture/i,
                  v: { paper: '#faf3ec', surface: '#fffcf8', ink: '#33221a', muted: '#86695a', accent: '#b45f3c', dark: '#3b241a', soft: '#f1ddcc', top: '#a8603f' }, serif: 'Playfair Display' },
    emerald:    { he: 'אמרלד · נדל״ן ואדריכלות',  kw: /נדל"ן|נדלן|מלון|צימר|אדריכל|בנייה|קבלן|דירות|real estate|property|hotel|villa|architect|construction|realtor/i,
                  v: { paper: '#f2f5f1', surface: '#fdfefc', ink: '#13281f', muted: '#5f746a', accent: '#1f6b52', dark: '#0f2a20', soft: '#dde8e1', top: '#194a39' }, serif: 'Cormorant Garamond' },
    copper:     { he: 'נחושת · כושר וספורט',      kw: /כושר|פילאטיס|אימון|מאמן|ספורט|חדר כושר|gym|fitness|pilates|training|coach|sport/i,
                  v: { paper: '#f4f1ee', surface: '#fffdfb', ink: '#1d1a19', muted: '#716862', accent: '#b0653a', dark: '#1f1a17', soft: '#e8dfd8', top: '#2a2420' }, serif: 'Playfair Display' },
    aurora:     { he: 'אורורה · טכנולוגיה ושירותים (מודרני)', modern: true, kw: /אפליקצ|סטארטאפ|תוכנה|דיגיטל|סוכנות|ייעוץ|יעוץ|שיווק|ענן|saas|startup|software|app\b|agency|digital/i,
                  v: { paper: '#0b1020', surface: '#131a31', ink: '#f3f5ff', muted: '#a3aed0', accent: '#6d7cff', dark: '#070b18', soft: '#10172c', top: '#1a2154' }, serif: 'Rubik' },
    sunrise:    { he: 'זריחה · עסקים מקומיים ושירותים (מודרני)', modern: true, kw: /שרברב|חשמל|מנעול|הובלות|ניקיון|גינון|מוסך|רכב|נגר|צבע|שיפוץ|הדברה|מיזוג|צלם|הפקות|plumb|electric|clean|garden|garage|moving|renovat/i,
                  v: { paper: '#fff8f3', surface: '#ffffff', ink: '#2a1a14', muted: '#7d6459', accent: '#f0662f', dark: '#2a1a14', soft: '#ffece0', top: '#ffd9c2' }, serif: 'Rubik' },
    mint:       { he: 'מנטה · חנויות ומוצרים (מודרני)', modern: true, kw: /חנות|מוצרים|אונליין|קניות|תכשיט|אקססור|צעצוע|ספרים|shop|store|product|ecommerce|retail/i,
                  v: { paper: '#f3fbf8', surface: '#ffffff', ink: '#0f2a26', muted: '#5b7a74', accent: '#0f9b82', dark: '#0b2a25', soft: '#dff5ee', top: '#c6efe4' }, serif: 'Rubik' }
  };
  // No keyword match: follow the palette the AI chose, always with a luxury theme (modern themes are opt-in from the menu).
  const FALLBACK_BY_PALETTE = { midnight: 'noir', atelier: 'bronze', blueprint: 'ink', forest: 'emerald', graphite: 'noir' };

  function resolve({ name, type, brief, ai, choice }) {
    if (choice && THEMES[choice]) return choice;
    // AI Design Learning: a colour theme from the owner's saved preferences (set by the server only when they exist).
    if (ai && typeof ai.theme === 'string' && THEMES[ai.theme]) return ai.theme;
    const haystack = [name, type, brief].join(' ');
    for (const [key, theme] of Object.entries(THEMES).sort((a, b) => Number(!!a[1].modern) - Number(!!b[1].modern))) if (theme.kw.test(haystack)) return key;
    return FALLBACK_BY_PALETTE[ai?.palette] || 'noir';
  }
  const monogram = name => {
    const words = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    const letters = (words.length > 1 ? words.slice(0, 2).map(w => w[0]) : [words[0]?.[0], words[0]?.[1]]).filter(Boolean).join('');
    return (letters || 'NB').toUpperCase();
  };
  const safeImage = value => {
    const url = String(value || '').trim();
    return /^https:\/\/[^\s'"()<>\\]+$/i.test(url) && url.length < 800 ? url : '';
  };

  function css(key) {
    const th = THEMES[key] || THEMES.bronze, v = th.v, serif = '"' + th.serif + '","Frank Ruhl Libre",Georgia,serif';
    const modernCss = th.modern ? `
body[data-theme="${key}"]{--radius:22px;font-family:"Rubik","Heebo",system-ui,sans-serif}
body[data-theme="${key}"] h1,body[data-theme="${key}"] h2,body[data-theme="${key}"] h3,body[data-theme="${key}"] .brand,body[data-theme="${key}"] .monogram{font-family:"Rubik","Heebo",sans-serif!important;font-weight:700!important;letter-spacing:-.02em!important;text-transform:none!important}
body[data-theme="${key}"] .hero{background:radial-gradient(70% 60% at 85% 0%,color-mix(in srgb,var(--accent),transparent 55%),transparent 70%),radial-gradient(60% 50% at 0% 100%,color-mix(in srgb,var(--accent),transparent 80%),transparent 70%),var(--paper)}
body[data-theme="${key}"] .hero h1{font-size:clamp(36px,7vw,68px);line-height:1.08}
body[data-theme="${key}"] .cta{background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent),#ff5fcf 42%));letter-spacing:0;font-weight:700;box-shadow:0 16px 34px -14px var(--accent)}
body[data-theme="${key}"] .text-link{letter-spacing:0;font-weight:600}
body[data-theme="${key}"] .brand{font-size:19px;letter-spacing:-.01em;text-transform:none}
body[data-theme="${key}"] .visual-frame{border-radius:32px;box-shadow:0 40px 90px -30px color-mix(in srgb,var(--accent),transparent 35%)}
body[data-theme="${key}"] .visual-frame:after{display:none}
body[data-theme="${key}"] .monogram{letter-spacing:.02em;font-size:clamp(60px,10vw,104px)}
body[data-theme="${key}"] .service-card{border-radius:24px;border:1px solid color-mix(in srgb,var(--ink),transparent 90%);box-shadow:0 20px 50px -34px color-mix(in srgb,var(--ink),transparent 40%)}
body[data-theme="${key}"] .service-card:before{display:none}
body[data-theme="${key}"] .service-card:hover{transform:translateY(-4px)}
body[data-theme="${key}"] .faq-item{border-radius:18px;background:var(--surface)}
body[data-theme="${key}"] .section-heading .eyebrow:before,body[data-theme="${key}"] .section-heading .eyebrow:after{content:none}
body[data-theme="${key}"] .eyebrow,body[data-theme="${key}"] .index,body[data-theme="${key}"] .process-step>span{letter-spacing:.06em;font-weight:700}
body[data-theme="${key}"] .footer{letter-spacing:0}
body[data-theme="${key}"] .contact-section{background:radial-gradient(60% 80% at 100% 0%,color-mix(in srgb,var(--accent),transparent 40%),transparent 70%),var(--dark)}
body[data-theme="${key}"] .cta{background:linear-gradient(120deg,#7257e8,#9a82ff);border-radius:14px;box-shadow:0 12px 30px rgba(114,87,232,.24);letter-spacing:0;text-transform:none}
body[data-theme="${key}"] .site-nav{border-bottom:1px solid rgba(114,87,232,.14);box-shadow:0 6px 24px rgba(33,29,53,.04)}
body[data-theme="${key}"] .service-card{background:var(--surface);border:1px solid rgba(114,87,232,.12);box-shadow:0 12px 34px rgba(45,35,90,.06)}
body[data-theme="${key}"] .hero{background:radial-gradient(ellipse at 85% 0%,rgba(154,130,255,.22),transparent 48%),linear-gradient(135deg,#f8f7ff,#fff 70%)}
body[data-theme="${key}"] .contact-section{background:linear-gradient(135deg,#211d35,#30265a)}
body[data-theme="${key}"] .visual-frame{border-radius:24px;box-shadow:0 28px 70px rgba(114,87,232,.18)}
` : '';
    return `
body[data-theme="${key}"]{--paper:${v.paper};--surface:${v.surface};--ink:${v.ink};--muted:${v.muted};--accent:${v.accent};--dark:${v.dark};--soft:${v.soft};--top:${v.top};--serif:${serif};--radius:2px}
body[data-theme] h1,body[data-theme] h2,body[data-theme] h3,body[data-theme] .brand,body[data-theme] .visual-title{font-family:var(--serif)!important;font-weight:500!important}
body[data-theme] .hero h1{letter-spacing:.01em;line-height:1.15;font-size:clamp(38px,7vw,74px)}
html[lang="en"] body[data-theme] .hero h1,html[lang="en"] body[data-theme] .brand{text-transform:uppercase;letter-spacing:.12em}
body[data-theme] .section-heading h2,body[data-theme] .contact-inner h2,body[data-theme] .about-strip h2{letter-spacing:.005em}
body[data-theme] .eyebrow,body[data-theme] .visual-kicker,body[data-theme] .index,body[data-theme] .process-step>span{letter-spacing:.3em;font-weight:600}
body[data-theme] .site-nav{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--paper),transparent 12%);backdrop-filter:blur(12px);border-bottom:1px solid color-mix(in srgb,var(--accent),transparent 70%)}
body[data-theme] .brand{font-size:17px;letter-spacing:.2em;text-transform:uppercase}
body[data-theme] .cta{border-radius:999px;min-height:52px;padding:0 30px;letter-spacing:.06em;font-weight:600;background:var(--accent);box-shadow:0 12px 28px -12px var(--accent)}
body[data-theme] .cta-light{background:transparent;color:#fff;border:1px solid color-mix(in srgb,var(--accent),white 30%)}
body[data-theme] .text-link{border:1px solid color-mix(in srgb,var(--ink),transparent 70%);border-radius:999px;padding:0 28px;min-height:52px;align-items:center}
body[data-theme] .hero{background:linear-gradient(180deg,var(--top) 0%,color-mix(in srgb,var(--top),var(--paper) 55%) 14%,var(--paper) 46%);padding-top:110px}
body[data-theme] .hero .eyebrow,body[data-theme] .hero .eyebrow:before{color:var(--ink);background-color:transparent}
body[data-theme] .hero .eyebrow:before{background:var(--accent)}
body[data-theme] .hero-copy p{color:var(--muted)}
body[data-theme] .hero.centered{text-align:center}
body[data-theme] .visual-frame{min-height:440px;width:min(100%,420px);padding:0;border-radius:var(--radius);color:#fff;display:grid;place-items:center;overflow:visible;
  background:radial-gradient(120% 90% at 30% 15%,color-mix(in srgb,var(--accent),white 55%) 0%,transparent 55%),radial-gradient(90% 70% at 80% 85%,color-mix(in srgb,var(--dark),black 10%) 0%,transparent 70%),linear-gradient(160deg,color-mix(in srgb,var(--accent),white 12%),var(--dark));
  box-shadow:0 40px 80px -30px color-mix(in srgb,var(--dark),transparent 40%)}
body[data-theme] .visual-frame.has-photo{background-size:cover;background-position:center}
body[data-theme] .visual-frame:before{display:none}
body[data-theme] .visual-frame:after{content:"";position:absolute;inset:18px -18px -18px 18px;border:1px solid color-mix(in srgb,var(--accent),transparent 35%);pointer-events:none;z-index:-1}
html[dir="rtl"] body[data-theme] .visual-frame:after{inset:18px 18px -18px -18px}
body[data-theme] .monogram{position:relative;font:400 clamp(54px,9vw,92px)/1 var(--serif);letter-spacing:.22em;padding-inline-start:.22em;text-shadow:0 6px 30px #0006}
body[data-theme] .visual-title,body[data-theme] .visual-note,body[data-theme] .visual-rule{display:none}
body[data-theme] .visual-kicker{position:absolute;top:22px;inset-inline-start:24px;color:#ffffffd0}
body[data-theme] .visual-corner{inset-inline-end:24px;bottom:20px;color:#ffffffb0;letter-spacing:.25em}
body[data-theme] .section{padding:110px max(8vw,28px)}
body[data-theme] .service-card{background:var(--surface);border:1px solid color-mix(in srgb,var(--accent),transparent 72%);border-radius:var(--radius);box-shadow:none;position:relative}
body[data-theme] .service-card:before{content:"";position:absolute;inset-inline:0;top:0;height:2px;background:linear-gradient(90deg,transparent,var(--accent),transparent);opacity:.7}
body[data-theme] .service-card:hover{box-shadow:0 26px 50px -26px color-mix(in srgb,var(--accent),transparent 40%)}
body[data-theme] .approach{background:var(--soft)}
body[data-theme] .benefit-line{background:var(--accent);width:1px}
body[data-theme] .faq-item{border-radius:var(--radius);border-color:color-mix(in srgb,var(--accent),transparent 75%)}
body[data-theme] .contact-section{background:linear-gradient(160deg,var(--dark),color-mix(in srgb,var(--dark),var(--accent) 22%))}
body[data-theme] .footer{border-top:1px solid color-mix(in srgb,var(--accent),transparent 75%);letter-spacing:.08em}
body[data-theme] .section-heading .eyebrow:before,body[data-theme] .section-heading .eyebrow:after{content:"◆";width:auto;height:auto;background:none;font-size:7px;color:var(--accent)}
.sticky-cta{display:none}@media(max-width:700px){.sticky-cta{display:block;position:fixed;inset-inline:12px;inset-block-end:12px;z-index:29;text-align:center;padding:15px 18px;border-radius:999px;background:var(--accent);color:#fff;font-weight:700;text-decoration:none;box-shadow:0 14px 30px -10px rgba(0,0,0,.45)}.wa-float{inset-block-end:84px!important}body{padding-bottom:80px}}
.wa-float{position:fixed;inset-block-end:22px;inset-inline-start:22px;z-index:30;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:#fff;text-decoration:none;box-shadow:0 14px 30px -10px #0007;font:600 11px sans-serif;letter-spacing:.06em}
@media(max-width:850px){body[data-theme] .hero{padding-top:84px}body[data-theme] .visual-frame{min-height:340px;width:min(88%,360px)}body[data-theme] .section{padding:76px 22px}}
`+`html{scroll-behavior:smooth}body{overflow-x:hidden}
.marquee{overflow:hidden;border-block:1px solid color-mix(in srgb,var(--accent),transparent 65%);background:var(--surface);padding:18px 0;white-space:nowrap}
.marquee-track{display:inline-flex;gap:30px;align-items:center;animation:mq 30s linear infinite;font:600 16px var(--serif);color:var(--ink);letter-spacing:.04em}
.marquee-track i{color:var(--accent);font-style:normal;font-size:9px}
@keyframes mq{to{transform:translateX(-50%)}}@keyframes mqr{to{transform:translateX(50%)}}
html[dir="rtl"] .marquee-track{animation-name:mqr}
.hero-visual{position:relative}
.float-chip{position:absolute;z-index:3;padding:10px 16px;border-radius:999px;background:color-mix(in srgb,var(--surface),transparent 6%);color:var(--ink);font-size:13px;font-weight:600;box-shadow:0 18px 40px -18px #0007;border:1px solid color-mix(in srgb,var(--accent),transparent 55%);backdrop-filter:blur(10px);animation:floaty 6s ease-in-out infinite;white-space:nowrap}
.float-chip:nth-of-type(1){top:8%;inset-inline-start:-2%}.float-chip:nth-of-type(2){top:48%;inset-inline-end:-2%;animation-delay:-2s}.float-chip:nth-of-type(3){bottom:7%;inset-inline-start:4%;animation-delay:-4s}
@keyframes floaty{50%{transform:translateY(-10px)}}
@media(prefers-reduced-motion:reduce){.marquee-track,.float-chip{animation:none}}
@supports (animation-timeline:view()){.section,.contact-section,.about-strip,.service-card,.benefit,.process-step{animation:rise both;animation-timeline:view();animation-range:entry 0% cover 26%}@keyframes rise{from{opacity:0;transform:translateY(34px)}to{opacity:1;transform:none}}}
.service-card{transition:transform .3s,box-shadow .3s}.service-card:hover{transform:translateY(-6px)}
.highlights{padding-block:56px}.highlight-grid{max-width:1160px;margin:auto;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;border-block:1px solid color-mix(in srgb,var(--accent),transparent 65%)}
.highlight{padding:30px 24px;border-inline-end:1px solid color-mix(in srgb,var(--accent),transparent 75%)}.highlight:last-child{border-inline-end:0}
.highlight b{display:block;font:700 34px var(--serif);color:var(--accent);margin-bottom:10px}.highlight h3{font-size:18px;margin:0 0 6px}.highlight p{margin:0;font-size:13px;color:var(--muted);line-height:1.8}
.reason-list{max-width:1000px;margin:auto;display:grid;gap:0}.reason{display:grid;grid-template-columns:110px 1fr;gap:26px;padding:34px 0;border-top:1px solid color-mix(in srgb,var(--accent),transparent 70%);align-items:start}.reason:last-child{border-bottom:1px solid color-mix(in srgb,var(--accent),transparent 70%)}
.reason-num{font:700 64px/1 var(--serif);color:color-mix(in srgb,var(--accent),transparent 35%)}.reason h3{font-size:24px;margin:0 0 8px}.reason p{margin:0;color:var(--muted);font-size:15px;line-height:1.9;max-width:640px}
.cta-band{margin:0 max(6vw,18px);padding:54px max(5vw,24px);border-radius:var(--radius);background:linear-gradient(135deg,var(--dark),color-mix(in srgb,var(--dark),var(--accent) 38%));color:#fff;display:flex;gap:28px;align-items:center;justify-content:space-between;flex-wrap:wrap;transform:translateY(40px);position:relative;z-index:2;box-shadow:0 40px 80px -40px color-mix(in srgb,var(--dark),transparent 30%)}
.cta-band h2{font-size:clamp(26px,3.6vw,42px);margin:0 0 8px;color:#fff;line-height:1.15}.cta-band p{margin:0;color:#ffffffc4;max-width:560px}.cta-band .cta-light{background:#fff;color:var(--dark)}
.cta-band+.contact-section{padding-top:110px}
@media(max-width:850px){.highlight-grid{grid-template-columns:repeat(2,1fr)}.highlight:nth-child(2){border-inline-end:0}.highlight:nth-child(-n+2){border-bottom:1px solid color-mix(in srgb,var(--accent),transparent 75%)}.reason{grid-template-columns:64px 1fr;gap:14px}.reason-num{font-size:40px}.reason h3{font-size:20px}}
.footer{display:flex;flex-wrap:wrap;gap:12px 28px;justify-content:space-between;align-items:center}.footer nav{display:flex;flex-wrap:wrap;gap:6px 20px}.footer a{color:inherit;opacity:.8;text-decoration:none}.footer a:hover{opacity:1}
` + modernCss;
  }
  const FONT_LINK = 'family=Playfair+Display:wght@400;500;600&family=Cormorant+Garamond:wght@400;500;600&family=Frank+Ruhl+Libre:wght@400;500;700&family=Rubik:wght@400;500;600;700';
  window.NovaBuildThemes = { THEMES, resolve, css, monogram, safeImage, FONT_LINK };
})();
