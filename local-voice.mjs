// One capture stream per visit. Only send audio to the decoder during a visitor turn.
export class VisitMicrophone {
  constructor(hooks) { this.hooks=hooks; this.session=null; this.generation=0; }
  async open(){
    const generation=++this.generation;
    const context=new AudioContext();
    this.context=context;
    const ready=context.resume();
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
      if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return false;}
      this.stream=stream;
      stream.getAudioTracks()[0].enabled=false;
      this.hooks.loading();
      await ready;
      const model=await Vosk.createModel(new URL('assets/asr/english.tar.gz',document.baseURI).href,-1);
      if(generation!==this.generation){model.terminate();return false;}
      this.model=model;
      this.source=context.createMediaStreamSource(stream);
      this.node=context.createScriptProcessor(4096,1,1);
      this.node.onaudioprocess=event=>this.session?.decoder.acceptWaveform(event.inputBuffer);
      this.source.connect(this.node);
      this.node.connect(context.destination);
      return true;
    }catch(error){if(generation===this.generation)this.close();throw error;}
  }
  start(){
    this.cancel();
    if(!this.model || this.stream.getAudioTracks()[0].readyState!=='live'){this.hooks.error('audio-capture');return;}
    const decoder=new this.model.KaldiRecognizer(this.context.sampleRate);
    decoder.setWords(true);
    const turn={decoder,text:''};
    this.session=turn;
    const arm=ms=>{clearTimeout(turn.timer);turn.timer=setTimeout(()=>this.finish(),ms);};
    decoder.on('partialresult',({result})=>{
      if(this.session!==turn || !result.partial || result.partial===turn.text)return;
      turn.text=result.partial;
      this.hooks.text(turn.text);
      arm(3500);
    });
    decoder.on('result',({result})=>{
      if(this.session!==turn || !result.text.trim())return;
      turn.text=result.text.trim();
      turn.uncertain=result.result?.some(word=>word.conf<0.6);
      this.finish();
    });
    this.stream.getAudioTracks()[0].enabled=true;
    this.context.resume().catch(()=>{if(this.session===turn){this.cancel();this.hooks.error('audio-capture');}});
    this.hooks.start();
    arm(14000);
  }
  finish(){
    if(!this.session)return;
    const {text,uncertain}=this.session;
    this.cancel();
    if(!text)this.hooks.empty();
    else if(uncertain)this.hooks.review(text);
    else this.hooks.final(text);
  }
  cancel(){
    const turn=this.session;
    this.session=null;
    if(this.stream)this.stream.getAudioTracks().forEach(track=>track.enabled=false);
    if(turn){clearTimeout(turn.timer);turn.decoder.remove();}
  }
  close(){
    this.generation++;
    this.cancel();
    this.stream?.getTracks().forEach(track=>track.stop());
    this.node?.disconnect();this.source?.disconnect();
    this.model?.terminate();this.context?.close().catch(()=>{});
    this.stream=this.node=this.source=this.model=this.context=null;
  }
}
