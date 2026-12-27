const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const b=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const state=()=>p.evaluate(()=>window.bruDiagnostics);
    const ready=()=>p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await p.goto('http://127.0.0.1:4174/');await ready();
    await p.tap('#freeDrive');await p.tap('#phone');await p.locator('[data-accept]').first().tap();
    await p.reload();await ready();
    assert.equal((await state()).active,'Ride');assert.equal((await state()).phase,'pickup');
    await p.tap('#start');await p.tap('#action');await p.tap('#assist');
    await p.waitForFunction(()=>window.bruDiagnostics.position[0]>99);
    await p.tap('#phone');
    const before=await state();
    await p.reload();await ready();
    const after=await state();
    assert.deepEqual(after.position,before.position);
    assert.equal(after.heading,before.heading);assert.equal(after.speed,0);
    assert.deepEqual(after.target,before.target);assert.equal(after.phase,'drop');
    assert.equal(after.cash,before.cash);
    assert.match(await p.innerText('#start'),/Continue Driving/);
    await p.screenshot({path:'screenshots/continue.png'});
    if(process.env.REVIEW_CONTINUE){
      const capture=await p.screenshot({type:'jpeg',quality:64});
      console.log('Resume review '+capture.toString('base64'));
    }
    // Remove only the primary record on the idle title screen. No pagehide
    // rewrite is allowed to conceal a broken IndexedDB fallback.
    await p.evaluate(()=>localStorage.setItem('bru-open-roads-v1','broken'));
    await p.reload();await ready();
    assert.deepEqual((await state()).position,before.position);
    await p.tap('#start');await p.tap('#expand');
    assert.match(await p.innerText('#trip'),/Waterfront/);
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
