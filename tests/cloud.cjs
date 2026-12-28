// Test-only intercepted Auth/PostgREST protocol. Never contact a project.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const sp=(await import('@sparticuz/chromium')).default;
 const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[],calls=[];p.on('pageerror',e=>errors.push(e.message));
  const address='driver@example.invalid';
  const a={id:'01234567-0123-4567-8901-123456789abc',listed:false,revision:0,save:null};
  await p.route('https://abcdefghijklmnopqrst.supabase.co/**',async route=>{
    const req=route.request(),body=req.postDataJSON(),path=new URL(req.url()).pathname;
    let json={};calls.push(path);
    if(path.endsWith('/bru_ping')){
      assert.deepEqual(Object.keys(body),['slot_id']);
      assert.ok(Number.isInteger(body.slot_id)&&body.slot_id>=0&&body.slot_id<=65535);
      assert.equal(req.headers().authorization,undefined);
      assert.equal(req.headers().cookie,undefined);
      assert.equal(req.headers().referer,undefined);
      assert.ok(req.headers().apikey.startsWith('sb_publishable_'));
    }
    else if(path.endsWith('/otp'))assert.equal(body.email,address);
    else if(path.endsWith('/verify'))json={access_token:'test-only-session'};
    else if(path.endsWith('/bru_driver')){
      assert.equal(req.headers().authorization,'Bearer test-only-session');
      if(body.action==='read')json=a;
      if(body.action==='write'){
        if(a.revision!==body.payload.revision)json={conflict:true};
        else{
          assert.ok(!JSON.stringify(body).includes(address));
          a.save=body.payload.save;
          a.updated=new Date().toISOString();
          json={revision:++a.revision,updated:a.updated};
        }
      }
      if(body.action==='global')json=[];
      if(body.action==='visibility')a.listed=body.payload.listed;
    }
    await route.fulfill({json,headers:{'access-control-allow-origin':'*'}});
  });
  await p.goto('http://127.0.0.1:4174/');await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
  await p.tap('#accountLink');
  assert.deepEqual(calls,[]);
  await p.fill('#cloud input',address);await p.tap('#connect');
  await p.getByPlaceholder('Email code').fill('123456');await p.tap('#connect');
  await p.waitForSelector('#download');assert.equal(a.revision,1);
  assert.ok(!JSON.stringify(await p.context().storageState({indexedDB:true})).includes(address));
  await p.tap('#global');await p.getByText('No ranked deliveries yet.').waitFor();
  a.revision++;a.save.cash=246;
  await p.tap('#upload');await p.getByText(/Another device saved/).waitFor();
  assert.equal(a.save.cash,246);
  p.once('dialog',d=>d.accept());await p.tap('#download');
  await p.waitForFunction(()=>window.bruDiagnostics.cash===246);
  await p.reload();await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
  assert.equal(await p.evaluate(()=>window.bruDiagnostics.cash),246);
  assert.ok(!JSON.stringify(await p.context().storageState({indexedDB:true})).includes('test-only-session'));
  await p.tap('#accountLink');
  await p.fill('#cloud input',address);await p.tap('#connect');
  await p.getByPlaceholder('Email code').fill('123456');await p.tap('#connect');
  await p.waitForSelector('#download');assert.equal(a.revision,2);
  await p.tap('#visibility');await p.waitForSelector('#ranked');
  await p.tap('#logout');await p.waitForSelector('#connect');
  const endpoint='/rest/v1/rpc/bru_ping';
  assert.ok(!calls.includes(endpoint));
  await p.reload();await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
  assert.equal(await p.isChecked('#countSession'),false);
  await p.check('#countSession');
  assert.ok(!calls.includes(endpoint));
  const sent=p.waitForResponse(r=>r.url().endsWith(endpoint));
  await p.tap('#start');await sent;
  await p.tap('#phone');await p.tap('[data-tab=settings]');
  await p.uncheck('#countSession');
  assert.equal(calls.filter(c=>c===endpoint).length,1);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
