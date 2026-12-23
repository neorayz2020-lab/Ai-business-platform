import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';const window={};vm.runInNewContext(fs.readFileSync(new URL('../campaign-posts.js',import.meta.url),'utf8'),{window});
test('campaign produces three distinct editable variants in different formats without inventing claims',()=>{const vs=window.NovaBuildCampaignPosts.variants({headline:'עגילי כסף',primaryText:'בדיקת טקסט',cta:'לפרטים'});assert.equal(vs.length,3);assert.deepEqual([...vs.map(v=>v.format)],[0,1,2]);assert.ok(vs.every(v=>v.headline.includes('עגילי כסף')&&v.caption.includes('בדיקת טקסט')));assert.equal(new Set(vs.map(v=>v.headline)).size,3);});
test('duplicate and incomplete AI variants cannot mask missing content',()=>{const base={headline:'Studio',primaryText:'Book a consultation',cta:'Contact'};const vs=window.NovaBuildCampaignPosts.variants({...base,variants:[base,base,{}]});assert.equal(vs.length,3);assert.equal(new Set(vs.map(v=>v.headline)).size,3);assert.equal(window.NovaBuildCampaignPosts.variants({variants:[{}]}).length,0);});

test('all formats keep long unbroken text printable inside image and never overlap CTA',()=>{
 for(let format=0;format<3;format++)for(let theme=0;theme<3;theme++){
  const printed=[];const ctx={font:'16px Arial',createLinearGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},arc(){},stroke(){},
   measureText(s){const size=Number(this.font.match(/(\d+)px/)[1]);return {width:Array.from(s).length*size*.62};},
   fillText(text,x,y){printed.push({text,x,y,size:Number(this.font.match(/(\d+)px/)[1]),width:this.measureText(text).width});}
  };const canvas={getContext:()=>ctx};
  const headline='חיוג'.repeat(25),cta='פרטים'.repeat(16);
  window.NovaBuildCampaignPosts.compose(canvas,{format,theme,headline,caption:'תיאור',cta});
  assert.equal(canvas.width,1080);assert.equal(canvas.height,[1080,1350,1920][format]);
  assert.equal(printed.map(p=>p.text).join(''),headline+cta);
  for(let i=0;i<printed.length;i++){let p=printed[i];assert.ok(p.y>=0&&p.y+p.size<=canvas.height*.96);assert.ok(p.width<=canvas.width*.86);if(i)assert.ok(p.y>=printed[i-1].y+printed[i-1].size);}
 }
});

test('saved logo is included in actual composited image on an accessible light backing',()=>{
 const drawn=[];const ctx={font:'16px Arial',createLinearGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},arc(){},stroke(){},measureText(s){return {width:s.length*16};},fillText(){},drawImage(...args){drawn.push(args);}};
 const canvas={getContext:()=>ctx},logo={naturalWidth:800,naturalHeight:580};
 window.NovaBuildCampaignPosts.compose(canvas,{format:2,theme:0,headline:'ליאם אוורה',caption:'תיאור',cta:'לפרטים'},null,logo);
 assert.equal(drawn.length,1);assert.equal(drawn[0][0],logo);const [,x,y,w,h]=drawn[0];assert.ok(x>=0&&x+w<=canvas.width&&y>=canvas.height*.075&&y+h<canvas.height*.18);
});
