const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {mkdirSync}=require('node:fs');
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    mkdirSync('screenshots',{recursive:true});
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text())});
    const ready=()=>p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    const tap=id=>p.tap('#'+id);
    const state=()=>p.evaluate(()=>window.bruDiagnostics);
    const snap=name=>p.screenshot({path:'screenshots/'+name+'.png'});
    await p.goto(process.env.TEST_URL||'http://127.0.0.1:4174/');await ready();
    await tap('freeDrive');await tap('expand');
    await p.selectOption('#waypoint','1');await p.locator('#turnCue').waitFor();
    await snap('navigation-turn');await tap('expand');await p.selectOption('#waypoint','');
    await p.reload();await ready();
    // Set only the starting point and condition in this disposable guest profile.
    // The real controls and physics must cause both incidents.
    async function driveFrom(point,heading,condition){
      await p.evaluate(({point,heading,condition})=>{
        const key='bru-open-roads-v1',s=JSON.parse(localStorage.getItem(key));
        Object.assign(s.drive,{p:point,heading,incident:null,offRoadTime:0});
        s.condition=condition;s.savedAt=Date.now();
        localStorage.setItem(key,JSON.stringify(s));
      },{point,heading,condition});
      await p.reload();await ready();await tap('start');
      await p.keyboard.down('w');
      await p.locator('#roadside[open]').waitFor({timeout:60000});
      await p.keyboard.up('w');
    }
    await driveFrom([177.905,109.32],1.58619,100);
    assert.equal((await state()).incident,'grass');
    await snap('grass');await tap('rescueAction');
    await p.waitForFunction(()=>!window.bruDiagnostics.incident);
    assert.equal((await state()).cash,95);
    await p.reload();await ready();
    await driveFrom([92.67,178.34],-2.41744,50);
    assert.equal((await state()).incident,'water');
    await p.locator('#rescueAction:enabled').waitFor();await snap('sunk');
    await p.reload();await ready();await tap('start');
    assert.equal((await state()).incident,'water');
    await tap('rescueAction');await p.waitForFunction(()=>!window.bruDiagnostics.incident);
    assert.equal((await state()).cash,80);assert.equal((await state()).condition,15);
    await snap('breakdown');await tap('rescueAction');
    await p.waitForFunction(()=>window.bruDiagnostics.condition===100);
    assert.equal((await state()).cash,46);
    assert.ok(await p.isHidden('#roadside'));assert.deepEqual(errors,[]);
    console.log('PASS free-roam guidance, grass, water, reload, tow, breakdown and repair');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
