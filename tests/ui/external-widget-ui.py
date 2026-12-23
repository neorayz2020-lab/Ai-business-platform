"""Actual widget and Worker in Chromium. DB RPC backed by disposable Postgres in CI."""
import json, os, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[2]
server=subprocess.Popen(["node","tests/fixtures/external-widget-server.mjs"],cwd=repo)
def results():
    return json.loads(urllib.request.urlopen("http://127.0.0.1:8792/fixture-results",timeout=4).read())
try:
    for _ in range(40):
        try:
            results();break
        except Exception:time.sleep(.2)
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page(viewport={"width":390,"height":844})
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        # Keep production closed Shadow DOM unchanged. Capture test reference only in this disposable page.
        page.add_init_script("""const orig=Element.prototype.attachShadow; Element.prototype.attachShadow=function(opts){const root=orig.call(this,opts);if(this.hasAttribute('data-nova-widget'))window.qaShadow=root;return root;};""")
        page.goto("http://127.0.0.1:8791/")
        page.wait_for_function("""window.qaShadow && qaShadow.host.isConnected && qaShadow.querySelector('form') && qaShadow.querySelector('[data-nova-action="analytics-accept"]')""")
        assert page.evaluate("""qaShadow.querySelector('[data-nova-action="analytics-accept"]').textContent==='אפשר'""")
        page.click("#add")
        page.evaluate("""()=>{const form=qaShadow.querySelector('form');form.querySelectorAll('input')[0].value='Widget QA';form.querySelectorAll('input')[1].value='qa-widget@example.test';form.dispatchEvent(new Event('submit',{cancelable:true}));}""")
        page.wait_for_timeout(300)
        assert not results()["events"],"pre-consent lead/cart leaked"
        page.evaluate("""()=>qaShadow.querySelector('[data-nova-action="analytics-accept"]').click()""")
        page.wait_for_function("""qaShadow.querySelector('[data-nova-action="analytics-revoke"]')""")
        page.click("#add")
        page.evaluate("""()=>{const f=qaShadow.querySelector('form');f.querySelector('input[type=checkbox]').checked=true;f.dispatchEvent(new Event('submit',{cancelable:true}));}""")
        page.wait_for_function("""qaShadow.querySelector('[role=status]').textContent==='הפנייה נשלחה'""")
        # Don't actually navigate to WhatsApp. The widget click listener is exercised with navigation prevented.
        page.evaluate("""()=>{const a=qaShadow.querySelector('[data-nova-action="whatsapp"]');a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click();}""")
        for _ in range(20):
            events=results()["events"]
            if any(x.get("p_kind")=="whatsapp_click" for x in events):break
            time.sleep(.1)
        assert sum(x.get("p_kind")=="entry" for x in events)==1
        assert sum(x.get("p_kind")=="add" for x in events)==1
        assert sum(x.get("p_kind")=="lead" for x in events)==1
        assert sum(x.get("p_kind")=="whatsapp_click" for x in events)==1
        assert not any(x.get("p_kind") in ("order","purchase") for x in events)
        page.evaluate("""()=>qaShadow.querySelector('[data-nova-action="analytics-revoke"]').click()""")
        page.click("#add")
        page.wait_for_timeout(350)
        r=results();assert sum(x.get("p_kind")=="add" for x in r["events"])==1,"cart transmitted after withdrawal"
        assert not errors,errors
        if r["db"] is not None:
            assert r["db"]["leads"]==1
            assert r["db"]["funnel"]["cart_sessions"]==1
            assert r["db"]["funnel"]["whatsapp_click_sessions"]==1
            assert r["db"]["funnel"]["confirmed_orders"] is None
            assert r["db"]["funnel"]["inactive_cart_no_handoff"]==0
        # A connected Shopify, WooCommerce or own-code shop: the cart is read by itself, once per visit, across pages.
        for shop,name,total in (("shopify","Gold ring",24000),("woo","Blue & white shirt",8990),("avera","Couronne",29900)):
            urllib.request.urlopen("http://127.0.0.1:8791/reset",timeout=4).read()
            shopper=browser.new_context(viewport={"width":390,"height":844}).new_page()
            shopper.on("pageerror",lambda e:errors.append(str(e)))
            shopper.add_init_script("""const orig=Element.prototype.attachShadow; Element.prototype.attachShadow=function(opts){const root=orig.call(this,opts);if(this.hasAttribute('data-nova-widget'))window.qaShadow=root;return root;};""")
            before=len(results()["events"])
            fresh=lambda:results()["events"][before:]
            shopper.goto("http://127.0.0.1:8791/"+shop+"/page")
            shopper.wait_for_function("""window.qaShadow && qaShadow.querySelector('[data-nova-action="analytics-accept"]')""")
            shopper.click("#add");shopper.wait_for_timeout(1900)
            assert not fresh(),shop+": sent before consent"
            shopper.evaluate("""()=>qaShadow.querySelector('[data-nova-action="analytics-accept"]').click()""")
            shopper.wait_for_timeout(900)
            carts=[x for x in fresh() if x["p_kind"]=="cart"]
            assert len(carts)==1 and carts[0]["p_total"]==total and carts[0]["p_items"][0]["name"]==name,(shop,carts)
            assert "must not leave" not in json.dumps(fresh()),shop+": extra data left the shop"
            shopper.goto("http://127.0.0.1:8791/"+shop+"/second")
            shopper.wait_for_function("""window.qaShadow && qaShadow.querySelector('[data-nova-action="analytics-revoke"]')""")
            shopper.click("#add");shopper.wait_for_timeout(2300);shopper.click("#pay");shopper.wait_for_timeout(500)
            seen=fresh();carts=[x for x in seen if x["p_kind"]=="cart"]
            assert carts[-1]["p_total"]==total*2,(shop,carts)
            assert len({x["p_session"] for x in seen if x.get("p_session")})==1,shop+": pages counted as separate visits"
            assert sum(x["p_kind"]=="checkout" for x in seen)==1,(shop,seen)
            shopper.evaluate("""()=>qaShadow.querySelector('[data-nova-action="analytics-revoke"]').click()""")
            shopper.wait_for_timeout(300);count=len(fresh())
            shopper.click("#add");shopper.reload();shopper.wait_for_timeout(1900)
            assert len(fresh())==count,shop+": sent after withdrawal"
            shopper.context.close()
        assert not errors,errors
        out=repo/"qa-external"
        out.mkdir(exist_ok=True)
        (out/"widget-result.json").write_text(json.dumps(r,indent=2))
        page.screenshot(path=str(out/"widget-fixture.png"),full_page=True)
        print("PASS",r["mode"])
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
