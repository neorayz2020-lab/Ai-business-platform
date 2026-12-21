"""Run the real storefront UI with a local fake backend. Never sends a real order."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import os
import shutil
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
PRODUCT_ID = "19bd2fce-3034-492a-a86c-0bab383ca8e7"
BASE = "/shop/test-shop"
STUB = r"""
window.orders = [];
const product = {id:"19bd2fce-3034-492a-a86c-0bab383ca8e7",name:"טבעת בדיקה",stock:3,price:149,variants:[{name:"7",price:159}],description:"פריט בדיקה בלבד"};
const store = {id:"store",name:"חנות בדיקה",slug:location.pathname.includes("second-shop") ? "second-shop" : "test-shop",currency:"ILS",shipping_fee:30};
window.supabase = {createClient: () => ({
    from(table) {
       const query = {select:()=>query,eq:()=>query,order:()=>query,
         maybeSingle:async()=>({data:store}),then:resolve=>resolve({data:[product]})};
       return query;
    },
    rpc:async(name,args)=>{
       if(name!=="create_public_store_order") return {data:[]};
       window.orders.push(args);
       return {data:{order_number:"TEST-001",total:189,discount:0}};
    }
})};
"""

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        if urlparse(self.path).path.startswith("/shop/"):
            html = (ROOT / "storefront.html").read_text().replace("<head>", '<head><base href="/">', 1)
            body = html.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, *_args):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as p:
    Thread(target=server.serve_forever, daemon=True).start()
    host = f"http://127.0.0.1:{server.server_port}"
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or shutil.which("chromium"), args=["--no-sandbox"])
    for width, height in [(390, 844), (1440, 900)]:
        page = browser.new_page(viewport={"width":width,"height":height})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(STUB)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(host) else r.abort())
        page.goto(host + BASE)
        page.locator("#productGrid [data-add]").click()
        expect(page.locator("#checkoutMessage")).to_contain_text("בחר אפשרות")
        page.locator("#productGrid select").select_option("7")
        page.locator("#productGrid [data-add]").click()
        expect(page.locator("#cartItems")).to_contain_text("טבעת בדיקה")
        page.locator("#productGrid h3 a").click()
        expect(page.locator(".sf-detail-title")).to_contain_text("טבעת בדיקה")
        expect(page.locator("#cartItems")).to_contain_text("טבעת בדיקה")
        page.reload()
        expect(page.locator("#cartTotal")).to_contain_text("189")
        page.goto(host + "/shop/second-shop")
        expect(page.locator("#cartItems")).to_contain_text("הסל ריק")
        page.goto(host + BASE)
        expect(page.locator("#cartItems")).to_contain_text("טבעת בדיקה")
        page.locator("#customerName").fill("לקוח בדיקה")
        page.locator("#customerPhone").fill("0500000000")
        page.locator("#submitOrder").click()
        expect(page.locator("#checkoutMessage")).to_contain_text("TEST-001")
        assert page.evaluate("window.orders.map(o=>o.p_items)") == [[{"product_id":PRODUCT_ID,"quantity":1,"variant":"7"}]]
        page.reload()
        expect(page.locator("#cartItems")).to_contain_text("הסל ריק")
        assert not errors, errors
        page.close()
        print(f"PASS {width}px: variant required, cart persists across navigation, stores isolated, fake order once, cart cleared")
    browser.close()
    server.shutdown()
