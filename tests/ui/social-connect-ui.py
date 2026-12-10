import asyncio, sys
from playwright.async_api import async_playwright
# Fake signed-in session; checks the return-from-Meta flow: the claim is removed from the address bar and sent to finalize once.
STUB = r"""
window.__invokes = []; window.__rows = [];
const fq = (t) => { const q = { select(){return q;}, eq(){return q;}, order(){return q;}, limit(){return q;}, in(){return q;}, gte(){return q;}, delete(){return q;}, maybeSingle(){return Promise.resolve({data:null,error:null});},
  then(r,j){ return Promise.resolve({ data: t==='social_connections' ? window.__rows : [], error:null }).then(r,j); } }; return q; };
const fakeClient = { from: fq, rpc: async () => ({ data:false }), auth: { getSession: async () => ({ data:{ session:{ access_token:'t' } } }) },
  functions: { invoke: async (name, { body }) => { window.__invokes.push(body);
    if (body.action==='ping') return { data:{ ok:true, configured:true }, error:null };
    if (body.action==='finalize') { window.__rows=[{id:'c1',platform:'facebook',account_name:'זפרני עבודות זכוכית',status:'active'}]; return { data:{ ok:true, accounts:['Facebook זפרני עבודות זכוכית'] }, error:null }; }
    return { data:null, error:{ message:'x' } }; } } };
Object.defineProperty(window, 'NovaBuildAuth', { configurable:true, get(){ return window.__nbAuth; }, set(v){ window.__nbAuth = Object.assign(v||{}, { getClient:()=>fakeClient, getCurrentUser:()=>({id:'u1'}), listWebsiteProjects: async()=>[], getOrCreateEcommerceStore: async()=>({id:'s1'}) }); } });
"""
CLAIM = 'Q' * 43
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 900})
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.add_init_script(STUB)
        await pg.route('**/*', lambda route: route.abort() if not route.request.url.startswith('http://127.0.0.1') else route.continue_())
        await pg.goto('http://127.0.0.1:8765/index.html?social=review#connections&claim=' + CLAIM, wait_until='load')
        await pg.wait_for_timeout(300)
        url_after = pg.url
        await pg.wait_for_timeout(1500)
        inv = await pg.evaluate('window.__invokes')
        text = await pg.inner_text('#socialConnect')
        card = await pg.evaluate("document.querySelector('.cn-card[data-net=facebook] em')?.textContent || ''")
        await pg.screenshot(path='/home/claude/tests/ui_social.png')
        res = {
          'claim_removed_from_address_bar': 'claim=' not in url_after and 'social=' not in url_after,
          'finalize_called_once_with_claim': [i for i in inv if i.get('action')=='finalize'] == [{'action':'finalize','claim':CLAIM}],
          'success_message': 'חובר בהצלחה' in text,
          'card_shows_connected': 'מחובר' in card and 'זכוכית' in card,
          'no_page_errors': not errors,
        }
        # no_pages message
        pg2 = await b.new_page(); await pg2.add_init_script(STUB)
        await pg2.route('**/*', lambda route: route.abort() if not route.request.url.startswith('http://127.0.0.1') else route.continue_())
        await pg2.goto('http://127.0.0.1:8765/index.html?social=no_pages#connections'); await pg2.wait_for_timeout(1500)
        res['no_pages_message'] = 'לא החזיר אף עמוד' in await pg2.inner_text('#socialConnect')
        res['no_finalize_without_claim'] = not [i for i in await pg2.evaluate('window.__invokes') if i.get('action')=='finalize']
        await b.close()
        for k, v in res.items(): print(('✓ ' if v else '✗ ') + k)
        if errors: print(errors)
        sys.exit(0 if all(res.values()) else 1)
asyncio.run(main())
