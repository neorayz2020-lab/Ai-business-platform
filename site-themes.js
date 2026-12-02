/* NovaBuild AI: luxury visual themes for generated websites. Original designs inspired by premium editorial boutique sites:
   serif display type, letter-spaced labels, warm/rich palettes, framed monogram hero, pill buttons.
   No photos are invented: the hero is a rich gradient with the business monogram, or the owner's own https image. */
(() => {
  const THEMES = {
    bronze:     { he: 'ברונזה · יופי וטיפוח',   kw: /שיזוף|יופי|קוסמט|ספא|עור|בוטיק|טיפוח|ריסים|גבות|tan|beauty|spa|skin|cosmet|lash|brow|glow/i,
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
                  v: { paper: '#f4f1ee', surface: '#fffdfb', ink: '#1d1a19', muted: '#716862', accent: '#b0653a', dark: '#1f1a17', soft: '#e8dfd8', top: '#2a2420' }, serif: 'Playfair Display' }
  };
  const FALLBACK_BY_PALETTE = { midnight: 'noir', atelier: 'bronze', blueprint: 'ink', forest: 'sage', graphite: 'copper' };

  function resolve({ name, type, brief, ai, choice }) {
    if (choice && THEMES[choice]) return choice;
    const haystack = [name, type, brief].join(' ');
    for (const [key, theme] of Object.entries(THEMES)) if (theme.kw.test(haystack)) return key;
    return FALLBACK_BY_PALETTE[ai?.palette] || 'bronze';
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
`;
  }
  const FONT_LINK = 'family=Playfair+Display:wght@400;500;600&family=Cormorant+Garamond:wght@400;500;600&family=Frank+Ruhl+Libre:wght@400;500;700';
  window.NovaBuildThemes = { THEMES, resolve, css, monogram, safeImage, FONT_LINK };
})();
