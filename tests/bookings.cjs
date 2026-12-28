const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {mkdirSync}=require('node:fs');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    mkdirSync('screenshots',{recursive:true});
    const landscape=process.env.BOOKING_LANDSCAPE==='1';
    const viewport=landscape?{width:568,height:320}:{width:390,height:844};
    const p=await browser.newPage({viewport,isMobile:true,hasTouch:true});
    p.setDefaultTimeout(60000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const ready=()=>p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    const tap=id=>p.tap('#'+id);
    const state=()=>p.evaluate(()=>window.bruDiagnostics);
    const snap=name=>p.screenshot({path:'screenshots/'+name+'.png'});
    const visible=()=>p.locator('#booking').waitFor();
    const clear=async()=>{
      const overlap=await p.evaluate(()=>{
        const box=id=>document.querySelector('#'+id).getBoundingClientRect();
        const a=box('booking');
        return ['phone','mapbox','actionbar','cluster','steer-stick','drive-stick','mobile-brake'].filter(id=>{
          const b=box(id);
          return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
        });
      });
      assert.deepEqual(overlap,[]);
    };
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');await ready();
    await tap('freeDrive');await visible();
    if(landscape){
      await snap('booking-small');await clear();
      await p.locator('#booking').waitFor({state:'hidden'});
      assert.equal((await state()).cash,100);
      await p.setViewportSize({width:844,height:390});
      await tap('phone');await p.tap('[data-tab=settings]');await tap('rain');await tap('close');
      await visible();await clear();await snap('booking-food');
      assert.match(await p.innerText('#bookingType'),/Makanan/i);
      assert.match(await p.innerText('#bookingBonus'),/15/);
      await p.keyboard.press('y');
      assert.equal((await state()).active,'Food');
      assert.deepEqual(errors,[]);
      console.log('PASS landscape, timeout, food, rain fare and keyboard');
      return;
    }
    assert.match(await p.innerText('#bookingType'),/penumpang/i);
    await clear();await snap('booking-ride');
    await tap('passBooking');
    assert.equal((await state()).cash,100);
    assert.equal((await state()).active,undefined);
    await tap('phone');
    await tap('availability');
    assert.equal(await p.getAttribute('#availability','aria-checked'),'false');
    await snap('booking-offline');
    await p.reload();await ready();await tap('start');await tap('phone');
    assert.equal(await p.getAttribute('#availability','aria-checked'),'false');
    assert.equal(await p.locator('[data-accept]').count(),4);
    await tap('availability');await tap('close');
    await visible();await tap('takeBooking');
    const drive=await state();
    assert.equal(drive.active,'Ride');assert.ok(drive.target);
    assert.ok(!drive.assisted&&await p.isHidden('#booking'));
    await tap('action');assert.equal((await state()).phase,'drop');
    assert.deepEqual(errors,[]);
    console.log('PASS incoming ride, decline, offline preference, manual offers, accept, GPS and pickup');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
