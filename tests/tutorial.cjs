const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:720,height:480}});
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');
    await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await p.locator('#start').click();
    const step=n=>p.waitForFunction(n=>document.querySelector('#label').textContent.endsWith(n+'/5'),n);
    await step(1);
    for(const [i,key] of ['w','a','s','Space'].entries()){
      await p.keyboard.down(key);
      await step(i+2);
      await p.keyboard.up(key);
    }
    await p.keyboard.press('p');
    await p.locator('[data-accept]').first().click();
    await p.waitForFunction(()=>window.bruDiagnostics.active==='Ride');
    await p.locator('#skip').click();
    assert.ok(await p.locator('#skip').isHidden());
    await p.reload();
    await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await p.locator('#start').click();
    assert.ok(await p.locator('#skip').isHidden());
    console.log('Tutorial inputs, phone, acceptance and persisted Skip passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
