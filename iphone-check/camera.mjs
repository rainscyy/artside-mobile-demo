// Compare low-resolution spatial patterns at several centered framing distances.
export async function watchPaintings(video, works, observe) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 12;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  // Read the frame once, then compare windows across it without further canvas reads.
  function sample(source,width,height){
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,width,height);
    const rgba=ctx.getImageData(0,0,width,height).data;
    const channels=Array.from({length:3},()=>new Float32Array(width*height));
    for(let i=0;i<width*height;i++){
      const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2];
      channels[0][i]=.3*r+.59*g+.11*b;
      channels[1][i]=r-g;
      channels[2][i]=b-r;
    }
    return channels;
  }
  // Sum rectangular cells so each camera cell represents the same area as a
  // pixel of the downsampled reference, including fine brushwork.
  function summedArea(frame,width,height){
    const stride=width+1;
    const sums=new Float64Array(stride*(height+1));
    for(let y=0;y<height;y++){
      let rowSum=0;
      for(let x=0;x<width;x++){
        rowSum+=frame[y*width+x];
        sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+rowSum;
      }
    }
    return sums;
  }
  function similarity(sums,stride,x,y,w,h,ref){
    let sum=0,squares=0,dot=0;
    for(let row=0;row<12;row++){
      const top=Math.round(y+row*h/12),bottom=Math.round(y+(row+1)*h/12);
      if(bottom===top)return -1;
      for(let col=0;col<16;col++){
        const left=Math.round(x+col*w/16),right=Math.round(x+(col+1)*w/16);
        if(right===left)return -1;
        const area=(right-left)*(bottom-top);
        const v=(sums[bottom*stride+right]-sums[top*stride+right]
                 -sums[bottom*stride+left]+sums[top*stride+left])/area;
        sum+=v;squares+=v*v;dot+=v*ref[row*16+col];
      }
    }
    const norm=Math.sqrt(Math.max(0,squares-sum*sum/192));
    return norm>45?dot/norm:0;
  }
  function template(channels){
    return channels.map(values=>{
      const mean=values.reduce((a,b)=>a+b,0)/values.length;
      const centered=values.map(v=>v-mean);
      const norm=Math.hypot(...centered)||1;
      return centered.map(v=>v/norm);
    });
  }
  function compare(maps,width,x,y,w,h,values,partial){
    const corr=k=>similarity(maps[k],width+1,x,y,w,h,values[k]);
    const gray=corr(0);
    if(gray<.42)return partial?-1:gray;
    const color=(corr(1)+corr(2))/2;
    const combined=.35*gray+.65*color;
    return partial?combined-.035:Math.max(gray,combined);
  }
  const references = await Promise.all(Object.entries(works).map(async ([id,work])=>{
    const image = new Image();
    image.src = 'assets/'+work.image;
    await image.decode();
    const aspect=image.width/image.height;
    const width=96,height=Math.round(width/aspect);
    const maps=sample(image,width,height).map(channel=>summedArea(channel,width,height));
    return {id,aspect,width,height,maps,values:template(sample(image,16,12))};
  }));
  let candidate=null, since=0, hits=0, lastMatch=0, lastTime=-1;
  let steadyId=null, steadySince=0, steadyLast=0;
  function analyze(now){
    if (video.readyState<2 || !video.videoWidth || video.currentTime===lastTime) return;
    if (now-lastMatch>1600){candidate=null;hits=0;}
    lastTime=video.currentTime;

    const scale=96/Math.max(video.videoWidth,video.videoHeight);
    const fw=Math.max(16,Math.round(video.videoWidth*scale));
    const fh=Math.max(12,Math.round(video.videoHeight*scale));
    const maps=sample(video,fw,fh).map(channel=>summedArea(channel,fw,fh));
    // A portrait camera may show just the middle of a landscape painting.
    // Compare its inner area against windows inside each reference too.
    canvas.width=16;canvas.height=12;
    ctx.drawImage(video,video.videoWidth*.09,video.videoHeight*.09,
      video.videoWidth*.82,video.videoHeight*.82,0,0,16,12);
    const inner=template(sample(canvas,16,12));
    const scores=references.map(ref=>{
      let score=-1;
      for(const fraction of [1,.96,.9,.8,.7,.6,.5,.4]){
        const w=Math.min(fw,fh*ref.aspect)*fraction,h=w/ref.aspect;
        const nx=Math.max(1,Math.ceil((fw-w)/(w*.09)));
        const ny=Math.max(1,Math.ceil((fh-h)/(h*.09)));
        for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
          score=Math.max(score,compare(maps,fw,(fw-w)*i/nx,(fh-h)*j/ny,w,h,ref.values,false));
        }
      }
      if(score<.9){
        const aspect=fw/fh;
        for(const fraction of [.98,.9,.82,.74,.66,.58,.5]){
          const h=Math.min(ref.height,ref.width/aspect)*fraction,w=h*aspect;
          const nx=Math.max(1,Math.ceil((ref.width-w)/(w*.08)));
          const ny=Math.max(1,Math.ceil((ref.height-h)/(h*.08)));
          for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
            score=Math.max(score,compare(ref.maps,ref.width,(ref.width-w)*i/nx,
              (ref.height-h)*j/ny,w,h,inner,true));
          }
        }
      }
      return {id:ref.id,score};
    }).sort((a,b)=>b.score-a.score);
    const [best,runnerUp]=scores;
    const margin=best.score-runnerUp.score;
    const steady=best.score>=.75 && margin>=.12;
    if(!steady || steadyId!==best.id || now-steadyLast>650)steadySince=now;
    steadyId=steady?best.id:null;
    steadyLast=now;
    const id=(best.score>.82 && margin>.10) || (steady && now-steadySince>=2400) ? best.id : null;
    if(id){
      if(id!==candidate){candidate=id;since=now;hits=0;}
      hits++;
      lastMatch=now;
    }
    observe(id,id && hits>=3 ? now-since : 0,scores);
  }
  // The media clock also advances on browsers that throttle video frame callbacks.
  // Analyze only fresh frames; a frozen preview cannot accumulate dwell time.
  const timer=setInterval(()=>analyze(performance.now()),200);
  return ()=>clearInterval(timer);
}
