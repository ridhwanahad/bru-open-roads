// CI intercepts every external request. The explicit local smoke test makes
// one disposable account and erases it. No test ride is posted to a live board.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const endpoint='https://wuvajrwcdfcwrbjtjbwv.supabase.co/rest/v1/rpc/bru_code_driver';
const live=!process.env.CI&&process.env.BRU_LIVE_SMOKE==='1';
const local='http://127.0.0.1:4174/';
(async()=>{
  const sp=(await import('@sparticuz/chromium')).default;
  const browser=await chromium.launch({executablePath:await sp.executablePath(),args:sp.args.filter(a=>a!=='--disable-web-security')});
  let code='',erased=false;
  const errors=[],calls=[],credentials=[];
  const account={id:'abcdef012345',revision:0,listed:false,save:null};
  let token='';
  async function device(){
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
    p.setDefaultTimeout(75000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async route=>{
      const req=route.request();
      if(req.url().startsWith(local))return route.continue();
      if(req.url()!==endpoint||req.method()!=='POST'){errors.push('Unexpected external call');return route.abort()}
      const h=await req.allHeaders();
      assert.ok(h.apikey.startsWith('sb_publishable_')&&!h.authorization&&!h.cookie&&!h.referer);
      const {action,credential,payload}=req.postDataJSON();
      calls.push(action);
      assert.ok(!credential||!JSON.stringify(payload).includes(credential));
      if(credential)credentials.push(credential);
      if(live)return route.continue();
      let json={};
      if(action==='register'){
        token='s_first_private';json={session:token,code:'abcdef0123456789'.repeat(2)};
      }else if(action==='login'&&credential==='abcdef0123456789'.repeat(2)){
        token='s_second_private';json={session:token};
      }else if(!token||credential!==token)json={expired:true};
      else if(action==='read')json=account;
      else if(action==='write'){
        assert.equal(payload.revision,account.revision);
        account.save=payload.save;account.updated=new Date().toISOString();
        json={revision:++account.revision,updated:account.updated};
      }else if(action==='visibility')account.listed=payload.listed;
      else if(['global','season'].includes(action))json=[];
      else if(action==='erase')token='';
      else errors.push('Unexpected operation');
      await route.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await p.goto(local);await p.waitForFunction(()=>window.bruDiagnostics?.worldReady);
    await p.tap('#accountLink');
    return p;
  }
  try{
    const first=await device();
    assert.deepEqual(calls,[]);
    await first.tap('#register');
    code=await first.locator('#recoveryCode').innerText();
    assert.ok(/^[a-f0-9-]{39}$/.test(code));
    assert.deepEqual(calls,['register']);
    await first.tap('#confirmCode');await first.waitForSelector('#download');
    assert.deepEqual(calls,['register','read','write']);
    await first.tap('[data-tab=company]');
    await first.fill('#company','Bandar QA');await first.locator('#company').blur();
    await first.tap('[data-tab=career]');
    await first.tap('#upload');await first.waitForSelector('#download');
    console.log('Created and backed up test career');
    const second=await device();
    await second.fill('#driverCode',code);await second.tap('#connect');await second.waitForSelector('#download');
    assert.deepEqual(calls.slice(-2),['login','read']);
    second.once('dialog',d=>d.accept());await second.tap('#download');
    await second.waitForSelector('#drawer',{state:'hidden'});
    await second.tap('#phone');await second.tap('[data-tab=company]');
    assert.equal(await second.inputValue('#company'),'Bandar QA');
    await second.tap('[data-tab=career]');
    await second.tap('#visibility');await second.waitForSelector('#ranked');
    for(const id of ['season','global']){
      await second.tap('#'+id);await second.waitForSelector('#ranked');
      await second.getByText(id==='season'?/Month · UTC · Top 50/:/All time · Top 50/).waitFor();
    }
    console.log('Restored in second browser context, read both boards');
    await first.tap('#upload');await first.waitForSelector('#register');
    for(const p of [first,second]){
      const state=JSON.stringify(await p.context().storageState({indexedDB:true}));
      assert.ok(![code,...credentials].some(v=>state.includes(v)));
    }
    second.once('dialog',d=>d.accept());await second.tap('#erase');
    await second.getByText('Cloud game data deleted').waitFor();erased=true;
    assert.deepEqual(errors,[]);
    console.log('Previous session blocked, credentials absent from storage, test account deleted');
  } finally {
    if(live&&code&&!erased){
      // Only clean up the exact account created by this test.
      const api=async(action,credential)=>{
        const response=await browser.newContext().then(async c=>{
          try{return await c.request.post(endpoint,{headers:{apikey:require('node:util').parseEnv(require('fs').readFileSync('.env.pages','utf8')).VITE_BRU_PUBLISHABLE_KEY},data:{action,credential,payload:{}}}).then(r=>r.json())}
          finally{await c.close()}
        });
        return response;
      };
      const session=(await api('login',code.replaceAll('-',''))).session;
      if(session)await api('erase',session);
    }
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
