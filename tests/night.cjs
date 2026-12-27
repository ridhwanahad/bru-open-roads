// Use the real renderer, map, car models and settings without a debug route.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {mkdirSync,writeFileSync}=require('node:fs');
(async()=>{
  const {createServer}=await import('vite');
  const sp=(await import('@sparticuz/chromium')).default;
  const server=await createServer({server:{host:'127.0.0.1',port:5193,strictPort:true,hmr:false}});
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:[...sp.args,'--enable-unsafe-swiftshader']});
  try{
    await server.listen();
    const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.route('**/check.html',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><canvas></canvas>'}));
    await page.goto('http://127.0.0.1:5193/check.html');
    const frames=await page.evaluate(async()=>{
      const {Network}=await import('/src/world.ts');
      const {Simulation}=await import('/src/simulation.ts');
      const {View}=await import('/src/render.ts');
      const data=await (await fetch('/data/bsb.json')).json();
      data.terrain=await (await fetch('/data/terrain.json')).json();
      const net=new Network(data),sim=new Simulation(net);
      const canvas=document.querySelector('canvas'),view=new View(net,canvas);
      view.beginDrive();
      const images={},metrics={};
      // Compare the exact same camera with only the relevant light source
      // disabled. Sampling the frame catches invisible beams in cockpit mode.
      const sample=document.createElement('canvas');
      sample.width=canvas.width;sample.height=canvas.height;
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      function pixels(){
        ctx.drawImage(canvas,0,0);
        return ctx.getImageData(0,0,sample.width,sample.height).data;
      }
      function lightContribution(materials,key){
        const before=pixels(),levels=materials.map(m=>m[key]);
        materials.forEach(m=>m[key]=0);
        view.renderer.render(view.scene,view.camera);
        const after=pixels();
        materials.forEach((m,i)=>m[key]=levels[i]);
        view.renderer.render(view.scene,view.camera);
        let brighter=0;
        for(let i=0;i<before.length;i+=4)if(before[i]-after[i]>18)brighter++;
        return brighter;
      }
      function capture(name,eye,target){
        view.frame+=10;view.cameraReset=true;
        view.draw(sim,.016);
        if(eye){
          view.car.visible=false;
          view.lighting.update(sim,1,false);
          view.camera.position.set(...eye);view.camera.lookAt(...target);
          view.skyDome.position.copy(view.camera.position);
          view.frame+=4;view.renderer.render(view.scene,view.camera);
        }
        const spots=view.scene.children.flatMap(g=>g.children.filter(o=>o.isSpotLight));
        metrics[name]={windows:view.windows.emissiveIntensity,lamps:view.lighting.bulbs.emissiveIntensity,
          beams:spots.map(o=>o.intensity),calls:view.drawCalls,triangles:view.triangles};
        if(name==='cockpit')metrics[name].litPixels=lightContribution(spots,'intensity');
        if(name==='night')metrics[name].litPixels=lightContribution([view.roadMat],'lightMapIntensity');
        if(name==='shops')metrics[name].litPixels=lightContribution([view.windows],'emissiveIntensity');
        images[name]=canvas.toDataURL('image/jpeg',.91).split(',')[1];
      }
      sim.stats.time=720;capture('day');
      sim.stats.time=1230;capture('night');
      view.mode=1;capture('cockpit');
      view.mode=0;sim.stats.car=3;sim.weather='rain';capture('rain');
      sim.stats.car=1;sim.weather='clear';sim.p=[232,137];sim.heading=2.14;
      capture('road');
      view.mode=1;sim.stats.car=2;
      sim.heading=Math.atan2(14,-12);
      capture('shops',[226,3.3,136],[240,3,124]);
      sim.p=[89,156];sim.heading=0;capture('lagoon',[89,5,156],[53,11,85]);
      sim.stats.time=480;capture('morning');
      return {images,metrics};
    });
    mkdirSync('screenshots',{recursive:true});
    for(const [name,data] of Object.entries(frames.images))writeFileSync('screenshots/'+name+'.jpg',Buffer.from(data,'base64'));
    console.log(frames.metrics);
    assert.deepEqual(errors,[]);
    for(const [name,m] of Object.entries(frames.metrics)){
      const night=!['day','morning'].includes(name);
      if(['night','shops','cockpit'].includes(name))
        assert.ok(m.litPixels>250,name+' had no visible lighting effect');
      assert.equal(m.windows>0,night);
      assert.equal(m.lamps>0,night);
      assert.equal(m.beams.length,2);
      assert.equal(m.beams.every(n=>n>0),night);
    }
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
