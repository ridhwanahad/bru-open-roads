const assert=require('assert/strict');
const {chromium}=require('playwright');
(async()=>{const sp=(await import('@sparticuz/chromium')).default,b=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader'],headless:true});let p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(process.env.TEST_URL||'http://127.0.0.1:4183/',{waitUntil:'networkidle'});await p.waitForFunction(()=>window.bruDiagnostics?.worldReady,null,{timeout:90000});await p.locator('#start').tap();const c=await p.context().newCDPSession(p);const l=await p.locator('#steer-stick').boundingBox(),r=await p.locator('#drive-stick').boundingBox();const a={x:l.x+l.width/2,y:l.y+l.height/2,id:1},d={x:r.x+r.width/2,y:r.y+r.height/2,id:2};const touch=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints});
// Wait for motion independently of steering sign. Software WebGL can
// render less than one frame during a fixed timeout under CI load.
const moving=()=>p.waitForFunction(()=>window.bruDiagnostics.speed>2.5,null,{timeout:30000});
const pad=await p.locator('#mobile-brake').boundingBox();
const brake={x:pad.x+pad.width/2,y:pad.y+pad.height/2,id:3};
const initial=await p.evaluate(()=>window.bruDiagnostics);
await touch('touchStart',[a,d]);await touch('touchMove',[{...a,x:a.x+27},{...d,y:d.y-35}]);await moving();const state=await p.evaluate(()=>window.bruDiagnostics);assert.ok(state.steering>.3&&state.throttle>.6,'two independent axes');assert.ok(Math.atan2(Math.sin(state.heading-initial.heading),Math.cos(state.heading-initial.heading))<-.02&&state.speed>0,'right joystick turns right while advancing');
// Release both sticks and brake immediately. Taking a screenshot while
// accelerating can strand the car off road before the reverse test starts.
await touch('touchEnd',[]);
await touch('touchStart',[brake]);
await p.waitForFunction(()=>window.bruDiagnostics.speed===0,null,{timeout:30000});
await touch('touchEnd',[]);
const centered=await p.evaluate(()=>window.bruDiagnostics);
assert.equal(centered.steering,0);assert.equal(centered.throttle,0);
assert.equal(centered.speed,0);
await p.screenshot({path:'screenshots-v02/mobile-dual-stick.png',timeout:90000});
await touch('touchStart',[d]);await touch('touchMove',[{...d,y:d.y+35}]);
await p.waitForFunction(()=>Math.abs(window.bruDiagnostics.speed)>1);
const reverse=await p.evaluate(()=>window.bruDiagnostics);assert.ok(reverse.throttle<-.6,'reverse input');assert.ok(reverse.speed<0,'vehicle actually reversed');await touch('touchEnd',[]);await p.waitForTimeout(500);await p.screenshot({path:'screenshots-v02/mobile-stick-layout.png',timeout:90000});
await p.reload({waitUntil:'networkidle'});await p.waitForFunction(()=>window.bruDiagnostics?.worldReady,null,{timeout:90000});await p.locator('#start').tap();const leftInitial=await p.evaluate(()=>window.bruDiagnostics);
await touch('touchStart',[a,d]);await touch('touchMove',[{...a,x:a.x-25},{...d,y:d.y-28}]);await moving();const left=await p.evaluate(()=>window.bruDiagnostics);await touch('touchEnd',[]);
assert.ok(left.steering<-.3&&left.throttle>.4,'left + forward analog input');assert.ok(Math.atan2(Math.sin(left.heading-leftInitial.heading),Math.cos(left.heading-leftInitial.heading))>.02,'left joystick turns left');
console.log(JSON.stringify({initial,right:state,centered,reverse,leftInitial,left,errors},null,2));await b.close();assert.equal(errors.length,0)})().catch(e=>{console.error(e);process.exit(1)})
