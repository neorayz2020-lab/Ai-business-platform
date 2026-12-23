import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const window={};
vm.runInNewContext(fs.readFileSync(new URL('../site-luxe.js',import.meta.url),'utf8'),{window});
const base={lang:'he',name:'סטודיו לדוגמה',headline:'מקלחוני זכוכית בהתאמה',subheadline:'תכנון לפי המידה שלכם',button:'קבלו הצעה',colors:{dark:'#172124'}, images:{hero:'https://example.test/photo.jpg'},services:[{title:'מקלחונים',text:'לפי מידה'}]};
const build=d=>window.NovaBuildLuxe.build({...base,...d});
test('business brief layout controls the actual generated hero, not just the design plan',()=>{
  const split=build({layout:'split',designStyle:'architectural'});
  assert.match(split,/lang="he" dir="rtl"/);
  assert.match(split,/hero--split style--architectural/);
  assert.match(split,/hero-split-photo"><img/);
  assert.ok(split.indexOf('id="services"') < split.indexOf('id="about"'));
  assert.match(split,/href="#contact"/);
  const centered=build({layout:'centered',designStyle:'corporate',lang:'en'});
  assert.match(centered,/lang="en" dir="ltr"/);
  assert.match(centered,/hero--centered style--corporate/);
  assert.doesNotMatch(centered,/hero-split-photo"><img/);
});
test('shop preview reaches the real catalog without dead service links',()=>{
  const shop=build({siteType:'חנות אונליין',products:[{name:'טבעת',description:'תיאור',price:150,image:'https://example.test/ring.jpg'}]});
  assert.match(shop,/href="#products"/);
  assert.doesNotMatch(shop,/href="#services"/);
  assert.ok(shop.indexOf('id="products"') < shop.indexOf('id="about"'));
  assert.match(shop,/alt="טבעת"/);
  const empty=build({siteType:'Online store',products:[]});
  assert.doesNotMatch(empty,/href="#products"|href="#services"/);
});
test('selected design mode changes section structure, navigation and typography',()=>{
 const min=build({designStyle:'minimal'}), corp=build({designStyle:'corporate'}), lux=build({designStyle:'luxury'});
 assert.match(min,/<body class="design--minimal/); assert.match(corp,/<body class="design--corporate/); assert.match(lux,/<body class="design--luxury/);
 assert.ok(min.indexOf('id="about"')<min.indexOf('id="services"'));
 assert.ok(lux.indexOf('id="services"')<lux.indexOf('id="about"'));
 assert.match(min,/design--minimal \.nav\{position:relative/);
});
