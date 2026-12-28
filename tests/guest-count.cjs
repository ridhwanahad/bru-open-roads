// Pages build. Intercept ALL external traffic in CI. A manual hosted smoke
// test can send only the anonymous ping to the dedicated BRU project.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const endpoint='https://wuvajrwcdfcwrbjtjbwv.supabase.co/rest/v1/rpc/bru_ping';
const live=!process.env.CI&&process.env.BRU_LIVE_SMOKE==='1';
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const local='http://127.0.0.1:4174', calls=[], errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>console.log(r.url(),r.failure()?.errorText));
    await page.route('**/*',async route=>{
      const req=route.request();
      if(new URL(req.url()).origin===local)return route.continue();
      calls.push(req.url());
      try {
        assert.equal(req.url(),endpoint);
        assert.equal(req.method(),'POST');
        const body=req.postDataJSON();
        assert.deepEqual(Object.keys(body),['slot_id']);
        assert.ok(Number.isInteger(body.slot_id)&&body.slot_id>=0&&body.slot_id<=65535);
        const h=await req.allHeaders();
        assert.ok(h.apikey.startsWith('sb_publishable_'));
        assert.ok(!h.authorization&&!h.cookie&&!h.referer);
      }catch(e){errors.push(e.message);return route.abort()}
      if(live)return route.continue();
      return route.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
    });
    const ready=()=>page.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await page.goto(local);await ready();
    assert.ok(await page.isVisible('#accountLink'));
    assert.ok(await page.isVisible('#countSession'));
    assert.equal(await page.isChecked('#countSession'),false);
    await page.tap('#freeDrive');
    await page.tap('#phone');
    await page.reload();await ready();
    await page.check('#countSession');
    assert.deepEqual(calls,[]);
    const response=page.waitForResponse(r=>r.url()===endpoint,{timeout:15000});
    await page.tap('#start');
    const result=await response;
    assert.equal(result.status(),204);
    await page.tap('#phone');await page.tap('[data-tab=settings]');
    await page.uncheck('#countSession');
    await page.reload();await ready();
    assert.equal(await page.isChecked('#countSession'),false);
    assert.deepEqual(calls,[endpoint]);
    assert.deepEqual(errors,[]);
    console.log('Guest count passed',live?'hosted':'intercepted',result.status());
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
