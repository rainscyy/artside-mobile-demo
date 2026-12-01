// Batch microphone samples on the audio rendering thread. Output stays silent.
class MicrophoneProcessor extends AudioWorkletProcessor {
  constructor(){
    super();
    this.samples=new Float32Array(2048);
    this.used=0;
  }
  process(inputs){
    const input=inputs[0]?.[0];
    if(input){
      for(let offset=0;offset<input.length;){
        const count=Math.min(input.length-offset,this.samples.length-this.used);
        this.samples.set(input.subarray(offset,offset+count),this.used);
        this.used+=count;
        offset+=count;
        if(this.used===this.samples.length){
          this.port.postMessage(this.samples,[this.samples.buffer]);
          this.samples=new Float32Array(2048);
          this.used=0;
        }
      }
    }
    return true;
  }
}
registerProcessor('visit-microphone',MicrophoneProcessor);
