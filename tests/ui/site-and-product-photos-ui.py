"""Render the real site template and product form against local-only test data."""
import base64
import os
import re
import random
import struct
import zlib
import shutil
import subprocess
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n0sAAAAASUVORK5CYII=')
# A genuine, decodable PNG above the upload limit (not just a large invalid buffer).
def noisy_png(width=1400, height=1400):
    rng = random.Random(42)
    def chunk(kind, body):
        return struct.pack('>I',len(body)) + kind + body + struct.pack('>I',zlib.crc32(kind+body) & 0xffffffff)
    pixels = b''.join(b'\x00' + rng.randbytes(width * 3) for _ in range(height))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR',struct.pack('>IIBBBBB', width,height,8,2,0,0,0)) + chunk(b'IDAT',zlib.compress(pixels)) + chunk(b'IEND',b'')
LARGE_PNG = noisy_png()
assert len(LARGE_PNG)>5*1024*1024
form = re.search(r'<form\b[^>]*\bid="productForm"[^>]*>.*?</form>', (ROOT/'index.html').read_text(), re.S).group()
MOCK = """
let added=[], resolver;
window.uploaded=added;
window.NovaBuildAuth={
 getCurrentUser:()=>({id:'test-owner'}),getClient:()=>({storage:{from:()=>({
 upload:async(path,file)=>{
  added.push({path,type:file.type,size:file.size});
  if(added.length===1) await new Promise(r=>{resolver=r});
  return {};
 },
 getPublicUrl:path=>({data:{publicUrl:'https://example.test/'+path}})
 })}}),saveEcommerceProduct:async payload=>{window.saved=payload}
};
window.finishUpload=()=>resolver();
"""
HTML = ('<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<link rel="stylesheet" href="/ecommerce.css"><main id="view-store"><button id="addProduct">הוסף</button>'
        + form + '<div id="productRows"></div><div id="orderRows"></div><script>' + MOCK + '</script><script src="/ecommerce.js"></script></main>')
OWNER_SITE_HTML = ('<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1">'
    '<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/app-plus.css"><main id="view-builder">'
    '<input id="siteImage" type="url"><input id="siteImageAbout" type="url"><input id="siteImageAmbience" type="url"><input id="siteGallery" value="[]" type="hidden">'
    + ''.join(f'<input id="service{i}Title" value="{["מקלחונים","דלתות","מראות"][i-1]}"><input id="siteImageService{i}" type="hidden"><input id="siteImageService{i}For" type="hidden">' for i in (1,2,3))
    + '<div class="builder-actions"></div><script>window.NovaBuildAuth={getCurrentUser:()=>({id:"test-owner"}),getClient:()=>({storage:{from:()=>({upload:async()=>({}),getPublicUrl:path=>({data:{publicUrl:"https://example.test/"+path}})})}})};</script>'
    '<script src="/site-image-policy.js"></script><script src="/site-photos.js"></script></main>')
SITE = """
require('./site-luxe.js');
console.log(window.NovaBuildLuxe.build({
 lang:'he',siteType:process.argv[1],layout:process.argv[2],designStyle:'architectural',
 name:'סטודיו לדוגמה',headline:'זכוכית מדויקת לבית שלכם',subheadline:'מקלחונים ומחיצות בתכנון לפי המידה שלכם',
 button:'קבלו הצעה',colors:{dark:'#172124',accent:'#b9925c',paper:'#f5f1e6',surface:'#fff',ink:'#182026',muted:'#53666b',soft:'#e9e3d2'},
 images:{hero:'https://example.test/hero.jpg'},
 services:[{title:'מקלחונים',text:'לפי מידה'}],products:[{name:'טבעת',description:'תיאור',price:150,image:'https://example.test/ring.jpg'}]
}));
"""
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
    def do_GET(self):
        if self.path in ('/photos', '/service', '/shop-demo','/owner-site-photos'):
            is_shop = self.path == '/shop-demo'
            content = OWNER_SITE_HTML if self.path=='/owner-site-photos' else HTML if self.path=='/photos' else subprocess.check_output(
                ['node','-e','global.window={};'+SITE,'חנות אונליין' if is_shop else 'אתר תדמית','centered' if is_shop else 'split'],
                cwd=ROOT,text=True)
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(content.encode())
        else:
            super().do_GET()

with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=ROOT)) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
        for width in (390,1440):
            page=browser.new_page(viewport={'width':width,'height':850})
            page.route('https://example.test/**',lambda route:route.fulfill(body=PNG,content_type='image/png'))
            page.route(re.compile(r'https://fonts\.'),lambda route:route.abort())
            page.goto(base+'/service')
            expect(page.locator('h1')).to_be_visible()
            expect(page.locator('.hero-split-photo img')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.goto(base+'/shop-demo')
            expect(page.locator('.hero a[href="#products"]')).to_be_visible()
            page.locator('.hero a[href="#products"]').click()
            expect(page.get_by_role('heading',name='טבעת')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.goto(base+'/owner-site-photos')
            page.locator('.photo-panel summary').click()
            owner_slot=page.locator('.photo-slot').filter(has_text='תמונה לשירות 1')
            expect(owner_slot).to_contain_text('מקלחונים')
            page.locator('input[type=file]').nth(4).set_input_files({'name':'service.png','mimeType':'image/png','buffer':PNG})
            expect(owner_slot.locator('img')).to_be_visible()
            expect(page.locator('#siteImageService1For')).to_have_value('מקלחונים')
            page.locator('#service1Title').fill('מעקות')
            expect(owner_slot.locator('img')).to_have_count(0)
            expect(owner_slot).to_contain_text('התמונה הקודמת לא תוצג')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.goto(base+'/photos')
            page.locator('#addProduct').click()
            page.locator('#productUpload').set_input_files([
                {'name':'wide.png','mimeType':'image/png','buffer':PNG},
                {'name':'portrait.png','mimeType':'image/png','buffer':PNG},
                {'name':'large-real.png','mimeType':'image/png','buffer':LARGE_PNG},
                {'name':'blocked.svg','mimeType':'image/svg+xml','buffer':b'<svg/>'},
                {'name':'big.png','mimeType':'image/png','buffer':b'x'*(5*1024*1024+1)},
                {'name':'broken.heic','mimeType':'image/heic','buffer':b'not-a-photo'}
            ])
            expect(page.locator('#saveProductButton')).to_be_disabled()
            page.evaluate('finishUpload()')
            expect(page.locator('#productPhotoPreview img')).to_have_count(3)
            expect(page.locator('#productUploadStatus')).to_contain_text('3 לא נוספו')
            expect(page.locator('#productUploadStatus')).to_contain_text('1 הותאמו')
            assert page.evaluate('uploaded[2].size <= 5 * 1024 * 1024')
            assert page.evaluate("['image/webp','image/png'].includes(uploaded[2].type)")
            images=page.locator('#productPhotoPreview img')
            second=images.nth(1).get_attribute('src')
            page.locator('[data-photo-main="1"]').click()
            expect(images.nth(0)).to_have_attribute('src',second)
            page.get_by_role('button',name='הסר תמונה 3').click()
            page.get_by_role('button',name='הסר תמונה 2').click()
            expect(images).to_have_count(1)
            page.locator('#productName').fill('טבעת בדיקה')
            page.locator('#productPrice').fill('150')
            page.locator('#saveProductButton').click()
            page.wait_for_function('window.saved != null')
            assert page.evaluate('saved.image_url')==second and page.evaluate('saved.images.length')==0
            assert page.evaluate('uploaded.length')==3
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.close()
            print(f'PASS {width}px: site layout, shop catalog CTA, product upload, blocked files, cover selection and saved photo')
        browser.close()
