"""Turnstile on the real index.html with the real CSP: fake Supabase client and fake Cloudflare script, no live services."""
import os, re, shutil, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[2]
CSP = re.search(r'Content-Security-Policy: (.+)', (ROOT / '_headers').read_text()).group(1).replace('; upgrade-insecure-requests', '')
SUPABASE = '''window.calls=[];window.captchaOn=false;const used=new Set();let user=null,cb=()=>{};
const guard=(name,t)=>{calls.push([name,t]);if(captchaOn&&(!t||used.has(t)))return{code:'captcha_failed',message:'captcha protection: request disallowed (timeout-or-duplicate)'};if(t)used.add(t);return null};
const q=new Proxy(function(){},{get:(_,k)=>k==='then'?(r=>r({data:null,error:null})):q,apply:()=>q});
const enter=()=>{user={id:'u1',email:'a@b.co'};cb('SIGNED_IN',{user});return{data:{user,session:{user}},error:null}};
window.supabase={createClient:()=>({from:()=>q,rpc:()=>q,storage:{from:()=>q},channel:()=>q,auth:{
 getSession:async()=>({data:{session:user?{user}:null}}),onAuthStateChange:f=>{cb=f},signOut:async()=>{user=null;cb('SIGNED_OUT',null);return{}},
 signUp:async o=>{const e=guard('signup',o.options.captchaToken);return e?{data:{},error:e}:{data:{user:null,session:null},error:null}},
 signInWithPassword:async o=>{const e=guard('signin',o.options.captchaToken);return e?{data:{},error:e}:o.password==='wrong-pass'?{data:{},error:{message:'Invalid login credentials'}}:enter()},
 resetPasswordForEmail:async(m,o)=>({error:guard('recovery',o.captchaToken)}),
 verifyOtp:async o=>{calls.push(['otp',o.token]);return enter()},updateUser:async o=>{calls.push(['update',o.password]);return{error:null}}}})};'''
TURNSTILE = '''let n=0;window.rendered=[];window.removed=0;window.turnstile={render(box,o){rendered.push(o);box.style.cssText=o.size==='compact'?'height:140px;width:150px;background:#222':'height:65px;min-width:300px;background:#222';
 const mode=window.tsMode||'pass';if(mode==='pass')setTimeout(()=>o.callback('tok-'+(++n)),window.tsDelay||30);if(mode==='fail'){setTimeout(o['error-callback'],20);setTimeout(o['error-callback'],40)}
 if(mode==='retry'){setTimeout(o['error-callback'],20);setTimeout(()=>o.callback('tok-'+(++n)),60)}return'w'},remove(){removed++}};'''

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
    def end_headers(self):
        self.send_header('Content-Security-Policy', CSP); super().end_headers()

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT)) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'), args=['--no-sandbox'])
        def open_app(width, key='test-site-key', script=True, captcha=True):
            page = browser.new_page(viewport={'width': width, 'height': 850})
            page.errors, page.cf = [], []
            page.on('pageerror', lambda e: page.errors.append(str(e)))
            page.on('console', lambda m: page.errors.append(m.text) if 'Content Security Policy' in m.text and 'cloudflare' in m.text else None)
            base = f'http://127.0.0.1:{server.server_port}/'
            page.route(lambda u: not u.startswith(base), lambda r: r.abort())
            page.route('**/npm/@supabase/**', lambda r: r.fulfill(content_type='text/javascript', body=SUPABASE))
            cfg = re.sub(r"turnstileSiteKey: '[^']*'", f"turnstileSiteKey: '{key}'", (ROOT / 'config.js').read_text())
            page.route('**/config.js*', lambda r: r.fulfill(content_type='text/javascript', body=cfg))
            def cf(route):
                page.cf.append(route.request.url)
                route.fulfill(content_type='text/javascript', body=TURNSTILE) if script else route.abort()
            page.route('https://challenges.cloudflare.com/**', cf)
            page.goto(base); page.evaluate('v=>{captchaOn=v}', captcha)
            expect(page.locator('#gateEmail')).to_be_visible(timeout=15000)
            page.fill('#gateEmail', 'a@b.co'); page.fill('#gatePassword', 'long-password')
            return page
        def click(page, name): page.locator('#gateAuthForm').get_by_role('button', name=name, exact=True).click()
        def calls(page): return page.evaluate('calls')
        for width in (320, 390, 1440):
            page = open_app(width); msg = page.locator('.gate-msg')
            page.evaluate('tsDelay=400'); click(page, 'יצירת חשבון')
            box = page.locator('.welcome-gate .captcha-slot > div'); expect(box).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.evaluate('''()=>{const f=document.querySelector('#gateAuthForm').getBoundingClientRect(),b=document.querySelector('.welcome-gate .captcha-slot > div').getBoundingClientRect();return b.left>=f.left&&b.right<=f.right}'''), 'widget leaves the form'
            if os.environ.get('SHOT'): page.screenshot(path=f"{os.environ['SHOT']}-{width}.png")
            expect(msg).to_contain_text('שלחנו לך מייל אישור'); expect(box).to_have_count(0)
            page.evaluate('tsDelay=30')
            # A wrong password uses its token; the retry must carry a new one.
            page.fill('#gatePassword', 'wrong-pass'); click(page, 'התחברות'); expect(msg).to_contain_text('המייל או הסיסמה שגויים')
            click(page, 'שכחתי סיסמה'); expect(page.locator('#gateCode')).to_be_visible()
            assert calls(page) == [['signup', 'tok-1'], ['signin', 'tok-2'], ['recovery', 'tok-3']], calls(page)
            page.fill('#gateCode', '123456'); page.fill('#gateNewPassword', 'new-password'); click(page, 'שמירת הסיסמה החדשה')
            expect(page.locator('.welcome-gate')).to_be_hidden(timeout=5000)
            assert calls(page)[3:] == [['otp', '123456'], ['update', 'new-password']]
            assert page.evaluate("rendered.map(o=>o.action).join()") == 'signup,signin,recovery' and page.evaluate('removed') == 3
            assert not page.errors, page.errors
            page.close()

            page = open_app(width); page.evaluate("tsMode='fail'"); click(page, 'התחברות'); msg = page.locator('.gate-msg')
            expect(msg).to_contain_text('בדיקת האבטחה לא הושלמה'); expect(msg).to_have_attribute('data-kind', 'error')
            page.evaluate("tsMode='retry'"); click(page, 'התחברות'); expect(page.locator('.welcome-gate')).to_be_hidden(timeout=5000)
            page.close()

            # Cloudflare blocked: refused while protection is on, still works while it is off.
            page = open_app(width, script=False); click(page, 'שכחתי סיסמה'); expect(page.locator('.gate-msg')).to_contain_text('בדיקת האבטחה לא הושלמה')
            page.evaluate('captchaOn=false'); click(page, 'התחברות'); expect(page.locator('.welcome-gate')).to_be_hidden(timeout=5000)
            page.close()

            page = open_app(width); page.evaluate('tsDelay=800'); click(page, 'שכחתי סיסמה'); click(page, 'שכחתי סיסמה')
            expect(page.locator('#gateCode')).to_be_visible(); assert len(calls(page)) == 1, calls(page)
            page.close()

            page = open_app(width, key='', captcha=False); click(page, 'התחברות'); expect(page.locator('.welcome-gate')).to_be_hidden(timeout=5000)
            assert page.cf == [] and calls(page) == [['signin', None]]
            page.close()
            print(f'PASS {width}px: sign-up, sign-in, reset with fresh tokens; code reset; failure, retry, blocked, double tap, no key')
        browser.close()
