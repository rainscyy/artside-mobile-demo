// Compare low-resolution spatial patterns at several centered framing distances.
export async function watchPaintings(video, works, observe) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 12;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  // Read the frame once, then compare windows across it without further canvas reads.
  function sample(source,width,height){
    canvas.width=width;
    canvas.height=height;
    ctx.drawImage(source,0,0,width,height);
    const rgba=ctx.getImageData(0,0,width,height).data;
    return Float32Array.from({length:width*height},(_,i)=>.3*rgba[4*i]+.59*rgba[4*i+1]+.11*rgba[4*i+2]);
  }
  function similarity(frame,stride,x,y,w,h,ref){
    let sum=0,squares=0,dot=0;
    for(let row=0;row<12;row++){
      const offset=Math.floor(y+(row+.5)*h/12)*stride;
      for(let col=0;col<16;col++){
        const v=frame[offset+Math.floor(x+(col+.5)*w/16)];
        sum+=v;squares+=v*v;dot+=v*ref[row*16+col];
      }
    }
    const norm=Math.sqrt(Math.max(0,squares-sum*sum/192));
    return norm>45?dot/norm:0;
  }
  const references = await Promise.all(Object.entries(works).map(async ([id,work])=>{
    const image = new Image();
    image.src = 'assets/'+work.image;
    await image.decode();
    const values=sample(image,16,12);
    const mean=values.reduce((a,b)=>a+b,0)/values.length;
    const centered=values.map(v=>v-mean);
    const norm=Math.hypot(...centered)||1;
    return {id,aspect:image.width/image.height,values:centered.map(v=>v/norm)};
  }));
  let candidate=null, since=0, lastTime=-1;
  function analyze(now){
    if (video.readyState<2 || video.currentTime===lastTime) return;
    if (now-lastSample>600) candidate=null;
    lastSample=now;
    lastTime=video.currentTime;

    const scale=96/Math.max(video.videoWidth,video.videoHeight);
    const fw=Math.max(16,Math.round(video.videoWidth*scale));
    const fh=Math.max(12,Math.round(video.videoHeight*scale));
    const frame=sample(video,fw,fh);
    const scores=references.map(ref=>{
      let score=-1;
      for(const fraction of [1,.96,.9,.8,.7,.6,.5,.4]){
        const w=Math.min(fw,fh*ref.aspect)*fraction,h=w/ref.aspect;
        const nx=Math.max(1,Math.ceil((fw-w)/(w*.09)));
        const ny=Math.max(1,Math.ceil((fh-h)/(h*.09)));
        for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
          score=Math.max(score,similarity(frame,fw,(fw-w)*i/nx,(fh-h)*j/ny,w,h,ref.values));
        }
      }
      return {id:ref.id,score};
    }).sort((a,b)=>b.score-a.score);
    const id=scores[0].score>.82 && scores[0].score-scores[1].score>.10 ? scores[0].id : null;
    if(id!==candidate){candidate=id;since=now;}
    observe(candidate,candidate ? now-since : 0);
  }
  let lastSample=-Infinity;
  if (typeof video.requestVideoFrameCallback === 'function') {
    let callback;
    function onFrame(now) {
      if (now-lastSample>=200) analyze(now);
      callback=video.requestVideoFrameCallback(onFrame);
    }
    callback=video.requestVideoFrameCallback(onFrame);
    return ()=>video.cancelVideoFrameCallback(callback);
  }
  const timer=setInterval(()=>analyze(performance.now()),200);
  return ()=>clearInterval(timer);
}
