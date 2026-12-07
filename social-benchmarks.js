/* Evidence-backed social media benchmarks, latest available report located Dec 2026.
   Vista Social compares median engagement rates and posts/week for Aug-Oct 2025 vs Aug-Oct 2026.
   This is an industry-wide benchmark, not live competitor tracking or a specific niche. */
(() => {
  const root = document.getElementById('socialBenchmarkChart');
  if (!root) return;
  const platforms = [
    { name: 'Facebook', color: '#60a5fa', engagement: [0.9, 0.8], posts: [3.6, 3.3] },
    { name: 'TikTok', color: '#38bdf8', engagement: [3.2, 2.7], posts: [2.6, 2.5] },
    { name: 'YouTube', color: '#fb7185', engagement: [2.0, 1.7], posts: [2.4, 2.4] },
    { name: 'LinkedIn', color: '#fbbf24', engagement: [7.0, 6.7], posts: [2.0, 1.8] },
    { name: 'Instagram', color: '#c084fc', engagement: null, posts: [null, 4.3] }
  ];
  let metric = 'engagement';
  const wrap = document.createElement('div');
  wrap.className = 'trend-widget';
  root.replaceChildren(wrap);

  const controls = document.createElement('div');
  controls.className = 'trend-controls';
  const metricLabel = document.createElement('label');
  metricLabel.className = 'trend-field-label';
  metricLabel.textContent = 'מדד להשוואה';
  const select = document.createElement('select');
  select.className = 'trend-select';
  select.setAttribute('aria-label', 'מדד להשוואה');
  [['engagement','שיעור מעורבות חציוני (%)'],['posts','מספר פוסטים חציוני בשבוע']].forEach(([v,t]) => {
    const o = document.createElement('option'); o.value=v; o.textContent=t; select.append(o);
  });
  metricLabel.append(select);
  controls.append(metricLabel);
  wrap.append(controls);
  select.addEventListener('change', () => { metric=select.value; draw(); });

  const status = document.createElement('div');
  status.className = 'trend-status';
  status.innerHTML = '<span class="trend-demo-dot" style="background:#16a34a;box-shadow:0 0 0 4px #16a34a20"></span><strong style="color:#166534">נתוני מחקר</strong><span>אוגוסט–אוקטובר 2025 מול אוגוסט–אוקטובר 2026</span>';
  wrap.append(status);
  const area = document.createElement('div'); area.className='trend-chart-area'; wrap.append(area);
  const legend = document.createElement('div'); legend.className='trend-legend'; wrap.append(legend);
  const summary = document.createElement('div'); summary.className='trend-summary'; wrap.append(summary);
  const note = document.createElement('p'); note.className='trend-explainer';
  note.textContent='הנתונים הם חציון של פרופילים שנמדדו במחקר רחב, ולא ספירה חיה של מתחרים או נתונים ספציפיים לתחום העסק שלך. באינסטגרם שיעור המעורבות אינו בר-השוואה לשנה הקודמת לפי מקור המחקר. הנתונים אינם מתעדכנים אוטומטית; זהו הדוח העדכני שמצאנו, לתקופה אוגוסט–אוקטובר 2026.';
  wrap.append(note);
  const source = document.createElement('a');
  source.className='benchmark-source'; source.href='https://vistasocial.com/research/social-media-benchmarks/';
  source.target='_blank'; source.rel='noopener noreferrer'; source.textContent='מקור: '; const srcName=document.createElement('bdi'); srcName.dir='ltr'; srcName.textContent='Vista Social — Social Media Benchmarks ↗'; source.append(srcName);
  wrap.append(source);

  function draw() {
    area.replaceChildren(); legend.replaceChildren(); summary.replaceChildren();
    const ns='http://www.w3.org/2000/svg', w=720, h=300, left=48, right=22, top=24, bottom=42;
    const pw=w-left-right, ph=h-top-bottom;
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label',metric==='engagement'?'השוואת שיעור מעורבות חציוני בין 2025 ל-2026':'השוואת פוסטים חציוניים בשבוע בין 2025 ל-2026');
    const vals=platforms.flatMap(p => (p[metric]||[]).filter(v=>v!==null));
    const max=Math.ceil(Math.max(...vals)*1.15);
    for(let i=0;i<=4;i++){
      const v=max*i/4, y=top+ph-(v/max)*ph;
      const line=document.createElementNS(ns,'line');
      line.setAttribute('x1',left);line.setAttribute('x2',w-right);line.setAttribute('y1',y);line.setAttribute('y2',y);line.setAttribute('class','trend-gridline');svg.append(line);
      const t=document.createElementNS(ns,'text');t.setAttribute('x',left-10);t.setAttribute('y',y+4);t.setAttribute('text-anchor','end');t.setAttribute('class','trend-axis-label');t.textContent=v.toFixed(metric==='engagement'?1:1);svg.append(t);
    }
    [{x:left,label:'2025'},{x:left+pw,label:'2026'}].forEach(a=>{
      const t=document.createElementNS(ns,'text');t.setAttribute('x',a.x);t.setAttribute('y',h-13);t.setAttribute('text-anchor',a.label==='2025'?'start':'end');t.setAttribute('class','trend-axis-label');t.textContent=a.label;svg.append(t);
    });
    platforms.forEach(p=>{
      const data=p[metric]; if(!data || data[0]===null || data[1]===null) return;
      const pts=data.map((v,i)=>(left+i*pw)+','+(top+ph-v/max*ph)).join(' ');
      const line=document.createElementNS(ns,'polyline');line.setAttribute('points',pts);line.setAttribute('fill','none');line.setAttribute('stroke',p.color);line.setAttribute('stroke-width','3');line.setAttribute('stroke-linecap','round');line.setAttribute('vector-effect','non-scaling-stroke');svg.append(line);
      data.forEach((v,i)=>{const c=document.createElementNS(ns,'circle');c.setAttribute('cx',left+i*pw);c.setAttribute('cy',top+ph-v/max*ph);c.setAttribute('r','5');c.setAttribute('fill',p.color);c.setAttribute('stroke','#fff');c.setAttribute('stroke-width','2');svg.append(c);});
    });
    area.append(svg);
    platforms.forEach(p=>{
      const b=document.createElement('span');b.className='trend-legend-item selected';
      const sw=document.createElement('span');sw.className='trend-swatch';sw.style.background=p.color;
      const txt=document.createElement('span');txt.textContent=p.name;b.append(sw,txt);legend.append(b);
    });
    platforms.forEach(p=>{
      const data=p[metric];const card=document.createElement('div');card.className='trend-stat';
      const name=document.createElement('strong');name.textContent=p.name;card.append(name);
      if(!data || data[1]===null){
        const v=document.createElement('span');v.textContent='אין נתון השוואתי';card.append(v);
      } else {
        const v=document.createElement('span');
        if(metric==='engagement') v.textContent=data[0]===null?'—':data[0].toFixed(1)+'% → '+data[1].toFixed(1)+'%';
        else v.textContent=(data[0]===null?'—':data[0].toFixed(1))+' → '+data[1].toFixed(1)+' פוסטים/שבוע';
        card.append(v);
        if(data[0]!==null){const delta=document.createElement('small');const change=((data[1]-data[0])/data[0])*100;delta.textContent=(change>0?'+':'')+change.toFixed(0)+'%';delta.className=change<0?'trend-down':'trend-up';card.append(delta);}
      }
      summary.append(card);
    });
  }
  draw();
})();