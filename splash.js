/* NovaBuild AI: opening screen. The mark animates (motion.css), then the splash fades out and is removed,
   revealing the sign-in screen or the workspace. Shown once per app launch (per browser session).
   If this script never runs, motion.css still hides the splash on its own after ~2.4s. */
(() => {
  const splash = document.getElementById('nbSplash');
  if (!splash) return;
  let seen = false;
  try { seen = sessionStorage.getItem('nb-splash-seen') === '1'; sessionStorage.setItem('nb-splash-seen', '1'); } catch (_) {}
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (seen) { splash.remove(); return; }
  const hold = reduce ? 500 : 1750;
  setTimeout(() => {
    splash.classList.add('nb-splash-out');
    setTimeout(() => splash.remove(), 600);
  }, hold);
  // A tap skips the animation.
  splash.addEventListener('click', () => { splash.classList.add('nb-splash-out'); setTimeout(() => splash.remove(), 400); }, { once: true });
})();
