import {watchPaintings} from './camera.mjs?v=steady26';
import {recordings} from '../recordings.mjs?v=description26';
import {createVisit,remember,contextFor,applyPreference,previewDecision,visitors,spokenProfile,bridgeReply} from './memory.mjs?v=onboarding20';
import {VisitMicrophone} from './local-voice.mjs?v=mic25';
const $=id=>document.getElementById(id),main=$('main'),controls=$('controls');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const workData={'222214':{artist:'Claude Monet',title:'Charing Cross Bridge: Fog on the Thames',date:'1903',image:'monet.jpg'},'230640':{artist:'Frédéric Bazille',title:'Summer Scene (Bathers)',date:'1869–1870',image:'bazille.jpg'}};
let visit=createVisit(),screen='welcome',lastSpoken='',phase='ready',epoch=0,speechFinish=null,audio=null,audioURL=null,controller=null,videoStream=null,paused=false,settingsWasPaused=false;
let speed=1.15,audioMode='recorded',replyMode='preview';

function status(label,p='ready'){phase=p;document.body.dataset.phase=p;const mic=$('quick-talk');mic.title=p==='listening'?'Finish speaking':p==='speaking'||p==='thinking'?'Interrupt guide and speak':'Start microphone';mic.setAttribute('aria-label',mic.title);$('status').textContent=label;$('talk').querySelector('span').textContent=p==='listening'?'Finish speaking':p==='speaking'||p==='thinking'?'Interrupt & speak':'Tap to speak';}
function abortCurrent(){epoch++;controller?.abort();controller=null;voiceInput.cancel();speechFinish?.();speechFinish=null;window.speechSynthesis?.cancel();if(audio){audio.pause();audio=null;}if(audioURL){URL.revokeObjectURL(audioURL);audioURL=null;}}
let stopWatching, cameraVideo, cameraHealthTimer;
function stopCamera(){clearInterval(cameraHealthTimer);stopWatching?.();stopWatching=null;cameraVideo?.parentElement?.remove();cameraVideo=null;videoStream?.getTracks().forEach(t=>t.stop());videoStream=null;}
function note(text){let n=$('notice');if(!n){n=document.createElement('p');n.id='notice';n.className='error';n.setAttribute('role','alert');main.append(n);}n.textContent=text;}
function setMain(html){recognitionRetries=0;$('short-answer').classList.remove('review-answer');$('opening-answer').value='';document.body.dataset.screen=screen;document.querySelector('.app > .conversation-log')?.remove();main.innerHTML=html;main.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
const toolMarks = {
  pencil: '<path d="M12 47 42 9l10 8-30 38-13 5z"/><path d="m36 17 10 8M12 47l10 8" stroke="black" stroke-width="3"/>',
  board: '<path d="M8 14h48v34H8z"/><path d="m17 48-5 12m35-12 5 12M32 6v8" fill="none" stroke="currentColor" stroke-width="5"/><path d="M16 38 27 25l8 8 6-7 8 12z" fill="black"/>',
  palette: '<path d="M32 6C13 6 5 20 5 34s12 23 24 24c10 1 13-6 9-12-3-5 0-9 6-9h5c17-1 12-31-17-31z"/><g fill="black"><circle cx="17" cy="30" r="4"/><circle cx="25" cy="19" r="4"/><circle cx="39" cy="18" r="4"/></g>',
  knife: '<path d="M6 56 14 32 36 19l9 9-18 23zM39 17 53 3l8 8-14 14z"/>',
  lens: '<circle cx="26" cy="26" r="18" fill="none" stroke="currentColor" stroke-width="8"/><path d="m39 40 17 17" stroke="currentColor" stroke-width="9"/>'
};
function mark(name) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="currentColor">${toolMarks[name]}</svg>`;
}
function orb() {
  return `<svg class="petal-guide" viewBox="0 0 96 100" aria-hidden="true" focusable="false">
    <g stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="step-back" d="M36 64 Q35 76 32 85 L23 87"/>
      <path class="step-front" d="M56 65 Q58 76 60 84 L69 83"/>
    </g>
    <g class="petal-body">
      <path fill="currentColor" d="M19 39 C9 19 32 5 46 24 C57 3 85 13 78 35 C99 43 88 70 68 66 C59 86 34 83 29 69 C6 74 1 48 19 39Z"/>
      <g class="petal-expression" fill="#111">
        <circle cx="37" cy="45" r="2.7"/><circle cx="49" cy="44" r="2.7"/>
        <path class="petal-mouth" d="M38 52 Q44 59 51 51" stroke="#111" fill="none" stroke-width="3.2" stroke-linecap="round"/>
      </g>
    </g>
  </svg>`;
}
function showWelcome() {
  screen='welcome';
  controls.hidden=true;
  $('quick-talk').hidden=true;
  const strip=[orb(), ...Object.keys(toolMarks).map(mark)].join('');
  setMain(`<section id="home"><h1 class="hero">Art<br>Side</h1><div class="art-strip" aria-hidden="true"><div class="strip-track"><div>${strip}</div><div>${strip}</div></div></div><button id="begin" class="primary">Let’s begin</button></section>`);
  const start=async(withCamera)=>{
    main.querySelector('#notice')?.remove();
    $('mic-only')?.remove();
    const button=$('begin');
    button.disabled=true;
    button.textContent=withCamera?'Allow microphone and camera access…':'Allow microphone access…';
    try{
      if(!await voiceInput.open(withCamera))return;
    }catch(error){
      note(error.name==='NotAllowedError'?'Microphone or camera access was blocked. Retry or continue with microphone only.':'Voice setup failed. Check the connection and device permissions, then retry.');
      if(withCamera){
        const mic=document.createElement('button');mic.id='mic-only';mic.className='outline';mic.textContent='Use microphone only';
        mic.onclick=()=>start(false);main.append(mic);
      }
      button.disabled=false;button.textContent='Retry voice setup';
      if(!$('text-start')){
        const fallback=document.createElement('button');fallback.id='text-start';fallback.className='outline';fallback.textContent='Continue with text';
        fallback.onclick=()=>{audioMode='off';controls.hidden=false;go('name');};main.append(fallback);
      }
      return;
    }
    controls.hidden=false;$('quick-talk').hidden=false;go('name');
  };
  $('begin').onclick=()=>start(true);
}
const descriptionInvitation = 'I can describe what each painting looks like, so you can explore it without looking at the painting. Would you like that today?';
let retryingDescription=false;
function repeatDescription(){
  retryingDescription=true;
  return say(descriptionInvitation,true);
}
const onboarding={
 name:{title:'What’s your <strong>name</strong>?',say:'Hi there. What should I call you?',hint:'A first name is enough. You can skip this.',choices:[['Skip','skip',true]]},
 age:{title:'How <strong>old</strong> are you?',say:'How old are you?',choices:[...visitors,['Prefer not to say','skip',true]]},
 knowledge:{title:'Is <strong>art</strong> new to you?',say:'How about art? Is it pretty new to you, or do you already know your way around a painting?',hint:'There’s nothing you need to know in advance.',choices:[['I’m new to this','new'],['I know a little','some'],['I’m familiar with art','familiar'],['Skip','skip',true]]},
 access:{title:'Would you like me to <strong>describe each painting</strong> as we go?',say:descriptionInvitation,hint:'You can change this at any time.',choices:[['Yes, describe the scene','yes'],['Only when I ask','no'],['Skip','skip',true]]},
 camera:{title:'Turn on your <strong>camera</strong>?',say:'May I use your camera to recognize the painting in front of you? Or we can try a sample.',hint:'Camera preview is optional. Choose a sample below to try the conversation.',choices:[['Open camera preview','camera'],['Explore Monet · sample','monet'],['Explore Bazille · sample','bazille']]}
};
async function go(next){abortCurrent();screen=next;retryingDescription=false;paused=false;visit.mode='active';if(next==='visit')return renderVisit();const s=onboarding[next];
 setMain(`<section class="opening-question">${orb()}${next==='age'&&visit.profile.name?`<p class="greeting">Hello, ${esc(visit.profile.name)}!</p>`:''}<h1>${s.title}</h1></section>`);
 if(next==='age'){
   const actions=document.createElement('div');
   actions.className='age-actions';
   const group=document.createElement('select');
   group.setAttribute('aria-label','Choose your age group');
   group.add(new Option('Choose an age group','',true,true));
   group.options[0].disabled=true;
   for(const [label,value] of visitors)group.add(new Option(label,value));
   group.onchange=()=>receive(group.value);
   const skip=document.createElement('button');
   skip.textContent='Skip age';
   skip.className='text-button';
   skip.onclick=()=>receive('skip');
   actions.append(group,skip);
   main.append(actions);
 }
 if(next==='camera')showCameraActions();
 $('short-answer').reset();
 syncSettings();await say(s.say,true);}
function renderVisit(){setMain(`<div class="presence">${orb()}</div><h1 class="sr-only">Conversation with your guide</h1><p id="guide-copy" class="sr-only"></p><div id="transition"></div><details class="conversation-log"><summary>Read our conversation</summary><div id="log"></div></details>${location.search.includes('debug=1')?'<details><summary>Developer · visit memory</summary><pre id="debug"></pre></details>':''}`);controls.after(main.querySelector('.conversation-log'));renderLog();}
function renderLog(){if($('log'))$('log').innerHTML=visit.turns.map(t=>`<div class="chat-row ${t.role}">${t.role==='user'?'<img src="assets/visitor.png" alt="">':orb()}<p><b>${t.role==='user'?'YOU':'ARTSIDE'}</b>${esc(t.content)}</p></div>`).join('');if($('debug'))$('debug').textContent=JSON.stringify({...contextFor(visit),decisions:visit.decisions},null,2);}
async function guide(text,{listen=true,action='orientation',source='prepared'}={}){if(screen==='visit'){remember(visit,'assistant',text);visit.decisions.push({action,source,policy:'handwritten-baseline-not-RL'});visit.decisions=visit.decisions.slice(-20);$('guide-copy').textContent=text;renderLog();}await say(text,listen);}
function clipsFor(text) {
  const clips=[];
  let rest=text.trim();
  const lines=Object.keys(recordings).sort((a,b)=>b.length-a.length);
  while(rest){
    const line=lines.find(value=>rest===value||rest.startsWith(value+' '));
    if(!line)return [];
    clips.push(recordings[line]);
    rest=rest.slice(line.length).trimStart();
  }
  return clips;
}

const recordedPlayer=new Audio();
async function playClip(file,token) {
  if(token!==epoch)return;
  const player=recordedPlayer;
  player.src='assets/voice/'+file;
  audio=player;
  player.playbackRate=speed/1.15;
  await new Promise((resolve,reject)=>{
    let timer;
    let settled=false;
    const finish=(error)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      player.onended=player.onerror=player.ontimeupdate=player.onplaying=null;
      if(error)player.pause();
      error?reject(error):resolve();
    };
    const monitor=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(Error('Playback stalled')),5000);};
    speechFinish=()=>finish();
    player.onplaying=()=>status('Guide speaking','speaking');
    player.onended=()=>finish();
    player.onerror=()=>finish(Error('Playback failed'));
    player.ontimeupdate=monitor;
    monitor();
    player.play().catch(finish);
  });
}

// Use the audio context activated by Begin for both sides of a voice turn.
async function playVisitRecording(file,token){
  const context=voiceInput.context;
  if(!context || context.state==='closed')return playClip(file,token);
  await new Promise((resolve,reject)=>{
    const request=new AbortController();
    let source,done=false;
    let timer=setTimeout(()=>finish(Error('Recording could not start')),6000);
    function finish(error){
      if(done)return;
      done=true;
      clearTimeout(timer);
      request.abort();
      if(source){source.onended=null;try{source.stop();}catch{}source.disconnect();}
      speechFinish=null;
      error?reject(error):resolve();
    }
    speechFinish=()=>finish();
    (async()=>{
      const [response]=await Promise.all([
        fetch('assets/voice/'+file,{signal:request.signal}),context.resume()
      ]);
      if(!response.ok)throw Error('Recording HTTP '+response.status);
      const buffer=await context.decodeAudioData(await response.arrayBuffer());
      if(done || token!==epoch)return;
      source=context.createBufferSource();
      source.buffer=buffer;
      source.playbackRate.value=speed/1.15;
      source.connect(context.destination);
      source.onended=()=>finish();
      source.start();
      status('Guide speaking','speaking');
      clearTimeout(timer);
      timer=setTimeout(()=>finish(Error('Recording interrupted')),buffer.duration/source.playbackRate.value*1000+2500);
    })().catch(finish);
  });
}

async function speakOnDevice(text,token){for(const part of text.match(/[^.!?]+[.!?]*\s*/g)||[text]){if(token!==epoch)return;await new Promise((resolve,reject)=>{const u=new SpeechSynthesisUtterance(part);const voices=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));u.voice=voices.find(v=>/Tessa|Samantha|Natural|Premium|Enhanced/i.test(v.name))||voices[0]||null;u.lang=u.voice?.lang||'en-US';u.rate=speed;let settled=false;const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);speechFinish=null;error?reject(error):resolve();};u.onstart=()=>{if(token===epoch)status('Guide speaking','speaking');};const timer=setTimeout(()=>{finish(Error('Voice playback stopped. Tap Repeat to retry.'));speechSynthesis.cancel();},Math.max(12000,part.length*160));speechFinish=()=>finish();u.onend=()=>finish();u.onerror=e=>finish(e.error==='canceled'||e.error==='interrupted'?null:Error('Voice unavailable. Tap Repeat to retry.'));speechSynthesis.speak(u);});}}
async function say(text,listen=false){traceVoice('prompt started');abortCurrent();main.querySelector('#notice')?.remove();lastSpoken=text;const token=epoch;const clips=audioMode==='recorded'?clipsFor(text):[];status('Preparing audio…','speaking');$('voice-note').textContent=(clips.length?'Recorded voice · ':audioMode==='coral'?'Coral · ':audioMode!=='off'?'Device voice · ':'Text only · ')+(replyMode==='preview'?'Prepared preview responses':'Live guide responses');
 try{
 if(clips.length){for(const file of clips){if(token!==epoch)return;try{await playVisitRecording(file,token);}catch(error){
   if(token!==epoch)return;traceVoice(error.message);
   try{await playClip(file,token);continue;}catch(mediaError){traceVoice(mediaError.message);}
   if(token!==epoch)return;
   if(!window.speechSynthesis)throw error;
   const line=Object.keys(recordings).find(key=>recordings[key]===file);
   await speakOnDevice(line,token);
 }}}else if(audioMode==='coral'){
 controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),20000);let res;try{res=await fetch('/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,speed}),signal:controller.signal});}finally{clearTimeout(timer);}if(!res.ok)throw Error('Coral is unavailable. Choose Device voice in Settings to keep listening.');const blob=await res.blob();if(token!==epoch)return;audioURL=URL.createObjectURL(blob);audio=new Audio(audioURL);await new Promise((resolve,reject)=>{speechFinish=resolve;audio.onended=resolve;audio.onerror=()=>reject(Error('Audio could not play. Tap Repeat to try again.'));audio.play().catch(()=>reject(Error('Tap Repeat to allow audio playback.')));});
 }else if(audioMode!=='off'&&'speechSynthesis'in window){await speakOnDevice(text,token);}
 if(token!==epoch)return;
 if(listen && !paused && visit.mode!=='quiet' && audioMode!=='off' && !document.hidden && !$('settings').open && document.activeElement!==$('opening-answer') && !$('opening-answer').value.trim()){
   traceVoice('prompt ended, requesting recognition');
   voiceInput.start();
   return;
 }
 status(paused?'Paused':visit.mode==='quiet'?'Quiet looking · speak whenever you like':'Ready when you are');
 }catch(e){if(token!==epoch)return;traceVoice(e.message);status('Voice unavailable');
   note('Audio unavailable. '+text);
   const retry=document.createElement('button');
   retry.className='outline';
   retry.textContent='Retry audio';
   retry.onclick=()=>say(text,listen);
   $('notice').append(retry);}}
const voiceEvents=[];
function traceVoice(event){
  voiceEvents.push(Math.round(performance.now()/1000)+'s '+screen+' · '+event);
  if(voiceEvents.length>65)voiceEvents.shift();
  $('voice-events').textContent=voiceEvents.join('\n');
}
let recognitionRetries=0;
function askAgain(){
  const prompt=screen==='name'?'What would you like me to call you? Just your first name is fine.'
    :screen==='age'?'How old are you? You can tell me your age, or just say something like “I’m in high school.” Whatever feels right.'
    :screen==='knowledge'?'Would you say new to art, a little familiar, or very familiar?'
    :'Could you say that once more?';
  return say(prompt,true);
}
async function recoverVoice(error){
  traceVoice(error);
  $('heard').hidden=true;
  if(paused || document.hidden || $('settings').open || visit.mode==='quiet')return;
  if(['not-allowed','service-not-allowed','unsupported'].includes(error)){
    return say(error==='unsupported'?'Speech recognition is unavailable in this browser.':'Microphone or speech recognition access is blocked. Please allow it in your browser settings.');
  }
  if(['no-audio-frames','silent-input','audio-capture'].includes(error) && recognitionRetries<2){
    recognitionRetries++;
    const token=epoch;
    status('Reconnecting microphone…','ready');
    try{
      if(await voiceInput.reconnect() && token===epoch){
        traceVoice('microphone reconnected');
        return askAgain();
      }
    }catch(e){
      if(token!==epoch)return;
      traceVoice('microphone reconnect '+e.name);
      if(e.name==='NotAllowedError')return recoverVoice('not-allowed');
      return recoverVoice('audio-capture');
    }
    return;
  }
  if(++recognitionRetries>2)return say('I still cannot hear you. Please check microphone and speech recognition access for this site.');
  if(error==='no-audio-frames'||error==='silent-input')return say('Your microphone is not sending sound. I will listen again.',true);
  if(screen==='access')return repeatDescription();
  askAgain();
}
const ageGrammar=['i am','years old','skip','prefer not to say','high school','middle school','graduate student','college student','adult','older adult','one hundred','[unk]'];
const smallNumbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
ageGrammar.push(...smallNumbers);
for(const ten of 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')){
  ageGrammar.push(ten,...smallNumbers.slice(1,10).map(n=>ten+' '+n));
}
const voiceInput=new VisitMicrophone({
 grammar(){
   if(screen==='age')return JSON.stringify(ageGrammar);
   return screen==='access' && retryingDescription ? JSON.stringify(['yes','yes please','yeah','yep','sure','okay','no','no thanks','no thank you','skip','end visit','[unk]']) : undefined;},
 loading(){if($('begin'))$('begin').textContent='Loading English voice recognition (first visit: 40 MB)…';},
 starting(){traceVoice('recognizer started');status('Microphone ready · speak now','ready');},
 start(){traceVoice('audio started');status(visit.mode==='quiet'?'Quiet looking · listening if you need me':'Listening…','listening');},
 text(text){traceVoice('result received');$('heard').hidden=false;$('heard').textContent='You: '+text;},
 review(text){
   $('heard').hidden=true;
   if(screen==='camera' && videoStream)return keepScanning();
   if(screen==='age' || screen==='knowledge' || screen==='access')return acceptTranscript(text);
   if(screen==='name' && !text.includes('[unk]') && /^(?:my name is|call me|i am|i'm)\s+\S+/i.test(text))return acceptTranscript(text);
   return askAgain();
 },
 final:acceptTranscript,
 trace:traceVoice,
 empty(reason){
   if(screen==='camera' && videoStream){status('Looking for a painting');return;}
   recoverVoice(reason);
 },
 error:recoverVoice
});
function keepScanning(){
  traceVoice('continuing the current scan');
  $('heard').hidden=true;
  status('Looking for a painting');
  if(audioMode!=='off' && !paused && !document.hidden && !$('settings').open)voiceInput.start();
}
function acceptTranscript(text){
  recognitionRetries=0;
  $('heard').hidden=true;
  if(text.includes('[unk]') && (screen==='name' || screen==='age' && !spokenProfile(text).age))
    return askAgain();
  receive(text);
}
function listenNow(){if(screen==='welcome'||screen==='ended')return;if(voiceInput.session){voiceInput.finish();return;}abortCurrent();paused=false;$('pause').textContent='Pause';main.querySelector('#notice')?.remove();voiceInput.start();}
function showCameraActions(samplesOnly=false){
  const actions=document.createElement('div');
  actions.className='choices';
  for(const [label,answer] of onboarding.camera.choices){
    if(samplesOnly && answer==='camera')continue;
    const button=document.createElement('button');
    button.className=answer==='camera'?'primary':'outline';
    button.textContent=label;
    button.onclick=()=>receive(answer);
    actions.append(button);
  }
  main.append(actions);
}
async function openCamera(){
  abortCurrent();
  stopCamera();
  setMain('<div class="presence camera-preview"><p role="status">Opening camera…</p></div>');

  const token=epoch;
  status('Opening camera');
  try {
    const stream=voiceInput.takeCamera() || await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(token!==epoch){stream.getTracks().forEach(track=>track.stop());return;}
    videoStream=stream;
    const video=document.createElement('video');
    cameraVideo=video;
    video.playsInline=true;
    video.muted=true;
    video.className='camera-feed';
    video.setAttribute('aria-hidden','true');
    const viewfinder=document.createElement('div');
    viewfinder.className='viewfinder';
    viewfinder.innerHTML=orb();
    viewfinder.prepend(video);
    main.querySelector('.camera-preview').append(viewfinder);
    video.srcObject=stream;
    await video.play();
    if(stream!==videoStream)return;
    const preview=main.querySelector('.camera-preview');
    if(!preview)return;
    const hint=preview.querySelector('p');
    hint.textContent='Looking for a painting…';
    preview.append(hint);
    const track=stream.getVideoTracks()[0];
    const resume=document.createElement('button');
    resume.className='outline';resume.textContent='Restart camera';resume.hidden=true;
    resume.onclick=()=>openCamera();preview.append(resume);
    let scanHint='Looking for a painting…';
    const searchStart=performance.now();
    let offeredSample=false;
    let analyzed=0,lastHealthLog=-Infinity;
    let lastFrameTime=video.currentTime,lastAdvance=performance.now();
    function updatePreview(){
      if(stream!==videoStream)return;
      if(video.currentTime!==lastFrameTime){lastFrameTime=video.currentTime;lastAdvance=performance.now();}
      const interrupted=track.muted || track.readyState==='ended' || performance.now()-lastAdvance>3000;
      if(screen==='camera' && !offeredSample && performance.now()-searchStart>=10000){
        offeredSample=true;
        showCameraActions(true);
        if(!interrupted && !visit.cameraObservation?.work && phase!=='speaking' && !paused && !$('settings').open && $('heard').hidden){
          say('Ready to explore? Say Monet or Bazille to choose a painting. Or say camera for a preview.',true);
        }
      }
      if(screen==='camera' && performance.now()-lastHealthLog>=4000){
        lastHealthLog=performance.now();
        traceVoice('camera clock '+video.currentTime.toFixed(1)+'s · ready '+video.readyState+' · analyzed '+analyzed+' · '+(track.muted?'muted':track.readyState));
      }
      resume.hidden=!interrupted;
      viewfinder.hidden=interrupted;
      const message=interrupted?'Camera paused. Resume camera access in your browser.':scanHint;
      if(hint.textContent!==message)hint.textContent=message;
    }
    for(const event of ['mute','unmute','ended'])track.addEventListener(event,updatePreview);
    updatePreview();
    cameraHealthTimer=setInterval(updatePreview,1000);
    if(video.readyState>=2 && video.videoWidth){
      const label=document.createElement('span');
      label.className='feed-feedback';
      label.setAttribute('role','status');
      label.textContent='✓ Video feed detected';
      viewfinder.append(label);
      setTimeout(()=>label.remove(),1200);
    }
    let lastCameraLog=-Infinity;
    const stop=await watchPaintings(video,workData,(id,ms,scores)=>{
      if(stream!==videoStream || paused || document.hidden || $('settings').open || visit.mode==='quiet')return;
      analyzed++;
      visit.cameraObservation={work:id,dwellMs:Math.round(ms)};
      if(screen==='camera' && performance.now()-lastCameraLog>=2000){
        lastCameraLog=performance.now();
        traceVoice('frame '+video.videoWidth+'×'+video.videoHeight+' · '+scores.map(s=>workData[s.id].artist+' '+s.score.toFixed(2)).join(' / ')+' · dwell '+Math.round(ms)+'ms');
      }
      if(screen==='camera'){
        scanHint=id?'Hold still for a moment…':performance.now()-searchStart>5000
          ?'Fit the full painting in the frame. This demo recognizes Monet’s bridge and Bazille’s bathers.'
          :'Looking for a painting…';
      }
      if(!id || ms<1200 || (screen!=='camera' && phase==='speaking') || phase==='thinking' || (screen!=='camera' && !$('heard').hidden))return;
      if(screen==='camera' || (screen==='visit' && id!==visit.work))enterWork(id,true);
    });
    if(stream!==videoStream){stop();return;}
    stopWatching=stop;
    await say('Your camera is on. Point it toward a painting and pause for a moment.',true);
  } catch(error){
    if(token!==epoch && !videoStream)return;
    stopCamera();
    if(screen==='camera'){
      const message=error.name==='NotAllowedError'?'Camera access was blocked. Allow camera access for this site in your browser settings, then try again.':'The camera could not start. Try again or choose a sample.';
      setMain('<section><h1>Camera unavailable</h1><p role="alert">'+message+'</p></section>');
      showCameraActions();
      await say('The camera is unavailable. Say Monet or Bazille to explore a sample painting.',true);
    }
  }
}
async function enterWork(id,detected=false){
  traceVoice((detected?"camera confirmed ":"selected work ")+workData[id].artist);
  $('heard').hidden=true;
  const first=screen!=='visit';
  if(!detected)stopCamera();
  else if(cameraVideo)document.body.append(cameraVideo.parentElement);
  visit.work=id;visit.pendingWork=null;visit.mode='active';screen='visit';renderVisit();
  const w=workData[id];
  const intro=detected ? (first?'Welcome to Gallery 2700. The first painting in front of you is ':'In front of you now is ') : (first?'Welcome to Gallery 2700. Our first sample is ':'Our next sample is ');
  const title=w.title+' by '+w.artist+'.';
  const detail=id==='222214' ? (visit.profile.description?'A river and a long bridge are barely visible through blue-gray fog. The bridge crosses the middle of the picture. A small pink sun glows high on the left, and a streak of pink light lies on the water below.':({
 '8-12':'I spy a little bridge peeking out. Where do you think the rest is hiding?',
 '13-17':'Try following the bridge from the right. Where does its outline fade?',
 college:'Which catches your eye first, the bridge or the sun?',
 '18+':'Take a moment with the river. What caught your eye first?',
 older:'The river fills the lower part of the painting. The bridge crosses the middle. Would you like to start there?'

  }[visit.profile.age]||'Where does the bridge start to disappear?')) : (visit.profile.description?'Several men gather around a pool among trees. On the left, a man leans against a tree. At the bottom, a swimmer faces away with his arms raised. On the right, a man on the bank holds the hand of another who is climbing out.':'What catches your attention along the bank?');
  await guide(intro+title+(visit.lookFirst && !visit.profile.description?' Take your time.': ' '+detail));
}
async function receive(raw){const text=String(raw).trim().slice(0,1400);if(!text||screen==='ended')return;abortCurrent();$('heard').hidden=true;main.querySelector('#notice')?.remove();$('pause').textContent='Pause';paused=false;const t=text.toLowerCase();
 if(/^(end( the)? visit|end conversation|finish|goodbye|stop everything)[.! ]*$/.test(t))return endVisit();
 if(/^(repeat|say that again|repeat that)[.! ]*$/.test(t))return say(lastSpoken,true);
 if(/^(settings|preferences|open settings)[.! ]*$/.test(t))return openSettings();
 if(screen==='visit' && /^(restart|open|start|turn on) (the |my )?camera[.! ]*$/.test(t)){screen='camera';return openCamera();}
 if(screen==='access'){
   const independent=/on my own|by myself|myself|my own eyes|just (?:want to )?look|look first|自己看/.test(t);
   const decline=independent || /\b(no|nope|nah|skip|later|only when|only if|not now|not really|rather not|without|don.t need|don.t want|don.t describe)\b/.test(t);
   if(/\b(not sure|maybe|undecided)\b/.test(t))return repeatDescription();
   if(!decline && !/\b(yes|yeah|yep|yup|okay|ok|sure|please|describe|descriptions?|helpful|love that|sounds good|would help)\b/.test(t))return repeatDescription();
   visit.profile.description=!decline;
   visit.lookFirst=independent;
   screen='camera';
   syncSettings();
   return openCamera();
 }
 if(/^(pause|stop|be quiet)|\b(quiet|just look|look for a minute)\b/.test(t)){visit.mode='quiet';remember(visit,'user',text);if(screen==='visit')return guide('Of course. I’ll be here when you’re ready.',{action:'wait'});return say('Of course. Tap Speak when you’re ready.',false);}
 if(screen==='name'){visit.profile.name=/^skip/i.test(t)?'':text.replace(/^(my name is|i am|i'm|call me)\s+/i,'').slice(0,40);return go('age');}
 if(screen==='age'){
   const answer=spokenProfile(text);
   const selected=visitors.find(([,value])=>value===text);
   const age=selected?.[1]||answer.age;
   if(!age&&!/skip|prefer|rather not/.test(t))return say('You can say your age in years, or say skip.',true);
   visit.profile.age=age||'unspecified';
   if(answer.knowledge){visit.profile.knowledge=answer.knowledge;return go('access');}
   return go('knowledge');
 }
 if(screen==='knowledge'){
   const knowledge=spokenProfile(text).knowledge;
   if(!knowledge&&!/skip/.test(t))return say('Would you say new to art, a little familiar, or very familiar?',true);
   visit.profile.knowledge=knowledge||'new';return go('access');
 }
 if(screen==='camera'){
   if(/bazille|bathers/.test(t))return enterWork('230640');
   if(/monet|sample|skip|without|rather not|no thanks|^no\b/.test(t))return enterWork('222214');
   if(videoStream)return keepScanning();
   if(/camera|yes|sure|okay|go ahead|turn it on/.test(t))return openCamera();
   return say('We can use the camera, or explore a sample painting. Which would you prefer?',true);
 }
 if(screen!=='visit')return;
 remember(visit,'user',text);visit.mode='active';renderLog();
 if(visit.pendingWork){if(/^(yes|sure|okay|ok|let.s|go ahead)/.test(t))return enterWork(visit.pendingWork);if(/^(no|stay|actually|not now)/.test(t)){visit.pendingWork=null;$('transition').replaceChildren();return guide('We can stay with this work.',{action:'wait'});}visit.pendingWork=null;$('transition').replaceChildren();}
 if(/slower|faster/.test(t)){speed=Math.max(.85,Math.min(1.5,speed+(/slower/.test(t)?-.1:.1)));syncSettings();return guide(/slower/.test(t)?'I’ll slow down.':'I’ll speak a little faster.',{action:'adapt_pace'});}
 const pref=applyPreference(visit,text);if(pref){syncSettings();if(visit.profile.description&&/describ/.test(t)){const d=previewDecision(visit,'describe');return guide(d.reply,d);}return guide(pref,{action:'adapt_preference'});}
 if(replyMode==='preview'){const decision=previewDecision(visit,text);return guide(decision.reply,decision);}
 status('Thinking…','thinking');const token=epoch;controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),25000);
 try{const r=await fetch('/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({work:visit.work,turns:visit.turns.slice(-10),memory:contextFor(visit),stream:false}),signal:controller.signal});if(!r.ok)throw Error();const data=await r.json();if(token!==epoch)return;clearTimeout(timer);await guide(data.reply,{action:'live_response',source:'local_model_with_curated_records'});}catch{if(token!==epoch)return;status('Guide connection unavailable');note('The live guide did not respond. You can retry or choose Preview conversation in Settings.');}finally{clearTimeout(timer);}}
function endVisit(){voiceInput.close();voiceEvents.length=0;$('voice-events').textContent='';abortCurrent();stopCamera();visit=createVisit();screen='ended';controls.hidden=true;$('quick-talk').hidden=true;paused=false;setMain('<h1>Keep your<br>curiosity.</h1><p class="muted">Your visit has ended.<br>Your conversation and preferences have been cleared.</p><div class="hero-actions"><button class="primary" id="restart">Start a new visit</button></div>');$('restart').onclick=showWelcome;say('Your visit has ended. Your conversation and preferences have been cleared. Thank you for exploring with me.');}
function syncSettings(){for(const key of ['age','knowledge','depth'])$(key).value=visit.profile[key];$('description').value=String(visit.profile.description);$('speed').value=speed;$('speed-value').value=speed.toFixed(2)+'×';$('audio-mode').value=audioMode;$('reply-mode').value=replyMode;}
let settingsAction=null;
function openSettings(){document.querySelector('#settings .utility').hidden=controls.hidden;settingsWasPaused=paused;abortCurrent();paused=true;syncSettings();$('settings').showModal();status('Settings');}
$('settings-open').onclick=openSettings;$('settings-close').onclick=()=>{$('settings').close();};$('settings').onclose=()=>{paused=settingsWasPaused;status(paused?'Paused':'Ready when you are');if(screen==='visit')renderLog();if(settingsAction){const action=settingsAction;settingsAction=null;action();}};
for(const key of ['age','knowledge','depth'])$(key).onchange=e=>{visit.profile[key]=e.target.value;};$('description').onchange=e=>visit.profile.description=e.target.value==='true';$('speed').oninput=e=>{speed=Number(e.target.value);$('speed-value').value=speed.toFixed(2)+'×';};$('audio-mode').onchange=e=>{audioMode=e.target.value;};$('reply-mode').onchange=e=>{replyMode=e.target.value;if(screen==='visit'){const copy=$('guide-copy').textContent;renderVisit();$('guide-copy').textContent=copy;}};$('text-size').onchange=e=>document.body.dataset.large=String(e.target.value==='larger');$('clear-memory').onclick=()=>{$('settings').close();endVisit();};
$('opening-answer').onfocus = () => {
  if (voiceInput.session) {
    voiceInput.cancel();
    $('heard').hidden=true;
    status('Type your answer');
  }
};
$('short-answer').onsubmit = event => {
  event.preventDefault();
  const input = $('opening-answer');
  const answer = input.value.trim();
  if ((!onboarding[screen] && screen!=='visit') || !answer) return;
  $('short-answer').classList.remove('review-answer');
  input.blur();
  input.value = '';
  receive(answer);
};
$('quick-talk').onclick=listenNow;$('talk').onclick=listenNow;$('repeat').onclick=()=>say(lastSpoken,true);$('pause').onclick=()=>{abortCurrent();paused=!paused;$('pause').textContent=paused?'Resume':'Pause';status(paused?'Paused · microphone off':'Ready when you are');};$('end').onclick=endVisit;
for(const id of ['repeat','pause','end']){
  const button=$(id), action=button.onclick;
  button.onclick=()=>{settingsAction=action;$('settings').close();};
}
let interruptedOpening=null;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(['name','age','knowledge','access'].includes(screen) && !paused && !$('settings').open)
      interruptedOpening={screen,prompt:lastSpoken};
    abortCurrent();
    voiceInput.stream?.getAudioTracks().forEach(track=>track.enabled=false);
    stopCamera();paused=true;
    if(screen!=='welcome'&&screen!=='ended'){status('Paused');$('pause').textContent='Resume';}
    return;
  }
  const opening=interruptedOpening;
  interruptedOpening=null;
  if(opening?.screen===screen && voiceInput.model && !$('settings').open){
    paused=false;$('pause').textContent='Pause';
    say(opening.prompt,true);
  }else if(screen==='camera' && !videoStream && main.querySelector('.camera-preview')){
    setMain('<section><h1>Camera paused</h1></section>');showCameraActions();
  }
});
window.addEventListener('pagehide',()=>{voiceInput.close();abortCurrent();stopCamera();});
showWelcome();
for(const id of ['audio-mode','reply-mode'])for(const o of $(id).options)if(o.value==='coral'||o.value==='live')o.disabled=true;
if(location.hostname==='127.0.0.1'||location.hostname==='localhost')fetch('/mobile/health').then(r=>r.ok?r.json():null).then(h=>{if(h){$('reply-mode').querySelector('[value=live]').disabled=false;if(h.coralConfigured){$('audio-mode').querySelector('[value=coral]').disabled=false;if(screen==='welcome')audioMode='coral';}}}).catch(()=>{});
