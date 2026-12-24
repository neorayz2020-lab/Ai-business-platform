import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const src=fs.readFileSync(new URL('../store-bot.js',import.meta.url),'utf8'),window={};vm.runInNewContext(src,{window,document:{getElementById:()=>null}});const bot=window.NovaStoreBot;
test('the store bot understands everyday requests',()=>{for(const [kind,...lines] of [
 ['build','תבנה לי חנות לתכשיטי כסף','לבנות לי חנות','תוסיף 5 מוצרים של נרות','build me a store for candles'],
 ['edit','תעשה את החנות יותר יוקרתית','צור קטגוריה טבעות','כתוב תיאור חנות שיווקי יותר','צבע כחול'],
 ['status','מה חסר בחנות?','החנות מוכנה לפרסום?'],['stats','כמה כניסות היו?','אילו סלים ננטשו'],['orders','כמה הזמנות יש?'],
 ['publish','תפרסם את החנות','איך לפרסם?'],['add','תוסיף מוצר טבעת כסף במחיר 199','תוסיף מוצר'],['price','תשנה מחיר של טבעת ל 200'],['delete','תמחק את כל המוצרים'],['ask','איך כדאי לצלם תכשיטים?']])
 for(const line of lines)assert.equal(bot.classify(line),kind,line);});
test('a short answer is what the store sells, a request to change something is not',()=>{for(const x of ['תכשיטים','יהלומים','נרות סויה','תיקים'])assert.equal(bot.isCommand(x),false,x);for(const x of ['תעשה את החנות יותר יוקרתית','תשנה צבע לכחול','צבע זהב','תוסיף קטגוריה טבעות','כתוב תיאור חנות שיווקי יותר'])assert.equal(bot.isCommand(x),true,x);assert.equal(bot.sentence('תכשיטים'),'חנות למכירת תכשיטים');for(const x of ['נר','לחם','ring'])assert.ok(bot.sentence(x).length>=10,x);assert.equal(bot.parseBuild('תבנה לי חנות תכשיטים').brief,'תכשיטים');});
test('a product and a build request are read from the text',()=>{
 assert.deepEqual({...bot.parseProduct('תוסיף מוצר טבעת כסף במחיר 199 ₪')},{name:'טבעת כסף',price:'199'});assert.deepEqual({...bot.parseProduct('תוסיף מוצר')},{name:'',price:''});
 assert.deepEqual({...bot.parseBuild('תבנה לי חנות לתכשיטי כסף עם 8 מוצרים')},{brief:'לתכשיטי כסף',count:8});assert.equal(bot.parseBuild('לבנות לי חנות').brief,'');});
test('the bot cannot publish, delete or save a price, and uses the free model only',()=>{
 assert.doesNotMatch(src,/updateEcommerceStore|saveEcommerceProduct|deleteEcommerce|toggleStorePublish|saveProductButton|product-delete/);assert.match(src,/providerPolicy: 'free-only'/);assert.doesNotMatch(src.replace(/box\.innerHTML = [^;]*;/,''),/innerHTML/);});
