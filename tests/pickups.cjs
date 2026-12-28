const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {mkdirSync}=require('node:fs');
const data=require('../public/data/bsb.json');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    mkdirSync('screenshots',{recursive:true});
    const p=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(90000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const ready=()=>p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    const tap=id=>p.tap('#'+id);
    const state=()=>p.evaluate(()=>window.bruDiagnostics);
    const snap=name=>p.screenshot({path:'screenshots/'+name+'.png'});
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');await ready();
    await tap('freeDrive');
    for(const [idx,name,yaw] of [[5,'airport',-2.12],[6,'pasar',-.14]]){
      await tap('phone');
      await p.locator('.pickup-links button').nth(idx-5).tap();
      await p.tap('[data-pickup="'+idx+'"] [data-accept]');
      const target=data.nodes[data.stops[idx].node];
      assert.deepEqual((await state()).target,target);
      if(idx===5){
        await p.setViewportSize({width:390,height:844});await tap('expand');
        await snap('regional-map');await tap('dismiss');
        await p.setViewportSize({width:844,height:390});
      }
      // Full drives are covered in pickups.test.ts. Seed only the parked
      // location of this guest to check each rendered pickup and its controls.
      await p.reload();await ready();
      await p.evaluate(({target,yaw})=>{
        const key='bru-open-roads-v1',s=JSON.parse(localStorage.getItem(key));
        Object.assign(s.drive,{p:target,heading:yaw});
        s.savedAt=Date.now();localStorage.setItem(key,JSON.stringify(s));
      },{target,yaw});
      await p.reload();await ready();await tap('start');
      await p.locator('#action').waitFor();
      await p.waitForFunction(()=>!document.querySelector('#dialog').classList.contains('visible'));
      assert.equal(await p.innerText('#road'),data.stops[idx].name);
      await snap(name);await tap('action');
      assert.equal((await state()).phase,'drop');
      assert.ok((await state()).target);
      if(idx===5){
        await p.reload();await ready();
        p.on('dialog',d=>d.accept());await tap('roam');
      }
    }
    assert.deepEqual(errors,[]);console.log('PASS both passenger jobs, route map, parked reload and pickup');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
