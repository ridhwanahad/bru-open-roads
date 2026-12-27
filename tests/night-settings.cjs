const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');
    const ready=()=>p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await ready();
    await p.tap('#freeDrive');await p.tap('#phone');await p.tap('[data-tab=settings]');await p.tap('#night');
    assert.equal(await p.innerText('#night'),'Malam');
    await p.tap('#close');await p.waitForFunction(()=>document.querySelector('#time').textContent.startsWith('20'));
    await p.screenshot({path:'screenshots/mobile-night.png'});
    await p.reload();await ready();
    await p.tap('#start');await p.tap('#phone');await p.tap('[data-tab=settings]');
    assert.equal(await p.innerText('#night'),'Malam');await p.tap('#night');
    assert.equal(await p.innerText('#night'),'Siang');
    await p.tap('#close');assert.deepEqual(errors,[]);console.log('PASS night switch, reload and daylight');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
