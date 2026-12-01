// Compare low-resolution spatial patterns at several centered framing distances.
export async function watchPaintings(video, works, observe) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 12;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  function pattern(source, width, height) {
    const w = source.videoWidth || source.naturalWidth;
    const h = source.videoHeight || source.naturalHeight;
    ctx.drawImage(source,(w-width)/2,(h-height)/2,width,height,0,0,16,12);
    const pixels = ctx.getImageData(0,0,16,12).data;
    const values = [];
    for (let i=0;i<pixels.length;i+=4) values.push(.3*pixels[i]+.59*pixels[i+1]+.11*pixels[i+2]);
    const mean = values.reduce((a,b)=>a+b,0)/values.length;
    const centered = values.map(value=>value-mean);
    const norm = Math.hypot(...centered);
    return norm<45 ? null : centered.map(value=>value/norm);
  }
  const references = await Promise.all(Object.entries(works).map(async ([id,work])=>{
    const image = new Image();
    image.src = 'assets/'+work.image;
    await image.decode();
    return {id, aspect:image.width/image.height, values:pattern(image,image.width,image.height)};
  }));
  let candidate=null, since=0, lastTime=-1;
  function analyze(now){
    if (video.readyState<2 || video.currentTime===lastTime) return;
    if (now-lastSample>600) candidate=null;
    lastSample=now;
    lastTime=video.currentTime;

    const scores=references.map(ref=>{
      let score=-1;
      for (const fraction of [1,.8,.6,.4]) {
        const width=Math.min(video.videoWidth,video.videoHeight*ref.aspect)*fraction;
        const values=pattern(video,width,width/ref.aspect);
        if(values && ref.values) score=Math.max(score,values.reduce((sum,v,i)=>sum+v*ref.values[i],0));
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
