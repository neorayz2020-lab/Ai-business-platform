import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const window={}; vm.runInNewContext(fs.readFileSync(new URL('../site-image-policy.js',import.meta.url),'utf8'),{window});
const policy=window.NovaBuildImagePolicy;
test('owner photos outrank generated photos and no duplicate across slots',()=>{
 const a=policy.select({hero:'https://example.test/owner.jpg',gallery:['https://example.test/owner.jpg']},{hero:'https://example.test/wrong.jpg',service1:'https://example.test/owner.jpg',service2:'https://example.test/two.jpg',service3:'https://example.test/two.jpg'});
 assert.equal(a.hero,'https://example.test/owner.jpg'); assert.equal(a.service1,undefined); assert.equal(a.service2,'https://example.test/two.jpg'); assert.equal(a.service3,undefined); assert.equal(a.gallery.length,0);
});
test('specific service and actual business context always reach image engines',()=>{const p=policy.roles({sections:[{title:'מקלחונים',text:'זכוכית מחוסמת'}],imagePrompts:{service1:'cat'}},'זפרני','התקנת מקלחונים'); assert.match(p.service1,/התקנת מקלחונים/); assert.match(p.service1,/זכוכית מחוסמת/); assert.match(p.service1,/never override business/);});
test('invalid image URLs excluded',()=>assert.equal(policy.safe('javascript:alert(1)'),''));
test('different crops of one photograph cannot repeat across roles',()=>{const a=policy.select({hero:'https://example.test/glass.jpg?w=800'},{about:'https://example.test/glass.jpg?w=1200',gallery:['https://example.test/glass.jpg#photo']});assert.equal(a.about,undefined);assert.equal(a.gallery.length,0);});
test('owner service photos and owner gallery beat AI and dedupe transformed copies',()=>{
 const a=policy.select({service1:'https://images.test/owner-service.jpg',gallery:['https://images.test/owner-gallery.jpg']},{service1:'https://images.test/wrong.jpg',service2:'https://images.test/owner-gallery.jpg?resize=1',gallery:['https://images.test/other.jpg']});
 assert.equal(a.service1,'https://images.test/owner-service.jpg');assert.equal(a.service2,undefined);
 assert.deepEqual([...a.gallery],['https://images.test/owner-gallery.jpg','https://images.test/other.jpg']);
});
test('a service photo remains bound to its title, never a different service',()=>{
 assert.equal(policy.serviceMatch('  תכנון   מטבח','תכנון מטבח'),true);
 assert.equal(policy.serviceMatch('Haircut','haircut'),true);
 assert.equal(policy.serviceMatch('מקלחון','דלת'),false);
 assert.equal(policy.serviceMatch('',''),false);
});
