"""Actual site renderer + storefront UI for six sites and three stores.
Synthetic test content/images and mocked backend, NOT live AI model or billing test.
Run with playwright Chromium against a local HTTP server. Produces 18 screenshots.
"""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
import json, subprocess, os, shutil, hashlib
ROOT=Path(__file__).resolve().parents[2]
OUT=Path(os.getenv('SCREENSHOT_DIR',ROOT/'qa-screenshots')); OUT.mkdir(exist_ok=True,parents=True)
SITES=[
 ('barber','BARBER QA','מספרה עירונית','תספורות ותספורת זקן בתיאום מראש','haircut', 'editorial',1),
 ('law','LEGAL QA','ליווי משפטי לעסק','בדיקת חוזים וייעוץ משפטי לעסקים קטנים','law', 'corporate',2),
 ('restaurant','TAVOLA QA','מטבח ים תיכוני','מנות ים תיכוניות, סלטים ומנות עונתיות','food','luxury',3),
 ('contractor','CONSTRUCT QA','שיפוץ ובנייה','תכנון, ביצוע עבודות ושיפוץ פנים','construction','architectural',4),
 ('beauty','SKIN QA','טיפוח העור','טיפולי פנים וטיפוח בהתאמה אישית','beauty','minimal',5),
 ('gym','PULSE QA','כושר בתנועה','אימון כוח והדרכה אישית','gym','corporate',6),
]
STORES=[
 ('jewelry','NACRE QA','תכשיטים להמחשה','טבעת כסף לדוגמה','עגילי דוגמה','jewelry',0),
 ('fashion','FORM QA','ביגוד להמחשה','חולצת בדיקה','מכנסי בדיקה','clothing',6),
 ('electronics','TECH QA','אלקטרוניקה להמחשה','אוזניות בדיקה','מקלדת בדיקה','electronics',12),
]
# Purpose-made synthetic icon imagery so no external images or licenses, clearly marked QA fixture.
PATHS={
'haircut':'<path d="M90 95l120 140m0-140L90 235"/><circle cx="70" cy="75" r="30"/><circle cx="230" cy="75" r="30"/>',
'law':'<path d="M150 40v220M65 80h170M65 80l-38 95h76zM235 80l-38 95h76zM70 260h160"/>',
'food':'<circle cx="150" cy="150" r="85"/><circle cx="150" cy="150" r="61"/><path d="M22 45v204m0-150h20m-20 0H2M275 45v204"/>',
'construction':'<path d="M30 120l120-90 120 90v135H30zM110 255v-90h80v90"/><path d="M60 130h50v40H60z"/>',
'beauty':'<path d="M95 105h110v140H95zM125 80h50v25m-35-25V45h50m-95 60h110"/><circle cx="150" cy="175" r="22"/>',
'gym':'<path d="M60 150h180M65 95v110M235 95v110M20 120v60M280 120v60"/>',
'jewelry':'<circle cx="150" cy="170" r="70"/><path d="M105 95l45-65 45 65-45 28z"/>',
'clothing':'<path d="M100 55L42 90l30 63 40-17v120h78V136l40 17 30-63-60-35q-50 40-100 0z"/>',
'electronics':'<rect x="25" y="55" width="250" height="165" rx="10"/><path d="M150 220v35M90 255h120"/>'
}
def svg(kind,part='main'):
    color={'haircut':'#b48d63','law':'#aeb6d1','food':'#d9986d','construction':'#94b9b4','beauty':'#eab1c3','gym':'#92a66f','jewelry':'#c5a467','clothing':'#b7b5ca','electronics':'#71a6b9'}.get(kind,'#ddd')
    shape=PATHS[kind]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#1e2630"/><rect x="20" y="20" width="960" height="660" rx="35" fill="{color}" opacity=".2"/><g fill="none" stroke="{color}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" transform="translate(300 120) scale(1.5)">{shape}</g><text x="500" y="645" font-family="Arial" font-size="28" text-anchor="middle" fill="white">QA ILLUSTRATION · {kind.upper()} · {part.upper()}</text></svg>'
NODE="""
global.window={};require('./design-system.js');require('./site-luxe.js');const d=JSON.parse(process.argv[1]); const ds=window.NovaBuildDesignSystem;
const [id,name,headline,brief,kind,style,i]=d;
const img=key=>'https://qa-images.test/'+kind+'/'+key+'.svg';
const recipe=ds.descriptors[i]; console.log(window.NovaBuildLuxe.build({lang:'he',name,headline,subheadline:brief,button:'לפרטים',designStyle:style,recipe,contactHref:'#contact',colors:ds.colors(recipe),images:{hero:img('hero'),about:img('about'),services:[img('service1'),img('service2'),img('service3')]},services:[{title:headline,text:brief},{title:'היכרות',text:'מוצר בדיקה בלבד'},{title:'מידע',text:'תוכן לדוגמה בלבד'}],aboutTitle:'אודות העסק',aboutText:brief,benefits:[{title:'מידע נוסף',text:'טיוטת בדיקה'}],steps:[{title:'יצירת קשר',text:'בדיקה'}],faqs:[{question:'איך פונים?',answer:'דרך הטופס'}],contactHeading:'צרו קשר',contactText:'טופס בדיקה'}));
"""
HTML={row[0]:subprocess.check_output(['node','-e',NODE,json.dumps(row,ensure_ascii=False)],cwd=ROOT,text=True) for row in SITES}
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=ROOT,**kw)
    def log_message(self,*a):pass
    def do_GET(self):
        path=urlparse(self.path).path
        if path.startswith('/fixture/'):
            text=HTML[path.split('/')[-1]]
        elif path.startswith('/shop/'):
            text=(ROOT/'storefront.html').read_text().replace('<head>','<head><base href="/">',1)
        else:return super().do_GET()
        self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(text.encode())
def mock_store(row):
    slug,name,desc,p1,p2,kind,recipe=row
    image=lambda part:f'https://qa-images.test/{kind}/{part}.svg'
    store={'id':'store-'+slug,'name':name,'description':desc,'slug':slug,'status':'published','category':slug,'currency':'ILS','shipping_fee':30,'theme':{'recipe':{'hero':recipe%12,'font':recipe%12,'palette':['midnight','blush','cobalt'][recipe//6]},'hero_image':image('hero')}}
    products=[{'id':'19bd2fce-3034-492a-a86c-0bab383ca8e'+str(i+1),'name':n,'stock':3,'price':149+i*50,'currency':'ILS','description':'מוצר בדיקה בלבד','category':'QA','image_url':image('product'+str(i)), 'is_active':True} for i,n in enumerate([p1,p2])]
    return f"""window.supabase={{createClient:()=>({{from(table){{const q={{select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({{data:{json.dumps(store)}}}),then:resolve=>resolve({{data:{json.dumps(products)}}})}};return q;}},rpc:async()=>({{data:[]}})}})}};"""
with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server,sync_playwright() as p:
    Thread(target=server.serve_forever,daemon=True).start(); host=f'http://127.0.0.1:{server.server_port}'
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or p.chromium.executable_path,args=['--no-sandbox'])
    all_hashes=set()
    for w,h in ((390,844),(1440,900)):
        for row in SITES+STORES:
            key=row[0]; store=row in STORES
            page=browser.new_page(viewport={'width':w,'height':h}); errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
            if store:page.add_init_script(mock_store(row))
            def route(r):
                u=urlparse(r.request.url)
                if u.netloc=='qa-images.test':
                    pieces=u.path.strip('/').split('/')
                    r.fulfill(status=200,content_type='image/svg+xml',body=svg(pieces[0],pieces[-1].split('.')[0]))
                elif r.request.url.startswith(host):r.continue_()
                elif u.netloc in ('fonts.googleapis.com','fonts.gstatic.com'):r.fulfill(status=200,body='')
                elif 'jsdelivr.net' in u.netloc:r.fulfill(status=200,content_type='application/javascript',body='/* local stub installed by test */')
                else:r.abort()
            page.route('**/*',route)
            page.goto(host+('/shop/' if store else '/fixture/')+key)
            if store: expect(page.locator('#storeName')).to_contain_text(row[1]);expect(page.locator('#productGrid .sf-product')).to_have_count(2)
            else:expect(page.locator('h1')).to_contain_text(row[2]);expect(page.locator('.hero')).to_be_visible()
            page.emulate_media(reduced_motion='reduce'); page.evaluate("Promise.all([...document.images].filter(i=>i.src&&!i.hidden).map(i=>{i.loading='eager';return i.decode().catch(()=>null)}))");page.wait_for_timeout(350)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'overflow {key} {w}'
            bad=page.evaluate("[...document.images].filter(i=>i.getBoundingClientRect().width>0 && i.src.includes('qa-images.test') && (!i.complete||!i.naturalWidth)).map(i=>i.src)")
            assert not bad,(key,bad)
            assert not errors,(key,errors)
            if store:
                low=page.evaluate("""()=>{const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
                  const over=(c,b)=>{cv.fillStyle=`rgb(${b})`;cv.fillRect(0,0,1,1);cv.fillStyle=c;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data].slice(0,3)};
                  const bg=e=>{const chain=[];for(let n=e;n;n=n.parentElement)chain.unshift(getComputedStyle(n).backgroundColor);return chain.reduce((b,c)=>over(c,b),[255,255,255])};
                  const lum=c=>c.map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
                  return [...document.querySelectorAll('.nb-consent button,.nb-consent p,#productGrid .sf-button,.sf-checkout input,.sf-checkout textarea,.sf-checkout label,.sf-tools input')].filter(e=>e.getClientRects().length).map(e=>{const b=bg(e),x=lum(over(getComputedStyle(e).color,b)),y=lum(b);return [e.id||e.textContent.slice(0,20),+((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)]}).filter(x=>x[1]<4.5)}""")
                assert not low,('unreadable text',key,low)
            if not store:
                empty=page.evaluate("[...document.querySelectorAll('h1,h2,h3')].filter(h=>!h.textContent.trim()).map(h=>h.closest('section')?.id)")
                if empty: print('NOTE empty headings in fixture',key,empty)
                dead=page.evaluate("[...document.querySelectorAll('a[href^=\"#\"]')].map(a=>a.getAttribute('href')).filter(x=>x.length>1&&!document.getElementById(x.slice(1)))")
                assert not dead,(key,dead)
            path=OUT/f'{key}-{w}.png';page.screenshot(path=str(path),full_page=True)
            fingerprint=hashlib.sha256(path.read_bytes()).hexdigest();assert fingerprint not in all_hashes,'duplicate screenshot';all_hashes.add(fingerprint)
            print('PASS fixture visual',key,w,'(synthetic content/image; no provider call)',flush=True);page.close()
    browser.close()
print('All 18 visual fixture checks passed. This is not live AI image or quality verification.')
