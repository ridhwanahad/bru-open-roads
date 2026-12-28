// No device identifiers or account data. A random slot lasts one page load.
export class Presence {
  private slot:number|undefined;
  private next=0;
  private sending=false;
  optedIn=false;

  constructor(private ping:(slot:number)=>Promise<void>){}

  consent(value:boolean){
    this.optedIn=value;
    if(value&&this.slot===undefined)this.slot=crypto.getRandomValues(new Uint16Array(1))[0];
  }

  async tick(now:number,playing:boolean){
    if(!this.optedIn||!playing||this.slot===undefined||this.sending||now<this.next)return;
    this.next=now+30000;
    this.sending=true;
    try{
      await this.ping(this.slot);
    }catch{
      // An outage must never interrupt a drive or change account state.
      this.next=now+120000;
    }finally{
      this.sending=false;
    }
  }
}
