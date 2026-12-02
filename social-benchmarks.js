/* Data-backed social platform usage benchmark for the NovaBuild AI home page.
   These are reported monthly-use figures, not actual posting volume or industry-specific engagement. */
(() => {
  const root = document.getElementById('socialBenchmarkChart');
  if (!root) return;
  const data = [
    { name: 'Facebook', value: 58.1 },
    { name: 'Instagram', value: 56.6 },
    { name: 'YouTube', value: 56.2 },
    { name: 'WhatsApp', value: 54.9 },
    { name: 'TikTok', value: 36.1 }
  ];
  root.replaceChildren();
  data.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'benchmark-row';
    const name = document.createElement('div');
    name.className = 'benchmark-platform';
    name.textContent = item.name;
    const track = document.createElement('div');
    track.className = 'benchmark-track';
    const bar = document.createElement('div');
    bar.className = 'benchmark-bar';
    bar.setAttribute('aria-hidden', 'true');
    track.append(bar);
    const value = document.createElement('div');
    value.className = 'benchmark-value';
    value.textContent = item.value.toFixed(1) + '%';
    row.append(name, track, value);
    root.append(row);
    requestAnimationFrame(() => { bar.style.width = item.value + '%'; });
  });
})();