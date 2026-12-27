// Fixed camera checks for the game renderer. Runs in an isolated browser
// against a local Vite server and does not add a debug route to the game.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {mkdirSync,writeFileSync}=require('node:fs');
const views=[
  ['shops',[226,3.3,136],[240,3,124]],
  ['museum',[252,5,-117],[211,8,-173]],
  ['lagoon',[89,5,156],[53,11,85]],
  ['river',[391,11,472],[389,3,503]]
];
(async()=>{
  const {createServer}=await import('vite');
  const sp=(await import('@sparticuz/chromium')).default;
  const server=await createServer({server:{host:'127.0.0.1',port:5191,strictPort:true,hmr:false}});
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    await server.listen();
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.route('**/check.html',r=>r.fulfill({contentType:'text/html',body:'<canvas></canvas>'}));
    await page.goto('http://127.0.0.1:5191/check.html');
    const frames=await page.evaluate(async views=>{
      const {Network}=await import('/src/world.ts');
      const {Simulation}=await import('/src/simulation.ts');
      const {View}=await import('/src/render.ts');
      const data=await (await fetch('/data/bsb.json')).json();
      data.terrain=await (await fetch('/data/terrain.json')).json();
      const net=new Network(data),sim=new Simulation(net);
      const canvas=document.querySelector('canvas'),view=new View(net,canvas);
      view.beginDrive();
      const sheet=document.createElement('canvas');
      sheet.width=672;sheet.height=378;
      const c=sheet.getContext('2d'),photos=[];
      for(const [i,[name,eye,target]] of views.entries()){
        sim.p=[eye[0],eye[2]];
        view.frame=i*20;
        view.draw(sim,.016);
        view.car.visible=false;
        view.camera.position.set(...eye);
        view.camera.lookAt(...target);
        view.skyDome.position.copy(view.camera.position);
        view.frame+=4;
        view.renderer.render(view.scene,view.camera);
        c.drawImage(canvas,i%2*336,Math.floor(i/2)*189,336,189);
        photos.push([name,canvas.toDataURL('image/jpeg',.92).split(',')[1]]);
      }
      return {photos,preview:sheet.toDataURL('image/jpeg',.72)};
    },views);
    assert.deepEqual(errors,[]);
    mkdirSync('screenshots',{recursive:true});
    for(const [name,data] of frames.photos){
      const jpg=Buffer.from(data,'base64');
      assert.ok(jpg.length>4500,name+' rendered a blank frame');
      writeFileSync('screenshots/'+name+'.jpg',jpg);
    }
    // Small inline review image for text-only CI clients.
    console.log('Street review '+frames.preview);
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
