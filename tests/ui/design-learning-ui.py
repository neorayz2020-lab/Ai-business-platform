import asyncio, json, sys
from playwright.async_api import async_playwright
# Fake signed-in session + fake Supabase client so the UI can be exercised without network.
STUB = r"""
window.__saved = []; window.__feedback = []; window.__invokes = [];
const fakeQuery = (table) => {
  const q = { _t: table, _op: 'select', _rows: null,
    select(){ return q; }, order(){ return q; }, limit(){ return q; }, eq(){ return q; },
    insert(rows){ q._op='insert'; q._rows=rows; return q; }, update(p){ q._op='update'; q._rows=p; return q; }, delete(){ q._op='delete'; return q; },
    upsert(r){ q._op='upsert'; q._rows=r; return q; },
    maybeSingle(){ return Promise.resolve({ data: null, error: null }); },
    single(){ return q.then(r => ({ data: (r.data||[])[0] || {id:'f1'}, error: null })); },
    then(res, rej){ let data = [];
      if (q._t==='design_preferences' && q._op==='insert'){ window.__saved.push(...q._rows); data = q._rows.map((r,i)=>({id:'p'+i})); }
      if (q._t==='design_preferences' && q._op==='select'){ data = window.__saved.map((r,i)=>({id:'p'+i, is_active:true, updated_at:'x', source:'manual', project_kind:null, project_id:null, ...r})); }
      if (q._t==='design_feedback' && q._op==='insert'){ window.__feedback.push(q._rows); data=[{id:'f1'}]; }
      if (q._t==='design_feedback' && q._op==='update'){ window.__feedback.push({update:q._rows}); }
      return Promise.resolve({ data, error: null }).then(res, rej); } };
  return q; };
const fakeClient = { from: fakeQuery, rpc: async () => ({ data: false }),
  functions: { invoke: async (name, { body }) => { window.__invokes.push(body);
    if (body.action === 'analyze') return { data: { summary: 'אוהב כהה ויוקרתי', suggestions: [{category:'colors',sentiment:'like',statement:'רקע כהה עם זהב עדין',tokens:{theme:'noir'}},{category:'spacing',sentiment:'like',statement:'הרבה אוויר בין אזורים',tokens:{density:'airy'}}], saved:false }, error: null };
    if (body.action === 'plan_change') return { data: { intent:'עמוד בית יוקרתי יותר', steps:['כותרת חדשה','צבעים כהים','יותר אוויר'], patch:{headline:'יוקרה שקטה, בכל פרט'}, tokens:{theme:'noir',density:'airy'}, remember:{category:'colors',sentiment:'like',statement:'מעדיף עיצוב כהה ויוקרתי',tokens:{theme:'noir'}}, limitations:'' }, error: null };
    return { data: null, error: { message: 'x' } }; } },
  auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } };
Object.defineProperty(window, 'NovaBuildAuth', { configurable: true, get(){ return window.__nbAuth; }, set(v){ window.__nbAuth = Object.assign(v || {}, { getClient: () => fakeClient, getCurrentUser: () => ({ id: 'u1' }), listWebsiteProjects: async () => [], getOrCreateEcommerceStore: async () => ({ id: 's1' }) }); } });
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.add_init_script(STUB)
        await pg.route('**/*', lambda route: route.abort() if not route.request.url.startswith('http://127.0.0.1') else route.continue_())
        await pg.goto('http://127.0.0.1:8765/index.html', wait_until='load')
        await pg.wait_for_timeout(800)
        res = {}
        await pg.evaluate("showView('builder')")
        await pg.wait_for_timeout(300)
        # close any welcome/onboarding overlay the app shows to new visitors
        await pg.evaluate("document.querySelectorAll('.welcome-gate,[id*=welcome],[class*=splash]').forEach(e=>{ if(getComputedStyle(e).position==='fixed') e.remove(); })")
        res['panel'] = await pg.locator('#dlPanel').count()
        res['settings_entry'] = await pg.locator('#dlSettingsEntry').count()
        # Open panel, analyse text, save
        await pg.evaluate("document.getElementById('dlPanel').open = true")
        await pg.fill('#dlPanel textarea', 'אני אוהב אתרים כהים ויוקרתיים עם הרבה אוויר')
        await pg.click('#dlPanel .dl-tab-body button.primary')
        await pg.wait_for_selector('.dl-suggestion')
        res['suggestions'] = await pg.locator('.dl-suggestion').count()
        res['saved_before_click'] = await pg.evaluate('window.__saved.length')
        await pg.locator('.dl-suggestion input[type=checkbox]').nth(1).uncheck()
        await pg.wait_for_timeout(200)
        await pg.click('.dl-review button.primary')
        await pg.wait_for_timeout(400)
        res['saved_after_click'] = await pg.evaluate('JSON.stringify(window.__saved)')
        await pg.screenshot(path='/home/claude/tests/ui_teach.png', full_page=False, clip=None)
        # Generate a fake AI site through the real builder code, then use feedback + change plan
        await pg.evaluate("""(() => { document.getElementById('siteName').value='AVERA'; document.getElementById('siteBrief').value='חנות תכשיטים יוקרתית';
          document.getElementById('makeBrief').click(); })()""")
        await pg.wait_for_timeout(500)
        has_html = await pg.evaluate("!!window.NovaBuildSite.getHtml()")
        # Simulate an AI design (as generate-website returns) then announce generation
        await pg.evaluate("""(() => { window.NovaBuildSite.applyDesign({ designStyle:'luxury', headline:'כותרת מקורית', sections:[{title:'א',text:'ב'},{title:'ג',text:'ד'},{title:'ה',text:'ו'}] }, {});
          window.dispatchEvent(new CustomEvent('novabuild:site-generated', { detail: { designProfile: { applied: 2 } } })); })()""")
        await pg.wait_for_selector('#dlFeedback')
        res['feedback_bar'] = True
        html_before = await pg.evaluate("window.NovaBuildSite.getHtml()")
        await pg.click('#dlFeedback button.primary')
        await pg.fill('#dlFeedback textarea', 'תהפוך את עמוד הבית ליוקרתי יותר')
        await pg.click('#dlFeedback .dl-feedback-area button.primary')
        await pg.wait_for_selector('.dl-plan iframe')
        await pg.wait_for_timeout(500)
        preview = await pg.evaluate("document.querySelector('.dl-plan iframe').srcdoc")
        res['preview_has_new_headline'] = 'יוקרה שקטה, בכל פרט' in preview
        res['preview_has_tokens'] = 'nb-design-tokens' in preview
        res['site_unchanged_during_preview'] = (await pg.evaluate("window.NovaBuildSite.getHtml()")) == html_before
        await pg.screenshot(path='/home/claude/tests/ui_plan.png')
        await pg.click('.dl-plan button.primary')
        await pg.wait_for_timeout(600)
        after = await pg.evaluate("window.NovaBuildSite.getHtml()")
        res['applied_after_approve'] = 'יוקרה שקטה, בכל פרט' in after and 'nb-design-tokens' in after
        res['remember_offered'] = await pg.locator('.dl-remember').count()
        res['saved_count_before_remember'] = await pg.evaluate('window.__saved.length')
        await pg.locator('.dl-remember button.primary').click()
        await pg.wait_for_timeout(400)
        res['remember_saved_user_scope'] = await pg.evaluate("JSON.stringify(window.__saved[window.__saved.length-1])")
        res['feedback_records'] = await pg.evaluate("JSON.stringify(window.__feedback)")
        # Manager
        await pg.evaluate("window.NovaBuildDesignLearning.openManager()")
        await pg.wait_for_selector('.dl-item')
        res['manager_items'] = await pg.locator('.dl-item').count()
        await pg.screenshot(path='/home/claude/tests/ui_manager.png')
        res['page_errors'] = errors
        print(json.dumps(res, ensure_ascii=False, indent=1))
        await b.close()
asyncio.run(main())
