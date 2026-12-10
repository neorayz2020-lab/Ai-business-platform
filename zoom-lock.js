/* NovaBuild: keep the app from zooming (owner's request). iOS Safari ignores user-scalable=no in the viewport tag,
   so pinch gestures are blocked here (double-tap zoom: touch-action in signature.css); normal scrolling, taps and text selection are unaffected. */
(() => {
  const stop = e => e.preventDefault();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, stop, { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // Double-tap zoom is turned off by touch-action in signature.css, so quick repeated taps on buttons still work.
})();
