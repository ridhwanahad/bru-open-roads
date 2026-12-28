import {Simulation,type Job} from './simulation.ts';
import {distance,type Point} from './world.ts';
import {restore,valid,type Snapshot} from './save.ts';

// Publishable keys identify the dedicated project. Authorization is enforced
// by the RPC. Recovery codes and sessions stay out of checkpoints.
const url:string=import.meta.env.VITE_BRU_SUPABASE_URL||'';
const key:string=import.meta.env.VITE_BRU_PUBLISHABLE_KEY||'';
const configured=/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)&&key.startsWith('sb_publishable_');
const codes=import.meta.env.VITE_BRU_ACCOUNTS==='codes';
export const enabled=configured&&window.top===window.self&&(codes||import.meta.env.VITE_BRU_ACCOUNTS==='email');
class SignInError extends Error {}
export const countEnabled=configured&&import.meta.env.VITE_BRU_PRESENCE==='on';

export async function ping(slot:number){
  if(!countEnabled)return;
  // Use the public key only. Never attach the signed-in player's access token.
  const result=await fetch(url+'/rest/v1/rpc/bru_ping',{
    method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
    redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',apikey:key},
    body:JSON.stringify({slot_id:slot})
  });
  if(!result.ok)throw Error('Presence unavailable');
}
type Account={id:string,listed:boolean,revision:number,updated:string|null,save:Snapshot|null};
type Entry={id:string,points:number};
const markers:Point[]=[[122.88,101.96],[187,153.6],[261.65,254.23]];
const alias=(id:string)=>'Driver '+id.slice(0,8).toUpperCase();
const summary=(s:Snapshot)=>s.completed+' jobs · BND '+s.cash.toFixed(2)+' · '+s.career.xp+' XP';

export function usable(s:Snapshot,sim:Simulation){
  return valid(s)&&!!s.career&&['xp','bestClean','bestPay','clean','perfect'].every(
    k=>Number.isFinite(s.career[k as keyof typeof s.career]))&&
    Array.isArray(s.owned)&&typeof s.guided==='boolean'&&typeof s.duck==='boolean'&&
    !!s.daily&&typeof s.daily.day==='string'&&Number.isSafeInteger(s.daily.count)&&
    s.history.every(h=>h&&typeof h.label==='string'&&Number.isFinite(h.delta))&&
    Number.isSafeInteger(s.savedAt)&&!!restore(new Simulation(sim.net),s);
}

export class Cloud {
  private token='';
  private recovery='';
  private session='';
  private address='';
  private account:Account|null=null;
  private syncing=false;
  private busy=false;
  private lastWrite=0;
  private note='';
  private root?:HTMLElement;
  private run?:{ticket:string,step:number,pending:boolean};
  constructor(private sim:Simulation,private local:()=>Snapshot,
    private apply:(s:Snapshot)=>void,private start:(job:Job)=>void,
    private toast:(text:string)=>void){}

  private async request(path:string,body:unknown){
    if(!enabled)throw Error('Cloud unavailable');
    const response=await fetch(url+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json',apikey:key,...(this.token?{Authorization:'Bearer '+this.token}:{})},
      body:JSON.stringify(body)});
    if(!response.ok){
      if(response.status===401)this.clear();
      throw Error('Request failed');
    }
    return response.status===204?null:response.json();
  }
  private async codeRequest(action:string,credential:string,payload:unknown={}){
    const r=await this.request('/rest/v1/rpc/bru_code_driver',{action,credential,payload});
    if(r.limited)throw new SignInError('Registration is busy. Try again in an hour. Guest play is available.');
    if(r.expired){
      if(credential===this.session)this.clear();
      throw new SignInError(action==='login'?'Check your private recovery code.':'Session ended. Use your recovery code to sign in again.');
    }
    return r;
  }
  private rpc(action:string,payload:unknown={}){
    if(codes)return this.codeRequest(action,this.session,payload);
    return this.request('/rest/v1/rpc/bru_driver',{action,payload});
  }
  private clear(){
    this.board=null;this.session='';this.recovery='';this.token='';this.address='';this.account=null;this.run=undefined;this.syncing=false;
  }
  private async read(){
    this.syncing=false;
    const remote:Account=await this.rpc('read');
    if(remote.save&&!usable(remote.save,this.sim))throw Error('Invalid save');
    this.account=remote;
  }
  private async upload(){
    const a=this.account!;
    const save=this.local();
    // Keep a malformed or unrecoverable journey from replacing a good backup.
    if(!usable(save,this.sim))throw new SignInError('Move back onto a road, then try backing up again.');
    const r=await this.rpc('write',{revision:a.revision,save});
    if(r.conflict){
      await this.read();this.note='Another device saved. Compare both copies before choosing.';
      this.toast('Sync paused · check Career');return;
    }
    a.revision=r.revision;a.updated=r.updated;a.save=save;
    this.syncing=true;this.lastWrite=Date.now();this.note='Synced · automatic backups this session';
  }
  private async perform(task:()=>Promise<void>){
    if(this.busy)return;
    this.busy=true;this.note='Connecting…';this.draw();
    try{await task()}
    catch(error){
      this.syncing=false;
      this.note=error instanceof SignInError?error.message:'Could not connect or verify. Check your code or connection. Local progress is safe.';
      this.toast('Cloud paused · check Career');
    }finally{this.busy=false;this.draw()}
  }
  backup(completed=false){
    if(this.account&&this.syncing&&!this.busy&&(completed||Date.now()-this.lastWrite>60000))
      void this.perform(()=>this.upload());
  }
  private async issue(){
    if(this.sim.active||this.run)return;
    const r=await this.rpc('issue');
    if(this.sim.active||r.from!==0||r.to!==1||r.service!=='Ride'||!r.ticket)throw Error();
    this.run={ticket:r.ticket,step:0,pending:false};
    this.start({id:this.sim.id++,service:'Ride',from:0,to:1,pay:14,person:'Amin',detail:'Bandar · Waterfront'});
    this.note='Follow GPS through all three checkpoints';
  }
  // Challenge progress intentionally expires on reload. The local fare survives.
  visit(event:'pickup'|'drive'|'drop'){
    const run=this.run;if(!run)return;
    if(event==='drive'&&(run.step<1||run.step>3||distance(this.sim.p,markers[run.step-1])>22))return;
    if(event==='drop'&&(run.step!==4||run.pending)){
      this.run=undefined;this.toast('Missed ranked checkpoint · regular fare paid');return;
    }
    if(run.pending)return;
    run.pending=true;
    const [x,z]=this.sim.p;
    void this.rpc('visit',{ticket:run.ticket,step:run.step+1,x,z}).then(r=>{
      if(this.run!==run)return;
      run.step=r.step;run.pending=false;
      if(run.step===5){this.run=undefined;this.toast('Waterfront · +100 ranked points')}
    }).catch(()=>{
      if(this.run===run){
        this.run=undefined;this.toast('Challenge ended · local fare unaffected');
      }
    });
  }
  endChallenge(){this.run=undefined}
  cancel(){this.endChallenge();this.syncing=false}
  get connected(){return !!this.account}
  get badge(){return this.run?' · Ranked '+Math.min(3,Math.max(0,this.run.step-1))+'/3':''}
  private board:Entry[]|null=null;
  private period='';
  mount(root:HTMLElement){this.root=root;this.draw()}
  private draw(){
    const root=this.root;
    if(!root?.isConnected)return;
    root.replaceChildren();
    const line=(text:string,tag='p')=>{
      const el=document.createElement(tag);el.textContent=text;root.append(el);return el;
    };
    const button=(name:string,id:string,fn:()=>Promise<void>,primary=false)=>{
      const b=document.createElement('button');b.type='button';b.id=id;b.textContent=name;
      b.disabled=this.busy;b.className=primary?'primary':'secondary';
      b.onclick=()=>void this.perform(fn);root.append(b);
    };
    const a=this.account;
    line(a?alias(a.id):'Back up my career','h3');
    if(!enabled){line('Local career · cloud registration is not active yet.');return}
    if(this.note)line(this.note).setAttribute('role','status');
    if(this.busy)return;
    if(!a&&codes){
      if(this.recovery){
        line('Save this private code','h3');
        line('Anyone with this code can access or delete your career. Keep it in a password manager. We cannot recover a lost code.');
        const code=line(this.recovery.match(/.{4}/g)!.join('-'),'code');
        code.id='recoveryCode';
        const copy=document.createElement('button');
        copy.id='copyCode';copy.type='button';copy.textContent='Copy private code';
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(code.textContent!);copy.textContent='Copied · keep it safe'}
          catch{copy.textContent='Select the code above to copy'}
        };
        root.append(copy);
        button('I saved my code · back up now','confirmCode',async()=>{
          await this.read();
          this.recovery='';
          if(!this.account!.revision)await this.upload();
          else this.note='Choose which career to continue.';
        },true);
        button('Cancel registration','cancelCode',async()=>{
          await this.rpc('erase');this.clear();this.note='Cancelled · local career kept';
        });
        return;
      }
      line('Free and optional. Back up your money, cars, XP, journey and company name. A private recovery code lets you continue on another device.');
      button('Create free driver account','register',async()=>{
        const r=await this.codeRequest('register','');
        this.session=r.session;this.recovery=r.code;this.note='';
      },true);
      line('Already registered?','h3');
      line('Sign in after a refresh or device change. This ends cloud sync on your other device.');
      const field=document.createElement('input');
      field.type='password';field.id='driverCode';field.placeholder='Private recovery code';
      field.setAttribute('aria-label',field.placeholder);field.autocomplete='off';
      field.maxLength=64;field.spellcheck=false;root.append(field);
      button('Sign in with code','connect',async()=>{
        const value=field.value.replace(/[-\s]/g,'').toLowerCase();field.value='';
        if(!/^[a-f0-9]{32}$/.test(value)){this.note='Enter all 32 characters of your code.';return}
        const r=await this.codeRequest('login',value);
        this.session=r.session;
        try{await this.read()}catch(e){this.clear();throw e}
        this.note=this.account!.revision?'Compare both copies before choosing.':'Back up this device to start automatic saves.';
      });
      return;
    }
    if(!a){
      line('Optional · use an email code to register or recover your driver. Your first backup includes this career and company name. Sign in again after a refresh.');
      const code=!!this.address;
      const field=document.createElement('input');
      field.autocomplete='off';field.type=code?'text':'email';field.required=true;
      field.inputMode=code?'numeric':'email';field.maxLength=code?10:254;
      field.placeholder=code?'Email code':'Email address';field.setAttribute('aria-label',field.placeholder);
      root.append(field);
      button(code?'Verify & connect':'Send email code','connect',async()=>{
        const value=field.value.trim();field.value='';
        if(!code){
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){this.note='Enter a valid email address.';return}
          await this.request('/auth/v1/otp',{email:value,create_user:true});
          this.address=value;this.note='Check your inbox for a one-time code.';return;
        }
        const session=await this.request('/auth/v1/verify',{type:'email',email:this.address,token:value});
        this.address='';this.token=session.access_token;
        try{await this.read()}catch{this.clear();throw Error('Cloud unavailable')}
        if(!this.account!.revision)await this.upload();
        else this.note='Choose which career to continue.';
      },true);
      if(code)button('Use another address','changeAddress',async()=>{this.address='';this.note=''});
      return;
    }
    line(this.syncing?'Auto-save on · after jobs and every minute':'Auto-save paused · choose a copy to sync');
    line('Device · '+summary(this.local()));
    line(a.save?'Cloud · '+summary(a.save)+' · '+new Date(a.updated!).toLocaleString():'No cloud save');
    button('Back up this device','upload',async()=>{
      if(!a.save||this.syncing||confirm('Replace the cloud career with this device’s progress?'))await this.upload();
      else this.note='Cloud unchanged';
    },true);
    if(a.save)button('Continue cloud career','download',async()=>{
      if(!confirm('Replace this device’s career with the cloud copy?')){this.note='Device unchanged';return}
      const revision=a.revision;
      await this.read();
      if(this.account?.revision!==revision){this.note='Cloud changed. Compare the latest copy.';return}
      this.run=undefined;this.apply(structuredClone(this.account.save!));
      this.syncing=true;this.lastWrite=Date.now();this.note='Restored · automatic backups this session';
    });
    line('Ranked · Bandar to Waterfront','h3');
    line('Opt in to publish your driver ID and points. Follow GPS through three checkpoints for 100 points. Stay connected until delivery. Reload ends ranking for this trip.');
    button(a.listed?'Leave rankings':'Join rankings','visibility',async()=>{
      await this.rpc('visibility',{listed:!a.listed});
      a.listed=!a.listed;this.board=null;this.run=undefined;this.note='';
    });
    if(a.listed&&!this.sim.active&&!this.run)button('Start ranked ride','ranked',()=>this.issue(),true);
    for(const [action,label] of [['season','Month · UTC'],['global','All time']]){
      button(label,action,async()=>{this.board=null;this.period=label;
        this.board=await this.rpc(action);this.note=''});
    }
    if(this.board){
      line(this.period+' · Top 50','h3');
      if(!this.board.length)line('No ranked deliveries yet.');
      this.board.forEach((e,i)=>line((i+1)+'. '+alias(e.id)+' · '+e.points));
    }
    line('Signing out leaves this device’s progress available to anyone who uses it.');
    button('Sign out','logout',async()=>{
      try{if(codes)await this.rpc('logout');else await this.request('/auth/v1/logout?scope=local',{})}
      finally{this.clear();this.note='Signed out'}
    });
    button('Erase cloud game data','erase',async()=>{
      if(!confirm(codes?'Permanently erase this account, recovery code, cloud progress and ranking? The local career stays.':'Delete cloud progress, driver ID and all leaderboard records? Your email login and device save remain.')){this.note='No changes';return}
      await this.rpc('erase');this.clear();this.note='Cloud game data deleted';
    });
  }
}
