import asyncio, sys
from playwright.async_api import async_playwright
# Fake signed-in session; checks the return-from-Meta flow: the claim is removed from the address bar and sent to finalize once.
STUB = r"""
window.__invokes = []; window.__rows = [];
const fq = (t) => { const q = { select(){return q;}, eq(){return q;}, order(){return q;}, limit(){return q;}, in(){return q;}, gte(){return q;}, delete(){return q;}, maybeSingle(){return Promise.resolve({data:null,error:null});},
  then(r,j){ return Promise.resolve({ data: t==='social_connections' ? window.__rows : [], error:null }).then(r,j); } }; return q; };
window.__uploads = [];
const fakeStorage = { from: (b) => ({ upload: async (path, blob, o) => { window.__uploads.push({ b, path, type: o.contentType, size: blob.size }); return { error: null }; }, getPublicUrl: (path) => ({ data: { publicUrl: 'https://proj.supabase.co/storage/v1/object/public/' + b + '/' + path } }) }) };
const fakeClient = { storage: fakeStorage, from: fq, rpc: async () => ({ data:false }), auth: { getSession: async () => ({ data:{ session:{ access_token:'t' } } }) },
  functions: { invoke: async (name, { body }) => { window.__invokes.push(body);
    if (body.action==='ping') return { data:{ ok:true, configured:true }, error:null };
    if (body.action==='publish') return { data:{ ok:true, externalId:'pp_1' }, error:null };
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
        # picture upload: type text first, upload a PNG, the text must survive, the post must carry the uploaded JPEG link
        await pg.evaluate("document.querySelectorAll('.welcome-gate,[id*=welcome],[class*=splash]').forEach(e=>{ if(getComputedStyle(e).position==='fixed') e.remove(); }); showView('connections')")
        await pg.wait_for_timeout(300)
        await pg.fill('#socialText', 'פוסט בדיקה עם תמונה')
        png = __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==')
        await pg.set_input_files('#socialPhoto', files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': png}])
        await pg.wait_for_selector('.sc-photo img')
        up = await pg.evaluate('window.__uploads')
        res['upload_to_own_folder_as_jpeg'] = len(up) == 1 and up[0]['b'] == 'media' and up[0]['path'].startswith('u1/social-') and up[0]['type'] == 'image/jpeg'
        res['text_kept_after_upload'] = (await pg.input_value('#socialText')) == 'פוסט בדיקה עם תמונה'
        await pg.check('input[name=approved]'); await pg.click('#socialConnect form button[type=submit]'); await pg.wait_for_timeout(500)
        pub = [i for i in await pg.evaluate('window.__invokes') if i.get('action')=='publish']
        res['publish_sends_uploaded_image'] = len(pub) == 1 and pub[0]['imageUrl'].endswith(up[0]['path']) and pub[0]['text'] == 'פוסט בדיקה עם תמונה'
        res['form_cleared_after_post'] = (await pg.input_value('#socialText')) == '' and await pg.locator('.sc-photo img').count() == 0
        await pg.screenshot(path='/home/claude/tests/ui_social_photo.png')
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
