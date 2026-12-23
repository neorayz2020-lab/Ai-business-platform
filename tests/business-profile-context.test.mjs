import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../supabase-auth.js',import.meta.url),'utf8');
test('generation context ignores other account profiles and opt-out even if cached',async()=>{
 const methods=source.slice(source.indexOf('getBusinessProfileCached:'),source.indexOf('async getBusinessProfile()'));
 const context={currentUser:{id:'a'},businessProfile:{user_id:'a',business_name:'Example'},document:{getElementById:()=>({checked:context.optedOut})},optedOut:false};
 const auth=vm.runInNewContext('({'+methods+' getBusinessProfile(){return this.getBusinessProfileCached()}})',context);
 assert.equal(auth.getGenerationProfileCached().business_name,'Example');
 assert.equal(await auth.getGenerationProfile(true),null);
 context.optedOut=true;assert.equal(await auth.getGenerationProfile(),null);
 context.optedOut=false;context.currentUser={id:'b'};assert.equal(auth.getGenerationProfileCached(),null);
 context.currentUser={id:'a'};context.businessProfile.onboarding_skipped=true;assert.equal(await auth.getGenerationProfile(),null);
});
test('business-agent payload cannot override profile policy after normalization',()=>assert.match(source,/body: \{ \.\.\.payload, mode, businessProfile: profile \? JSON\.stringify\(profile\) : '' \}/));
