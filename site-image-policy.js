/* Business-first image assignment. No guessed images, no cross-slot reuse. */
(function (root) {
  const safe = u => /^https:\/\/[^\s'"()<>\\]+$/i.test(String(u || '')) ? String(u) : '';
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
    for (const key of ['hero','about','ambience','service1','service2','service3']) if (!out[key]) assign(key, generated[key]);
    out.gallery = [...(Array.isArray(owner.gallery) ? owner.gallery : []), ...(Array.isArray(generated.gallery) ? generated.gallery : [])].map(safe).filter(url => {
      if (!url || used.has(identity(url))) return false; used.add(identity(url)); return true;
    }).slice(0, 8);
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
  root.NovaBuildImagePolicy = { roles, select, check, safe };
})(typeof window === 'object' ? window : globalThis);
