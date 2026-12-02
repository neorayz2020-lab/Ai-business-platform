/* Interactive Bitcoin-style social trend chart.
   Until real platform/industry data sources are connected, series are clearly marked as illustrative demo data. */
(() => {
  const root = document.getElementById('socialBenchmarkChart');
  if (!root) return;

  const platforms = [
    { name: 'Instagram', color: '#c084fc', base: 58 },
    { name: 'TikTok', color: '#38bdf8', base: 47 },
    { name: 'Facebook', color: '#60a5fa', base: 53 },
    { name: 'YouTube', color: '#fb7185', base: 50 },
    { name: 'WhatsApp', color: '#34d399', base: 44 },
    { name: 'LinkedIn', color: '#fbbf24', base: 34 },
    { name: 'X', color: '#a1a1aa', base: 29 },
    { name: 'Pinterest', color: '#f87171', base: 24 }
  ];
  let selected = new Set(platforms.map(p => p.name));
  let period = 30;
  let industry = 'general';

  const industryFactor = { general: 1, local: 1.08, beauty: 1.12, food: 1.1, ecommerce: 1.16, professional: 0.94 };
  const labels = { general: 'כללי', local: 'שירותים מקומיים', beauty: 'יופי ואופנה', food: 'אוכל ומסעדנות', ecommerce: 'מסחר אונליין', professional: 'שירותים מקצועיים' };
  const wrap = document.createElement('div');
  wrap.className = 'trend-widget';
  root.replaceChildren(wrap);

  const controls = document.createElement('div');
  controls.className = 'trend-controls';
  const fieldLabel = document.createElement('label');
  fieldLabel.className = 'trend-field-label';
  fieldLabel.textContent = 'תחום העסק';
  const field = document.createElement('select');
  field.className = 'trend-select';
  field.setAttribute('aria-label', 'תחום העסק');
  Object.entries(labels).forEach(([value, text]) => {
    const option = document.createElement('option');
    option.value = value; option.textContent = text; field.append(option);
  });
  field.value = industry;
  fieldLabel.append(field);
  const periodGroup = document.createElement('div');
  periodGroup.className = 'trend-periods';
  [[7, '7 ימים'], [30, '30 יום'], [90, '90 יום']].forEach(([days, label]) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label; button.dataset.days = String(days);
    button.className = days === period ? 'trend-period active' : 'trend-period';
    button.addEventListener('click', () => { period = days; draw(); });
    periodGroup.append(button);
  });
  controls.append(fieldLabel, periodGroup);
  field.addEventListener('change', () => { industry = field.value; draw(); });
  wrap.append(controls);

  const status = document.createElement('div');
  status.className = 'trend-status';
  status.innerHTML = '<span class="trend-demo-dot"></span><strong>תצוגת הדגמה</strong><span>לא נתוני פרסום חיים</span>';
  wrap.append(status);
  const chartArea = document.createElement('div');
  chartArea.className = 'trend-chart-area';
  wrap.append(chartArea);
  const legend = document.createElement('div');
  legend.className = 'trend-legend';
  wrap.append(legend);
  const note = document.createElement('p');
  note.className = 'trend-explainer';
  note.textContent = 'הקווים מדמים תנודות במדד עניין/פעילות כדי להציג איך ייראה המעקב. בחירת תחום משנה את הדוגמה בלבד. כדי להציג כמה עסקים מפרסמים בפועל, נפח פוסטים או טרנדים אמיתיים לפי הענף, צריך לחבר מקור נתונים מתאים והרשאות API.';
  wrap.append(note);

  function seriesFor(platform, index) {
    const n = period;
    const factor = industryFactor[industry] || 1;
    const values = [];
    for (let i = 0; i < n; i++) {
      const wave = Math.sin((i + index * 2.3) * 0.55) * 7 + Math.cos((i * 0.22) + index) * 4;
      const pulse = Math.sin(i * (0.11 + index * 0.008)) * 5;
      const trend = (i / Math.max(1, n - 1) - 0.5) * ((index % 2 ? 9 : -5));
      values.push(Math.max(8, Math.min(95, (platform.base * factor) + wave + pulse + trend)));
    }
    return values;
  }

  function draw() {
    periodGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active', Number(b.dataset.days) === period));
    chartArea.replaceChildren();
    legend.replaceChildren();
    const ns = 'http://www.w3.org/2000/svg';
    const w = 720, h = 290, left = 42, right = 16, top = 18, bottom = 30;
    const pw = w - left - right, ph = h - top - bottom;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'גרף קווי להדגמת תנודות ברשתות החברתיות');
    [0,25,50,75,100].forEach(v => {
      const y = top + ph - (v / 100) * ph;
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', left); line.setAttribute('x2', w-right);
      line.setAttribute('y1', y); line.setAttribute('y2', y); line.setAttribute('class', 'trend-gridline'); svg.append(line);
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', left-10); t.setAttribute('y', y+4); t.setAttribute('text-anchor', 'end'); t.setAttribute('class', 'trend-axis-label'); t.textContent = v; svg.append(t);
    });
    [0, Math.round((period-1)/2), period-1].forEach((idx, tick) => {
      const x = left + (idx / Math.max(1, period-1)) * pw;
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', x); t.setAttribute('y', h-7); t.setAttribute('text-anchor', tick === 0 ? 'start' : tick === 2 ? 'end' : 'middle');
      t.setAttribute('class', 'trend-axis-label');
      t.textContent = tick === 0 ? 'לפני ' + (period-1) + ' ימים' : tick === 2 ? 'היום' : 'אמצע התקופה';
      svg.append(t);
    });
    platforms.forEach((p, i) => {
      if (!selected.has(p.name)) return;
      const vals = seriesFor(p, i);
      const points = vals.map((v, idx) => (left + idx / Math.max(1, period-1) * pw) + ',' + (top + ph - v / 100 * ph));
      const path = document.createElementNS(ns, 'polyline');
      path.setAttribute('points', points.join(' ')); path.setAttribute('fill', 'none');
      path.setAttribute('stroke', p.color); path.setAttribute('stroke-width', '2.8');
      path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(path);
      const last = vals[vals.length-1];
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', left+pw); dot.setAttribute('cy', top+ph-last/100*ph); dot.setAttribute('r', '4');
      dot.setAttribute('fill', p.color); dot.setAttribute('stroke', '#fff'); dot.setAttribute('stroke-width', '1.5'); svg.append(dot);
    });
    chartArea.append(svg);
    platforms.forEach(p => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'trend-legend-item' + (selected.has(p.name) ? ' selected' : '');
      button.setAttribute('aria-pressed', String(selected.has(p.name)));
      const swatch = document.createElement('span'); swatch.className = 'trend-swatch'; swatch.style.background = p.color;
      const label = document.createElement('span'); label.textContent = p.name;
      button.append(swatch, label);
      button.addEventListener('click', () => {
        if (selected.has(p.name) && selected.size > 1) selected.delete(p.name); else selected.add(p.name);
        draw();
      });
      legend.append(button);
    });
  }
  draw();
})();