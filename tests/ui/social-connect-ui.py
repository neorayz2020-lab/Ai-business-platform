import asyncio, sys, os, mimetypes
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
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
    if (body.action==='finalize') { window.__rows=[{id:'c1',platform:'facebook',account_name:'זפרני עבודות זכוכית',status:'active'},{id:'c2',platform:'instagram',account_name:'@zefrni__glass',status:'active'}]; return { data:{ ok:true, accounts:['Facebook זפרני עבודות זכוכית'] }, error:null }; }
    return { data:null, error:{ message:'x' } }; } } };
Object.defineProperty(window, 'NovaBuildAuth', { configurable:true, get(){ return window.__nbAuth; }, set(v){ window.__nbAuth = Object.assign(v||{}, { getClient:()=>fakeClient, getCurrentUser:()=>({id:'u1'}), listWebsiteProjects: async()=>[], getOrCreateEcommerceStore: async()=>({id:'s1'}) }); } });
"""
CLAIM = 'Q' * 43
# Serve the repo files straight from disk inside the browser (no web server needed).
async def serve(route):
    url = route.request.url
    if not url.startswith('http://127.0.0.1:8765/'): return await route.abort()
    rel = url.split('8765/', 1)[1].split('?')[0].split('#')[0] or 'index.html'
    path = os.path.normpath(os.path.join(ROOT, rel))
    if not path.startswith(ROOT) or not os.path.isfile(path): return await route.fulfill(status=404, body='')
    await route.fulfill(status=200, body=open(path, 'rb').read(), content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 900})
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.add_init_script(STUB)
        await pg.route('**/*', serve)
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
        # Instagram without a picture is stopped in the browser with a clear message
        await pg.evaluate("showView('connections')"); await pg.wait_for_timeout(200)
        await pg.fill('#socialText', 'בדיקה'); await pg.check('input[name=targets][value=c2]'); await pg.check('input[name=approved]')
        await pg.click('#socialConnect form button[type=submit]'); await pg.wait_for_timeout(300)
        res['instagram_needs_picture_message'] = 'באינסטגרם חובה תמונה' in await pg.inner_text('#socialConnect') and not [i for i in await pg.evaluate('window.__invokes') if i.get('action')=='publish']
        # picture upload: type text first, upload a PNG, the text must survive, the post must carry the uploaded JPEG link
        await pg.evaluate("document.querySelectorAll('.welcome-gate,[id*=welcome],[class*=splash]').forEach(e=>{ if(getComputedStyle(e).position==='fixed') e.remove(); }); showView('connections')")
        await pg.wait_for_timeout(300)
        await pg.fill('#socialText', 'פוסט בדיקה עם תמונה')
        png = __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==')
        res['file_input_hidden'] = await pg.evaluate("getComputedStyle(document.getElementById('socialPhoto')).display === 'none'")
        await pg.screenshot(path='/home/claude/tests/ui_social_form.png')
        await pg.set_input_files('#socialPhoto', files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': png}])
        await pg.wait_for_selector('.sc-photo img')
        up = await pg.evaluate('window.__uploads')
        res['upload_to_own_folder_as_jpeg'] = len(up) == 1 and up[0]['b'] == 'media' and up[0]['path'].startswith('u1/social-') and up[0]['type'] == 'image/jpeg'
        res['text_kept_after_upload'] = (await pg.input_value('#socialText')) == 'פוסט בדיקה עם תמונה'
        await pg.check('input[name=approved]'); await pg.click('#socialConnect form button[type=submit]'); await pg.wait_for_timeout(500)
        pub = [i for i in await pg.evaluate('window.__invokes') if i.get('action')=='publish']
        res['publish_to_both_accounts_with_image'] = len(pub) == 2 and {x['connectionId'] for x in pub} == {'c1','c2'} and all(x['imageUrl'].endswith(up[0]['path']) and x['text'] == 'פוסט בדיקה עם תמונה' for x in pub)
        txt = await pg.inner_text('#socialConnect')
        res['result_per_account'] = 'Facebook זפרני' in txt and 'Instagram @zefrni__glass' in txt
        res['form_cleared_after_post'] = (await pg.input_value('#socialText')) == '' and await pg.locator('.sc-photo img').count() == 0
        await pg.screenshot(path='/home/claude/tests/ui_social_photo.png')
        # no_pages message
        pg2 = await b.new_page(); await pg2.add_init_script(STUB)
        await pg2.route('**/*', serve)
        await pg2.goto('http://127.0.0.1:8765/index.html?social=no_pages#connections'); await pg2.wait_for_timeout(1500)
        res['no_pages_message'] = 'לא החזיר אף עמוד' in await pg2.inner_text('#socialConnect')
        res['no_finalize_without_claim'] = not [i for i in await pg2.evaluate('window.__invokes') if i.get('action')=='finalize']
        await b.close()
        for k, v in res.items(): print(('✓ ' if v else '✗ ') + k)
        if errors: print(errors)
        sys.exit(0 if all(res.values()) else 1)
asyncio.run(main())
