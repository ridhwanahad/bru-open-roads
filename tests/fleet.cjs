const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const sp=(await import('@sparticuz/chromium')).default;
 const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
 try {
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   const tap=s=>page.locator(s).first().tap();
   const diag=()=>page.evaluate(()=>window.bruDiagnostics);
   const snap=name=>page.screenshot({path:'screenshots/'+name+'.png',timeout:90000});
   const ready=()=>page.waitForFunction(()=>window.bruDiagnostics?.worldReady,null,{timeout:90000});
   await page.goto(process.env.TEST_URL||'http://127.0.0.1:3000/');
   await ready();
   await tap('#freeDrive');
   await tap('#phone');
   await snap('friends');
   await tap('[data-accept]');
   await tap('#horn');
   await page.waitForFunction(()=>window.bruDiagnostics.beeps===1);
   await page.waitForTimeout(700);
   await tap('#horn');
   await page.waitForFunction(()=>window.bruDiagnostics.beeps===2);
   await snap('hon');
   await tap('#action');
   assert.equal((await diag()).phase,'drop');
   // Fixture with funds for all models and the original save schema.
   await page.addInitScript(()=>{
     if(sessionStorage.seeded)return;
     sessionStorage.seeded='yes';
     localStorage.setItem('bru-open-roads-v1',JSON.stringify({
       car:0,cash:1000,time:1000,condition:100,fuel:100,rating:5,completed:5,history:[],company:'BRU'
     }));
   });
   await page.reload();await ready();await tap('#start');await tap('#phone');await tap('[data-tab=garage]');
   await tap('#duck');
   await snap('garage');
   for(const i of [1,2,3,0,3]){
     await tap('[data-car="'+i+'"]');
     await page.waitForFunction(i=>window.bruDiagnostics.car===i,i);
     if(i===2)await snap('pickup');
   }
   await tap('[data-paint="3"]');
   await tap('#close');
   assert.equal((await diag()).cash,230);
   await page.reload();await ready();
   assert.equal((await diag()).car,3);
   assert.equal((await diag()).paint,3);
   assert.equal((await diag()).duck,true);
   await page.setViewportSize({width:960,height:600});
   await tap('#start');await tap('#phone');await tap('[data-tab=garage]');
   await snap('sport');await tap('#close');
   await snap('drive-gt');
   assert.deepEqual(errors,[]);
   console.log('Customer, horn, garage, selection, paint and migration passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
