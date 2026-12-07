/* NovaBuild AI: "delete my account" in the account screen. Shown only to signed-in users.
   The owner must type the word מחיקה to enable the button; the server (Edge Function delete-account) deletes
   saved images, then the account, which removes all of the account's data and takes its published sites offline. */
(() => {
  const panel = document.getElementById('accountPanel');
  if (!panel) return;
  const auth = () => window.NovaBuildAuth;
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const WORD = 'מחיקה';
  // In English mode the label asks for DELETE; both words confirm.
  const isWord = v => { v = String(v || '').trim(); return v === WORD || v.toUpperCase() === 'DELETE'; };
  const msg = el('p', { class: 'fine-print', role: 'status', 'aria-live': 'polite' });
  const input = el('input', { id: 'deleteAccountConfirm', autocomplete: 'off', placeholder: WORD, 'aria-describedby': 'deleteAccountHelp' });
  const button = el('button', { class: 'danger-button', type: 'button', disabled: true, text: 'מחיקת החשבון לצמיתות' });
  input.addEventListener('input', () => { button.disabled = !isWord(input.value); });
  const box = el('details', { class: 'danger-zone hidden', id: 'deleteAccountBox' },
    el('summary', { text: 'מחיקת החשבון' }),
    el('p', { id: 'deleteAccountHelp', text: 'המחיקה סופית ואי אפשר לשחזר אותה. יימחקו: פרופיל העסק, האתרים השמורים, האתרים שפורסמו (הקישורים יפסיקו לעבוד), הלידים, התמונות בספרייה וחיבורי הרשתות החברתיות.' }),
    el('label', { for: 'deleteAccountConfirm', text: 'כדי לאשר, כתוב: ' + WORD }), input, button, msg);
  panel.append(box);

  button.addEventListener('click', async () => {
    if (!isWord(input.value)) return;
    button.disabled = true; msg.textContent = 'מוחק את החשבון…';
    try {
      await auth().deleteAccount();
      msg.textContent = 'החשבון נמחק. תודה שהשתמשת ב-NovaBuild.';
      setTimeout(() => location.reload(), 1800);
    } catch (e) {
      msg.textContent = e?.message || 'המחיקה נכשלה. נסה שוב.';
      button.disabled = false;
    }
  });

  function sync() { box.classList.toggle('hidden', !auth()?.getCurrentUser?.()); }
  window.addEventListener('novabuild:subscription', sync);
  setInterval(sync, 2000);
  sync();
})();
