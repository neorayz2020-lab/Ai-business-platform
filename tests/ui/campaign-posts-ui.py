"""Exercise the real campaign composer locally with no AI/network or paid publishing."""
import base64
import os
import shutil
import struct
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[2]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n0sAAAAASUVORK5CYII=')
HTML = '''<!doctype html><html lang=he dir=rtl><meta name=viewport content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/app-plus.css">
<main id="fixture" style="max-width:720px;margin:auto;padding:12px"></main><script src="/campaign-posts.js"></script>
<script>const campaign={headline:"תכשיטים בעיצוב נקי",primaryText:"הכירו את הקולקציה שלנו.",cta:"לפרטים",hashtags:["תכשיטים","סטייל"]};
window.draw=(lang)=>document.querySelector('#fixture').replaceChildren(
  NovaBuildCampaignPosts.mount(lang==='en'?{headline:'Fine jewelry',primaryText:'Discover the collection.',cta:'Explore',hashtags:['jewelry']}:campaign,
  'Instagram',{lang,businessName:lang==='en'?'AVÉRA':'ליאם אוורה',logoUrl:'https://brand-fixture.test/logo.png'})
);
draw('he');Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});</script>'''
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
    def do_GET(self):
        if self.path == '/fixture':
            self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.end_headers(); self.wfile.write(HTML.encode())
        else: super().do_GET()
def dimensions(data):
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    return struct.unpack('>II',data[16:24])
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=ROOT)) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
        for width in (390,1440):
            page=browser.new_page(viewport={'width':width,'height':850},accept_downloads=True)
            errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('https://brand-fixture.test/logo.png',lambda route:route.fulfill(body=PNG,content_type='image/png',headers={'Access-Control-Allow-Origin':'*'}))
            page.goto(f'http://127.0.0.1:{server.server_port}/fixture')
            cards=page.locator('.pr-post-variant');expect(cards).to_have_count(3)
            card=cards.first;canvas=card.locator('canvas')
            assert canvas.evaluate('c=>[c.width,c.height]')==[1080,1080]
            expect(card.get_by_alt_text('ליאם אוורה',exact=True)).to_be_visible()
            orig=canvas.evaluate('c=>c.toDataURL()')
            card.get_by_label('כותרת',exact=True).fill('תכשיטי כסף בעיצוב חדש')
            assert canvas.evaluate('c=>c.toDataURL()')!=orig
            card.get_by_label('טקסט הפוסט',exact=True).fill('טקסט ערוך ומדויק')
            expect(card).to_contain_text('טקסט ערוך ומדויק')
            card.get_by_label('פורמט תמונה').select_option('2')
            assert canvas.evaluate('c=>[c.width,c.height]')==[1080,1920]
            prior=canvas.evaluate('c=>c.toDataURL()')
            card.get_by_label('החלף תמונת פוסט').set_input_files({'name':'photo.png','mimeType':'image/png','buffer':PNG})
            expect(card.get_by_role('status')).to_contain_text('תמונת בעל העסק שולבה')
            assert canvas.evaluate('c=>c.toDataURL()')!=prior
            with page.expect_download() as info:card.get_by_role('button',name='הורד ושתף',exact=True).click()
            download=info.value;assert dimensions(download.path().read_bytes())==(1080,1920)
            assert download.suggested_filename=='story-novablink-post-1.png'
            expect(card.get_by_role('status')).to_contain_text('קובץ PNG הורד')
            card.get_by_label('פורמט תמונה').select_option('1')
            with page.expect_download() as info:card.get_by_role('button',name='הורד פוסט PNG',exact=True).click()
            assert dimensions(info.value.path().read_bytes())==(1080,1350)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.evaluate("draw('en')")
            expect(cards.first.get_by_label('Image format')).to_be_visible()
            expect(cards.first.get_by_role('button',name='Download and share')).to_be_visible()
            assert not errors,errors
            page.close()
            print(f'PASS {width}px: 3 variants, text editing, uploaded photo, all format dimensions, actual PNG downloads, fallback share, English controls, no overflow/page errors')
        browser.close()
