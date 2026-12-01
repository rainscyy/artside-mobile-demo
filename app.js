import {recordings} from './recordings.mjs';
import {createVisit,remember,contextFor,applyPreference,previewDecision,visitors,spokenProfile,bridgeReply} from './memory.mjs';
import {VoiceInput} from './voice.mjs';
const $=id=>document.getElementById(id),main=$('main'),controls=$('controls');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const workData={'222214':{artist:'Claude Monet',title:'Charing Cross Bridge: Fog on the Thames',date:'1903',image:'monet.jpg'},'230640':{artist:'Frédéric Bazille',title:'Summer Scene (Bathers)',date:'1869–1870',image:'bazille.jpg'}};
let visit=createVisit(),screen='welcome',lastSpoken='',phase='ready',epoch=0,speechFinish=null,audio=null,audioURL=null,controller=null,videoStream=null,paused=false,autoListen=true,settingsWasPaused=false;
let speed=1.15,audioMode='recorded',replyMode='preview';
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function status(label,p='ready'){phase=p;document.body.dataset.phase=p;const mic=$('quick-talk');mic.title=p==='listening'?'Finish speaking':p==='speaking'||p==='thinking'?'Interrupt guide and speak':'Start microphone';mic.setAttribute('aria-label',mic.title);$('status').textContent=label;$('talk').querySelector('span').textContent=p==='listening'?'Finish speaking':p==='speaking'||p==='thinking'?'Interrupt & speak':'Speak';}
function abortCurrent(){epoch++;controller?.abort();controller=null;voiceInput.cancel();speechFinish?.();speechFinish=null;window.speechSynthesis?.cancel();if(audio){audio.pause();audio=null;}if(audioURL){URL.revokeObjectURL(audioURL);audioURL=null;}}
function stopCamera(){videoStream?.getTracks().forEach(t=>t.stop());videoStream=null;}
function note(text){let n=$('notice');if(!n){n=document.createElement('p');n.id='notice';n.className='error';n.setAttribute('role','alert');main.append(n);}n.textContent=text;}
function setMain(html){document.body.dataset.screen=screen;document.querySelector('.app > .conversation-log')?.remove();main.innerHTML=html;main.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
function choices(items){return `<div class="choices">${items.map(([label,value,secondary])=>`<button class="${secondary?'outline secondary-choice':'outline'}" data-answer="${esc(value)}">${esc(label)}</button>`).join('')}</div>`;}
function bindChoices(){main.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>receive(b.dataset.answer));}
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
  $('begin').onclick=()=>{controls.hidden=false;$('quick-talk').hidden=false;go('name');};
}
const descriptionInvitation = 'I can guide you by voice and describe what’s in each artwork, so you can explore without looking at the screen. Would you like that today?';
const onboarding={
 name:{title:'What’s your name?',say:'Hi there. What should I call you?',hint:'A first name is enough. You can skip this.',choices:[['Skip','skip',true]]},
 age:{title:'How old are you?',say:'How old are you? You can tell me your age, or just say something like “I’m in high school.” Whatever feels right.',choices:[...visitors,['Prefer not to say','skip',true]]},
 knowledge:{title:'Is art new to you?',say:'How about art? Is it pretty new to you, or do you already know your way around a painting?',hint:'There’s nothing you need to know in advance.',choices:[['I’m new to this','new'],['I know a little','some'],['I’m familiar with art','familiar'],['Skip','skip',true]]},
 access:{title:'Audio description today?',say:descriptionInvitation,hint:'You can change this at any time.',choices:[['Yes, describe the scene','yes'],['Only when I ask','no'],['Skip','skip',true]]},
 camera:{title:'Let’s meet an artwork.',say:'Ready to explore? Say Monet or Bazille to choose a painting. Or say camera for a preview.',hint:'Camera preview is optional. Choose a sample below to try the conversation.',choices:[['Open camera preview','camera'],['Explore Monet · sample','monet'],['Explore Bazille · sample','bazille']]}
};
async function go(next){abortCurrent();screen=next;paused=false;visit.mode='active';if(next==='visit')return renderVisit();const s=onboarding[next],stage={name:'pencil',age:'board',knowledge:'palette',access:'lens',camera:'lens'}[next];setMain(`<div class="stage-symbols">${orb()}<span>${mark(stage)}</span></div>${next==='age'&&visit.profile.name?`<p class="greeting">Hello, ${esc(visit.profile.name)}!</p>`:''}<h1>${s.title}</h1>${next==='age' ? '<details><summary>Choose a group</summary>'+choices(s.choices)+'</details>' : choices(s.choices)}`);bindChoices();syncSettings();await say(s.say,true);}
function renderVisit(){const w=workData[visit.work];setMain(`<div class="work-strip"><img src="assets/${w.image}" alt="${esc(w.title)}"><div><p>${esc(w.title)}</p><span>${w.artist} · ${w.date}</span></div></div>${orb()}<h1 class="sr-only">Conversation with your guide</h1><p id="guide-copy" class="guide-copy">What catches your attention?</p><a class="source" href="https://harvardartmuseums.org/collections/object/${visit.work}" target="_blank" rel="noopener">Museum record ↗</a><div id="transition"></div><details class="conversation-log" open><summary>Read our conversation</summary><div id="log"></div></details>${location.search.includes('debug=1')?'<details><summary>Developer · visit memory</summary><pre id="debug"></pre></details>':''}`);controls.after(main.querySelector('.conversation-log'));renderLog();}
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

async function playClip(file,token) {
  if(token!==epoch)return;
  const player=new Audio('assets/voice/'+file);
  audio=player;
  player.playbackRate=speed/1.15;
  await new Promise((resolve,reject)=>{
    speechFinish=resolve;
    player.onended=resolve;
    player.onerror=()=>reject(Error('Audio could not play. Tap Repeat to retry.'));
    player.play().catch(reject);
  });
}

async function say(text,listen=false){abortCurrent();lastSpoken=text;const token=epoch;const clips=audioMode==='recorded'?clipsFor(text):[];status('Guide speaking','speaking');$('voice-note').textContent=(clips.length?'AI voice · Ava · ':audioMode==='coral'?'Coral · ':audioMode!=='off'?'Device voice · ':'Text only · ')+(replyMode==='preview'?'Prepared preview responses':'Live guide responses');
 try{
 if(clips.length){for(const file of clips){if(token!==epoch)return;await playClip(file,token);}}else if(audioMode==='coral'){
 controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),20000);let res;try{res=await fetch('/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,speed}),signal:controller.signal});}finally{clearTimeout(timer);}if(!res.ok)throw Error('Coral is unavailable. Choose Device voice in Settings to keep listening.');const blob=await res.blob();if(token!==epoch)return;audioURL=URL.createObjectURL(blob);audio=new Audio(audioURL);await new Promise((resolve,reject)=>{speechFinish=resolve;audio.onended=resolve;audio.onerror=()=>reject(Error('Audio could not play. Tap Repeat to try again.'));audio.play().catch(()=>reject(Error('Tap Repeat to allow audio playback.')));});
 }else if(audioMode!=='off'&&'speechSynthesis'in window){for(const part of text.match(/[^.!?]+[.!?]*\s*/g)||[text]){if(token!==epoch)return;await new Promise((resolve,reject)=>{const u=new SpeechSynthesisUtterance(part);const voices=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang));u.voice=voices.find(v=>/Tessa|Samantha|Natural|Premium|Enhanced/i.test(v.name))||voices[0]||null;u.lang=u.voice?.lang||'en-US';u.rate=speed;let settled=false;const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);speechFinish=null;error?reject(error):resolve();};const timer=setTimeout(()=>{speechSynthesis.cancel();finish(Error('Voice playback stopped. Tap Repeat to retry.'));},Math.max(12000,part.length*160));speechFinish=()=>finish();u.onend=()=>finish();u.onerror=e=>finish(e.error==='canceled'||e.error==='interrupted'?null:Error('Voice unavailable. You can keep using the text controls.'));speechSynthesis.speak(u);});}}
 if(token!==epoch)return;status(paused?'Paused':visit.mode==='quiet'?'Quiet looking · speak whenever you like':'Ready when you are');if(listen&&autoListen&&!paused&&audioMode!=='off'&&SR&&!$('typing').open&&!$('settings').open)listenNow();
 }catch(e){if(token!==epoch)return;status('Voice unavailable');note(e.message||'Voice unavailable. Use Type instead.');}}
const voiceInput=new VoiceInput(SR,{
 start(){status(visit.mode==='quiet'?'Quiet looking · listening if you need me':'Listening…','listening');},
 text(text){$('heard').hidden=false;$('heard').textContent='You: '+text;},
 final(text){$('heard').hidden=true;receive(text);},
 empty(){status('Ready');$('heard').hidden=true;},
 error(error){
   $('heard').hidden=true;
   if(error==='no-speech'){status('Ready');return;}
   const blocked=['not-allowed','service-not-allowed','unsupported'].includes(error);
   status(error==='unsupported'?'Type to reply':blocked?'Microphone blocked':'Try the mic again');
   $('typing').open=blocked;
 }
});
function listenNow(){if(screen==='welcome'||screen==='ended')return;if(voiceInput.session){voiceInput.finish();return;}abortCurrent();paused=false;$('pause').textContent='Pause';$('typing').open=false;main.querySelector('#notice')?.remove();voiceInput.start();}
async function openCamera(){abortCurrent();const token=epoch;status('Opening camera');try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera needs HTTPS or localhost. You can still choose a sample.');const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(token!==epoch){stream.getTracks().forEach(t=>t.stop());return;}stopCamera();videoStream=stream;main.querySelector('video')?.remove();const video=document.createElement('video');video.className='camera';video.autoplay=true;video.muted=true;video.playsInline=true;video.setAttribute('aria-label','Live camera preview; artwork recognition is not connected');video.srcObject=stream;main.querySelector('.choices').before(video);await video.play();status('Camera on · preview only');await say('Your camera preview is on. This preview does not identify artwork yet. Say Monet or Bazille to choose a sample.',true);}catch(e){status('Camera unavailable');note(e.message||'Camera access was not allowed. Choose a sample to continue.');await say('The camera could not open. You can still say Monet or Bazille to explore a sample.',true);}}
async function enterWork(id){const switching=screen==='visit'&&id!==visit.work;stopCamera();visit.work=id;visit.pendingWork=null;visit.mode='active';screen='visit';renderVisit();if(switching)main.querySelector('.petal-guide')?.classList.add('walking');const text=id==='222214'?(visit.profile.description?'Welcome to Gallery 2700. We’re exploring a sample: Monet’s Charing Cross Bridge, Fog on the Thames. A wide river fills the foreground. A bridge stretches across the middle, softened by blue, green and pink tones. A small warm sun appears toward the upper left.':'Welcome to Gallery 2700. Let’s explore Monet’s Charing Cross Bridge, Fog on the Thames. '+({
 '8-12':'I spy a little bridge peeking out. Where do you think the rest is hiding?',
 '13-17':'Try following the bridge from the right. Where does its outline fade?',
 college:'Which catches your eye first, the bridge or the sun?',
 '18+':'Take a moment with the river. What caught your eye first?',
 older:'The river fills the lower part of the painting. The bridge crosses the middle. Would you like to start there?'
 }[visit.profile.age]||'Look where the bridge meets the fog. What happens to its outline?')):visit.profile.description?'Here is Bazille’s Summer Scene, Bathers. People gather beside the water in a sunny green landscape. Some stand while others rest.': 'Here is our sample of Bazille’s Summer Scene, Bathers. Figures gather in a sunlit landscape. Compared with Monet’s fog, what feels different about the way you can see the people?';await guide(text);}
async function receive(raw){const text=String(raw).trim().slice(0,1400);if(!text||screen==='ended')return;abortCurrent();$('heard').hidden=true;main.querySelector('#notice')?.remove();$('pause').textContent='Pause';paused=false;const t=text.toLowerCase();
 if(/^(end( the)? visit|end conversation|finish|goodbye|stop everything)[.! ]*$/.test(t))return endVisit();
 if(/^(repeat|say that again|repeat that)[.! ]*$/.test(t))return say(lastSpoken,true);
 if(/^(settings|preferences|open settings)[.! ]*$/.test(t))return openSettings();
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
 if(screen==='access'){if(!/yes|no|skip|please|only/.test(t))return say(descriptionInvitation+' Say yes, no, or skip.',true);visit.profile.description=/yes|please/.test(t)&&!/no|only/.test(t);return go('camera');}
 if(screen==='camera'){if(/camera/.test(t))return openCamera();if(/monet|skip/.test(t))return enterWork('222214');if(/bazille|bathers/.test(t))return enterWork('230640');return say('Say camera, Monet, or Bazille. You can also tap a choice.',true);}
 if(screen!=='visit')return;
 remember(visit,'user',text);visit.mode='active';renderLog();
 if(visit.pendingWork){if(/^(yes|sure|okay|ok|let.s|go ahead)/.test(t))return enterWork(visit.pendingWork);if(/^(no|stay|actually|not now)/.test(t)){visit.pendingWork=null;$('transition').replaceChildren();return guide('We can stay with this work.',{action:'wait'});}visit.pendingWork=null;$('transition').replaceChildren();}
 if(/slower|faster/.test(t)){speed=Math.max(.85,Math.min(1.5,speed+(/slower/.test(t)?-.1:.1)));syncSettings();return guide(/slower/.test(t)?'I’ll slow down.':'I’ll speak a little faster.',{action:'adapt_pace'});}
 const pref=applyPreference(visit,text);if(pref){syncSettings();if(visit.profile.description&&/describ/.test(t)){const d=previewDecision(visit,'describe');return guide(d.reply,d);}return guide(pref,{action:'adapt_preference'});}
 if(replyMode==='preview'){const decision=previewDecision(visit,text);if(visit.pendingWork){$('transition').innerHTML=choices([['Yes, explore it','yes'],['Stay here','stay']]);bindChoices();}return guide(decision.reply,decision);}
 status('Thinking…','thinking');const token=epoch;controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),25000);
 try{const r=await fetch('/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({work:visit.work,turns:visit.turns.slice(-10),memory:contextFor(visit),stream:false}),signal:controller.signal});if(!r.ok)throw Error();const data=await r.json();if(token!==epoch)return;clearTimeout(timer);await guide(data.reply,{action:'live_response',source:'local_model_with_curated_records'});}catch{if(token!==epoch)return;status('Guide connection unavailable');note('The live guide did not respond. You can retry or choose Preview conversation in Settings.');}finally{clearTimeout(timer);}}
function endVisit(){abortCurrent();stopCamera();visit=createVisit();screen='ended';controls.hidden=true;$('quick-talk').hidden=true;paused=false;setMain('<h1>Keep your<br>curiosity.</h1><p class="muted">Your visit has ended.<br>Your conversation and preferences have been cleared.</p><div class="hero-actions"><button class="primary" id="restart">Start a new visit</button></div>');$('restart').onclick=showWelcome;say('Your visit has ended. Your conversation and preferences have been cleared. Thank you for exploring with me.');}
function syncSettings(){for(const key of ['age','knowledge','depth'])$(key).value=visit.profile[key];$('description').value=String(visit.profile.description);$('speed').value=speed;$('speed-value').value=speed.toFixed(2)+'×';$('audio-mode').value=audioMode;$('reply-mode').value=replyMode;}
let settingsAction=null;
function openSettings(){document.querySelector('#settings .utility').hidden=controls.hidden;settingsWasPaused=paused;abortCurrent();paused=true;syncSettings();$('settings').showModal();status('Settings');}
$('settings-open').onclick=openSettings;$('settings-close').onclick=()=>{$('settings').close();};$('settings').onclose=()=>{paused=settingsWasPaused;status(paused?'Paused':'Ready when you are');if(screen==='visit')renderLog();if(settingsAction){const action=settingsAction;settingsAction=null;action();}};
for(const key of ['age','knowledge','depth'])$(key).onchange=e=>{visit.profile[key]=e.target.value;};$('description').onchange=e=>visit.profile.description=e.target.value==='true';$('speed').oninput=e=>{speed=Number(e.target.value);$('speed-value').value=speed.toFixed(2)+'×';};$('audio-mode').onchange=e=>{audioMode=e.target.value;};$('reply-mode').onchange=e=>{replyMode=e.target.value;if(screen==='visit'){const copy=$('guide-copy').textContent;renderVisit();$('guide-copy').textContent=copy;}};$('text-size').onchange=e=>document.body.dataset.large=String(e.target.value==='larger');$('clear-memory').onclick=()=>{$('settings').close();endVisit();};
$('quick-talk').onclick=listenNow;$('talk').onclick=listenNow;$('repeat').onclick=()=>say(lastSpoken,true);$('pause').onclick=()=>{abortCurrent();paused=!paused;$('pause').textContent=paused?'Resume':'Pause';status(paused?'Paused · microphone off':'Ready when you are');if(!paused)listenNow();};$('end').onclick=endVisit;
$('typing').addEventListener('toggle',()=>{if($('typing').open){voiceInput.cancel();if(phase==='listening')status('Type your answer below');}});
$('message').addEventListener('focus',()=>{abortCurrent();status('Type your answer below');});
$('message').addEventListener('input',()=>{voiceInput.cancel();});
$('message').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('text-form').requestSubmit();}});
for(const id of ['repeat','pause','end']){
  const button=$(id), action=button.onclick;
  button.onclick=()=>{settingsAction=action;$('settings').close();};
}
$('text-form').onsubmit=e=>{e.preventDefault();const text=$('message').value;$('message').value='';receive(text);};
main.addEventListener('click',e=>{if(e.target.closest('[data-answer]'))$('pause').textContent='Pause';});
document.addEventListener('visibilitychange',()=>{if(document.hidden){abortCurrent();stopCamera();paused=true;if(screen!=='welcome'&&screen!=='ended'){status('Paused');$('pause').textContent='Resume';}}});window.addEventListener('pagehide',()=>{abortCurrent();stopCamera();});
showWelcome();
for(const id of ['audio-mode','reply-mode'])for(const o of $(id).options)if(o.value==='coral'||o.value==='live')o.disabled=true;
if(location.hostname==='127.0.0.1'||location.hostname==='localhost')fetch('/mobile/health').then(r=>r.ok?r.json():null).then(h=>{if(h){$('reply-mode').querySelector('[value=live]').disabled=false;if(h.coralConfigured){$('audio-mode').querySelector('[value=coral]').disabled=false;if(screen==='welcome')audioMode='coral';}}}).catch(()=>{});
