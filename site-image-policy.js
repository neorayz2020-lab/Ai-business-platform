/* Business-first image assignment. No guessed images, no cross-slot reuse. */
(function (root) {
  const safe = u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || '')) ? String(u) : '';
  const serviceLabel = s => String(s || '').trim().replace(/\s+/g,' ').toLowerCase();
  function serviceMatch(assigned, current) { const a=serviceLabel(assigned), c=serviceLabel(current); return Boolean(a && c && a===c); }
  function roles(website, name, brief) {
    const context = [name, brief].filter(Boolean).join(' — ').slice(0, 380);
    const base = {
      hero: 'Wide opening photograph showing the actual business offering or finished work',
      about: 'Work detail or professional tools from this exact business',
      ambience: 'Wide contextual detail of the same business, with negative space for text'
    };
    (Array.isArray(website?.sections) ? website.sections.slice(0, 3) : []).forEach((s, i) => {
      if (s?.title) base['service' + (i + 1)] = 'Show ONLY the specific service named here: ' + s.title + ' — ' + (s.text || '');
    });
    return Object.fromEntries(Object.entries(base).map(([key, role]) => [key, role.slice(0,220) + '. Business: ' + context + '. ' +
      '. Optional art direction (never override business/service): ' + (website?.imagePrompts?.[key] || '') +
      '. Realistic editorial photography, no unrelated people, animals, restaurants, objects, lettering or logos unless essential to the service. Do not imply this is authentic owner work.']));
  }
  // Strip presentation transforms and tracking params only for duplicate detection.
  function identity(url) { return url.replace(/#.*$/, '').replace(/\?.*$/, ''); }
  function select(owner = {}, generated = {}) {
    const out = {}, used = new Set();
    const assign = (key, url) => { url = safe(url); if (!url || used.has(identity(url))) return false; out[key] = url; used.add(identity(url)); return true; };
    for (const key of ['hero','about','ambience','service1','service2','service3']) assign(key, owner[key]);
    // Owner gallery photos are reserved before generated roles, too. AI must
    // never repurpose an uploaded photo for a service the owner didn't assign.
    const addGallery = (items, gallery) => {
      for(const raw of Array.isArray(items)?items:[]){const url=safe(raw);if(!url||gallery.length>=8||used.has(identity(url)))continue;used.add(identity(url));gallery.push(url);}
    };
    const gallery=[];addGallery(owner.gallery,gallery);
    for (const key of ['hero','about','ambience','service1','service2','service3']) if (!out[key]) assign(key, generated[key]);
    addGallery(generated.gallery,gallery);out.gallery=gallery;
    return out;
  }
  async function check(url, timeout = 8000) {
    if (!safe(url)) return false;
    return new Promise(resolve => {
      const i = new Image(); let done = false;
      const finish = result => { if (done) return; done = true; clearTimeout(timer); i.onload = i.onerror = null; resolve(result); };
      const timer = setTimeout(() => finish(false), timeout);
      i.onload = () => finish(i.naturalWidth > 0 && i.naturalHeight > 0);
      i.onerror = () => finish(false);
      i.src = url;
    });
  }
  root.NovaBuildImagePolicy = { roles, select, check, safe, serviceMatch };
})(typeof window === 'object' ? window : globalThis);
