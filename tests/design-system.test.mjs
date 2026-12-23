import fs from 'node:fs'; import vm from 'node:vm'; import test from 'node:test'; import assert from 'node:assert/strict';
const window={}, data={}; const storage={getItem:k=>data[k],setItem:(k,v)=>data[k]=v}; vm.runInNewContext(fs.readFileSync(new URL('../design-system.js',import.meta.url),'utf8'),{window,localStorage:storage}); const D=window.NovaBuildDesignSystem;
test('modular design library uses 12 heroes, 20 palettes, 12 Hebrew font pairs and 10 sections',()=>{assert.equal(D.heroes.length,12);assert.equal(Object.keys(D.palettes).length,20);assert.equal(D.fonts.length,12);assert.equal(D.sectionNames.length,10);for(const p of D.descriptors){const c=D.colors(p);assert.ok(D.contrast(c.paper,c.ink)>=4.5);assert.ok(D.contrast(c.accent,D.fg(c.accent))>=4.5);assert.ok(D.css(p,true).includes('design-modular'));}});
test('custom colors cannot inject CSS and get readable foreground',()=>{let p=D.normalize({customPalette:{dark:'#ffffff',accent:'#808080',paper:'#111111'}});const c=D.colors(p);assert.ok(D.contrast(c.paper,c.ink)>=4.5);assert.ok(!D.normalize({customPalette:{dark:'url(x)',accent:'#000000',paper:'#ffffff'}}).customPalette);});
test('recent combinations separated per account',()=>{const r=D.normalize({hero:11});D.remember('ownerA',r);assert.equal(D.history('ownerA').length,1);assert.equal(D.history('ownerB').length,0);assert.notEqual(D.key(D.pick({account:'ownerA',exclude:[r]})),D.key(r));});
test('all twelve hero compositions use visibly distinct layout rules and modular section variations',()=>{
 const styles=Array.from({length:12},(_,hero)=>D.css(D.normalize({hero,palette:'midnight'}),true));
 const compositions=styles.map(css=>css.match(/body\.design-modular \.recipe-visual\{[^}]+\}/)?.[0]);
 assert.equal(compositions.filter(Boolean).length,12);
 assert.equal(new Set(compositions).size,12);
 assert.match(styles[1],/grid-template-areas:"copy photo"/);
 assert.match(styles[5],/clip-path:polygon/);
 assert.match(styles[9],/border-radius:50% 50% 0 0/);
});
