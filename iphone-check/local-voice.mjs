// One capture stream per visit. Only send audio to the decoder during a visitor turn.
export class VisitMicrophone {
  constructor(hooks) { this.hooks=hooks; this.session=null; this.generation=0; }
  async open(withCamera=true){
    const generation=++this.generation;
    this.audioSession=navigator.audioSession;
    if(this.audioSession){
      this.previousType=this.audioSession.type;
      try{this.audioSession.type='play-and-record';}catch{}
    }
    const context=new AudioContext();
    this.context=context;
    const ready=context.resume();
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:withCamera && {facingMode:{ideal:"environment"}}});
      if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return false;}
      this.stream=new MediaStream(stream.getAudioTracks());
      this.cameraTrack=stream.getVideoTracks()[0];
      if(this.cameraTrack)this.cameraTrack.enabled=false;
      this.hooks.loading();
      await ready;
      const model=new Vosk.Model(new URL('assets/asr/english.tar.gz',document.baseURI).href,-1);
      this.model=model;
      await new Promise((resolve,reject)=>{
        const fail=()=>{clearTimeout(timer);reject(Error('English recognition could not load.'));};
        const timer=setTimeout(fail,90000);
        model.on('error',fail);
        model.on('load',event=>{clearTimeout(timer);event.result?resolve():fail();});
      });
      if(generation!==this.generation)return false;
      this.model=model;
      this.source=context.createMediaStreamSource(this.stream);
      if(context.audioWorklet){
        await context.audioWorklet.addModule(new URL('microphone-processor.js',import.meta.url));
        if(generation!==this.generation)return false;
        this.node=new AudioWorkletNode(context,'visit-microphone');
        this.node.port.onmessage=({data})=>this.ingest(data);
      }else{
        this.node=context.createScriptProcessor(4096,1,1);
        this.node.onaudioprocess=event=>this.ingest(event.inputBuffer.getChannelData(0));
      }
      this.source.connect(this.node);
      this.node.connect(context.destination);
      return true;
    }catch(error){if(generation===this.generation)this.close();throw error;}
  }
  async reconnect(){
    const generation=this.generation;
    const context=this.context;
    if(!this.node || !context || context.state==='closed')throw Error('audio-capture');
    this.cancel();
    this.source?.disconnect();
    this.stream?.getAudioTracks().forEach(track=>track.stop());
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false});
    if(generation!==this.generation || document.hidden){
      stream.getTracks().forEach(track=>track.stop());
      return false;
    }
    this.stream=stream;
    this.source=context.createMediaStreamSource(stream);
    this.source.connect(this.node);
    await context.resume();
    return true;
  }
  ingest(samples){
    const turn=this.session;
    if(!turn || turn.finishing)return;
    turn.frames++;
    let sum=0;
    for(const value of samples)sum+=value*value;
    const rms=Math.sqrt(sum/samples.length);
    if(!turn.hearing && rms>0.00001){turn.hearing=true;this.hooks.start();}
    turn.peak=Math.max(turn.peak,rms);
    turn.decoder.acceptWaveformFloat(samples,this.context.sampleRate);
  }
  start(){
    this.cancel();
    if(!this.model || this.stream.getAudioTracks()[0].readyState!=='live'){this.hooks.error('audio-capture');return;}
    const decoder=new this.model.KaldiRecognizer(this.context.sampleRate,this.hooks.grammar?.());
    decoder.setWords(true);
    const turn={decoder,text:'',frames:0,peak:0};
    this.session=turn;
    const arm=ms=>{clearTimeout(turn.timer);turn.timer=setTimeout(()=>this.finish(),ms);};
    decoder.on('partialresult',({result})=>{
      if(this.session!==turn || turn.finishing || !result.partial || result.partial===turn.text)return;
      turn.text=result.partial;
      this.hooks.text(turn.text);
      arm(3500);
    });
    decoder.on('result',({result})=>{
      if(this.session!==turn)return;
      if(!result.text.trim()){if(turn.finishing)this.complete(turn);return;}
      turn.text=result.text.trim();
      turn.uncertain=result.result?.some(word=>word.conf<0.6);
      this.complete(turn);
    });
    this.stream.getAudioTracks()[0].enabled=true;
    this.context.resume().catch(()=>{if(this.session===turn){this.cancel();this.hooks.error('audio-capture');}});
    this.hooks.starting();
    arm(14000);
  }
  finish(){
    const turn=this.session;
    if(!turn || turn.finishing)return;
    turn.finishing=true;
    clearTimeout(turn.timer);
    // Drain queued microphone samples before disposing of the recognizer.
    turn.timer=setTimeout(()=>this.complete(turn),1500);
    turn.decoder.retrieveFinalResult();
  }
  complete(turn){
    if(this.session!==turn)return;
    const {text,uncertain,frames,peak}=turn;
    if(!text){
      const track=this.stream.getAudioTracks()[0];
      this.hooks.trace('frames '+frames+' · peak RMS '+peak.toFixed(5)+' · '+this.context.state+' · '+(track.muted?'muted':track.readyState));
    }
    this.cancel();
    if(!text)this.hooks.empty(!frames?'no-audio-frames':peak<0.0001?'silent-input':'no-words');
    else if(uncertain)this.hooks.review(text);
    else this.hooks.final(text);
  }
  cancel(){
    const turn=this.session;
    this.session=null;
    if(turn){clearTimeout(turn.timer);turn.decoder.remove();}
  }
  takeCamera(){
    const track=this.cameraTrack;
    this.cameraTrack=null;
    if(!track || track.readyState!=='live')return null;
    track.enabled=true;
    return new MediaStream([track]);
  }
  close(){
    this.generation++;
    this.cancel();
    this.cameraTrack?.stop();this.cameraTrack=null;
    this.stream?.getTracks().forEach(track=>track.stop());
    this.node?.disconnect();this.source?.disconnect();
    this.model?.terminate();this.context?.close().catch(()=>{});
    if(this.audioSession){try{this.audioSession.type=this.previousType;}catch{}}
    this.stream=this.node=this.source=this.model=this.context=null;
  }
}
