// A single recognition session owns its callbacks. Replaced sessions cannot submit.
export class VoiceInput {
  constructor(Recognition, hooks={}) { this.Recognition=Recognition; this.hooks=hooks; this.session=null; }
  cancel() { const s=this.session; this.session=null; if(s){clearTimeout(s.timer);clearTimeout(s.stopTimer);try{s.rec.abort();}catch{}} }
  finish() { const s=this.session;if(!s)return;s.manual=true;try{s.rec.stop();}catch{} if(this.session===s)s.stopTimer=setTimeout(()=>s.complete(),900); }
  start() {
    this.cancel();if(!this.Recognition){this.hooks.error?.('unsupported');return;}
    const rec=new this.Recognition(),s={rec,text:'',failed:false,timer:null,stopTimer:null};this.session=s;
    const current=()=>this.session===s;
    s.complete=()=>{if(!current())return;this.session=null;clearTimeout(s.timer);clearTimeout(s.stopTimer);try{rec.abort();}catch{}if(!s.failed&&s.text.trim()){const submit=(!s.finalized&&!s.manual)||s.uncertain ? this.hooks.review??this.hooks.final : this.hooks.final;submit?.(s.text.trim());}else if(!s.failed)this.hooks.empty?.();};
    rec.lang='en-US';rec.interimResults=true;rec.continuous=false;
    const waitForSpeech=()=>{clearTimeout(s.timer);s.timer=setTimeout(s.complete,10000);};
    waitForSpeech();
    rec.onstart=()=>{if(current())this.hooks.starting?.();};
    rec.onaudiostart=()=>{if(current()){waitForSpeech();this.hooks.start?.();}};
    rec.onspeechstart=()=>{if(current())waitForSpeech();};
    rec.onresult=e=>{if(!current())return;let text='';for(let i=0;i<e.results.length;i++)text+=(text?' ':'')+e.results[i][0].transcript.trim();s.finalized=Array.from(e.results).every(r=>r.isFinal);s.uncertain=Array.from(e.results).some(r=>r[0].confidence>0 && r[0].confidence<0.7);s.text=text;this.hooks.text?.(text);clearTimeout(s.timer);s.timer=setTimeout(s.complete,s.finalized?350:2200);};
    rec.onerror=e=>{if(!current())return;s.failed=true;this.session=null;clearTimeout(s.timer);clearTimeout(s.stopTimer);this.hooks.error?.(e.error);};
    rec.onend=s.complete;
    try{rec.start();}catch{if(current()){this.session=null;this.hooks.error?.('start-failed');}}
  }
}
