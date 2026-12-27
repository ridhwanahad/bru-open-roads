const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');
    await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    assert.ok(await p.isVisible('#welcome'));
    await p.screenshot({path:'screenshots/welcome.png'});
    await p.tap('#start');
    await p.tap('#phone');
    const voices=await p.locator('.voice').allTextContents();
    assert.equal(new Set(voices).size,4);
    assert.match(voices[1],/Fussy/);
    await p.screenshot({path:'screenshots/customers.png'});
    await p.locator('[data-accept]').nth(1).tap();
    await p.waitForFunction(()=>window.bruDiagnostics.active==='Food');
    await p.tap('#skip');
    await p.reload();
    await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await p.tap('#aboutGuide');
    await p.tap('#freeDrive');
    assert.ok(await p.isHidden('#skip'));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
