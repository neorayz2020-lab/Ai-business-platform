"""Main assistant result actions: local fake agent response, real browser downloads."""
import json, os, shutil, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[2]
HTML='''<!doctype html><html dir=rtl><meta name=viewport content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/styles.css">
<main style="max-width:720px;margin:auto;padding:12px"><form id="quickPrompt"><button type=submit>שלח</button></form><p id="ssMsg"></p></main>
<script>let owner={id:"owner-a"};window.NovaBuildAuth={getCurrentUser:()=>owner,getClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"fixture-token"}}})}}),getGenerationProfileCached:()=>({business_name:"ליאם אוורה"})};</script>
<script src="/team-dispatch.js"></script>'''
SVG='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="580"><circle cx="200" cy="220" r="100" fill="#333"/><text x="100" y="450">ליאם אוורה</text></svg>'
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
    def do_GET(self):
        if self.path=='/fixture':
            self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(HTML.encode())
        else:super().do_GET()
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=ROOT)) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
        for width in (390,1440):
            page=browser.new_page(viewport={'width':width,'height':850},accept_downloads=True)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            calls=[]
            def agent(route):
                request=route.request.post_data_json;calls.append(request['agent']);assert request['name']=='ליאם אוורה'
                result={'concepts':[{'style':'סמל '+str(i),'svg':SVG} for i in range(6)]} if request['agent']=='logo' else {'text':'טיוטת מחקר'}
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'result':result},ensure_ascii=False))
            page.route('**/api/team-task',agent);page.goto(f'http://127.0.0.1:{server.server_port}/fixture')
            page.evaluate("NovaBuildTeam.handle('תכין לוגו לעסק')")
            panel=page.locator('#nbTeamResult');expect(panel.locator('img')).to_have_count(6)
            with page.expect_download() as info:panel.get_by_role('button',name='SVG',exact=True).first.click()
            assert 'ליאם אוורה' in info.value.path().read_text()
            with page.expect_download() as info:panel.get_by_role('button',name='PNG שקוף').first.click()
            assert info.value.path().read_bytes().startswith(b'\x89PNG')
            page.evaluate("NovaBuildTeam.handle('מחקר מתחרים')")
            expect(panel).to_contain_text('טיוטת מחקר')
            with page.expect_download() as info:panel.get_by_role('button',name='הורד את הטיוטה').click()
            assert 'טיוטת מחקר' in info.value.path().read_text()
            assert calls==['logo','research']
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.evaluate("owner=null;window.dispatchEvent(new CustomEvent('novabuild:auth-state',{detail:{signedIn:false}}))")
            expect(panel).to_have_count(0)
            assert not errors,errors
            page.close();print(f'PASS {width}px: main agent routes, SVG and transparent PNG actual download, text export, isolation on signout, no horizontal overflow')
        browser.close()
