const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:960,height:600},hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');
    await page.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    const tap=id=>page.locator('#'+id).tap();
    await tap('start');
    await tap('skip');
    await tap('phone');
    await page.locator('[data-accept]').first().tap();
    await tap('action');
    await page.screenshot({path:'screenshots/navigation.png'});
    await tap('assist');
    await page.waitForFunction(()=>window.bruDiagnostics.position[0]>99);
    await page.screenshot({path:'screenshots/junction.png'});
    await page.waitForFunction(()=>window.bruDiagnostics.position[1]<145);
    await tap('assist');
    await page.keyboard.press('m');
    await page.locator('#atlas').waitFor();
    assert.match(await page.locator('#trip').innerText(),/Waterfront · \d+ m/);
    await page.keyboard.press('Escape');
    await page.locator('#atlas').waitFor({state:'hidden'});
    await page.setViewportSize({width:390,height:844});
    await tap('expand');
    await page.locator('#atlas').waitFor();
    await page.screenshot({path:'screenshots/atlas.png'});
    await tap('dismiss');
    await page.locator('#atlas').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>window.bruDiagnostics.phase),'drop');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
