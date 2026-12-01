// Session-only memory. No database, browser persistence, raw video or audio storage.
export function createVisit(){return {version:1,profile:{name:'',age:'unspecified',knowledge:'new',depth:'brief',description:false},work:'222214',mode:'active',pendingWork:null,turns:[],observations:[],unresolved:[],decisions:[]};}
export function remember(visit,role,text){visit.turns.push({role,content:text});visit.turns=visit.turns.slice(-20);if(role==='user'){visit.observations.push({work:visit.work,quote:text,source:'visitor',at:new Date().toISOString()});visit.observations=visit.observations.slice(-12);}}
export function contextFor(visit){return {profile:{...visit.profile},mode:visit.mode,observations:visit.observations.slice(-6),unresolved:visit.unresolved.slice(-4)};}
export function applyPreference(visit,text){const t=text.toLowerCase();if(/\b(shorter|brief|keep it short|less detail)\b/.test(t)){visit.profile.depth='brief';return 'I’ll keep it brief.';}if(/\b(go deeper|more detail|more detailed|in depth)\b/.test(t)){visit.profile.depth='deep';return 'I’ll add more detail, one idea at a time.';}if(/\b(describe the whole|whole scene first|audio description)\b/.test(t)){visit.profile.description=true;return 'I’ll describe the whole scene first.';}return '';}
export function previewDecision(visit,text){
 const t=text.toLowerCase(),child=visit.profile.age==='8-12',deep=visit.profile.depth==='deep'||visit.profile.knowledge==='familiar';
 if(child && visit.work==='222214' && /hid(?:e|es|ing).*sun/.test(t))return {action:'invite_observation',reply:'Oh, and the sun’s still looking! There’s a little orange shimmer down on the water. Maybe it’s looking there.',source:'reference_image_interpretation'};
 if(/\b(next (painting|artwork)|another (painting|artwork)|something else|people.*easier|move on)\b/.test(t)){visit.pendingWork=visit.work==='222214'?'230640':'222214';return {action:'offer_choice',reply:visit.work==='222214'?'You’ve been exploring Monet’s misty river. We could compare it with Bazille’s Summer Scene (Bathers), where figures appear in a sunlit landscape. Would you like to explore that next?':'We could compare these figures with Monet’s bridge disappearing into fog. Would you like to explore that next?',source:'curated_records'};}
 if(/\b(don.t know|not sure|confused|don.t understand)\b/.test(t))return {action:'describe',reply:visit.work==='222214'?'There’s no right answer to guess. A bridge crosses the middle of the scene, and some parts blend into the fog. We can stay with this detail or describe the whole scene.':'There’s no right answer to guess. People are gathered in a sunlit landscape. We can start with the overall scene or follow one figure.',source:'reference_image'};
 if(/\b(describ|low vision|can.t see)/.test(t))return {action:'describe',reply:visit.work==='222214'?'A river and a long bridge are barely visible through blue-gray fog. The bridge crosses the middle of the picture. A small pink sun glows high on the left, and a streak of pink light lies on the water below.':'Several men gather around a pool among trees. On the left, a man leans against a tree. At the bottom, a swimmer faces away with his arms raised. On the right, a man on the bank holds the hand of another who is climbing out.',source:'reference_image'};
 if(/\b(pigments?|chemicals?|cobalt)\b/.test(t)){visit.unresolved=[...new Set([...visit.unresolved,'Specific pigments in Harvard Monet not verified'])];return {action:'answer',reply:'The blue color alone cannot tell us which pigment Monet used. We have a technical report on a different Charing Cross Bridge painting in Chicago, but that does not establish the pigments in this Harvard work.',source:'technical_context_other_work'};}
 if(/\b(conserv|restor|cleaning|varnish)/.test(t))return {action:'add_context',reply:'Harvard has a video showing a conservator discussing varnish removal from Monet’s canvases. It gives us a way to explore how paintings are cared for. I don’t have a treatment record confirming what was done to this particular painting.',source:'curated_resource'};
 if(/\b(when|date|year|who painted)\b/.test(t))return {action:'answer',reply:visit.work==='222214'?'This is Charing Cross Bridge: Fog on the Thames, by Claude Monet, dated 1903.':'This is Summer Scene (Bathers), by Frédéric Bazille, dated 1869 to 1870.',source:'curated_records'};
 if(/\b(why|blurry|unfinished|outline|bridge|fog|solid|edge)\b/.test(t)&&visit.work==='222214')return {action:'answer',reply:bridgeReply(visit.profile),source:'reference_image_interpretation'};
 if(/\b(sun|pink|orange|warm|colors?)\b/.test(t)&&visit.work==='222214')return {action:'invite_observation',reply:child?'That little warm-colored sun stands out against the cooler colors. Can you find its reflection in the water?':'That warm patch stands out against the cooler blue and green tones. Following its reflection gives us another way through the painting.',source:'reference_image_interpretation'};
 if(/\b(again|same view|hotel|window|story|history)\b/.test(t)&&visit.work==='222214')return {action:'add_context',reply:'Monet returned to the same room at London’s Savoy Hotel during three visits between 1899 and 1901. He painted views of the Thames from his window. Returning to one view let changing light and atmosphere become part of the subject.',source:'curated_records'};
 return {action:'offer_choice',reply:'This preview has prepared responses about the scene, light and color, history, pigments, and conservation. We can explore one of those, or you can switch to the connected live guide in Settings.',source:'preview_boundary'};
}

export const visitors = [
  ['Child','8-12'], ['Middle or high school student','13-17'], ['College student','college'],
  ['Graduate student','grad'], ['Adult','18+'], ['Older adult','older'], ['Something else','other']
];

export function spokenProfile(raw) {
  const text = raw.toLowerCase().replace(/[’']/g, "'").replace(/-/g,' ');
  const units = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const numberText = text.replace(new RegExp('\\b('+tens.join('|')+')(?: ('+units.slice(1,10).join('|')+'))?\\b','g'),
    (_,ten,unit)=>String((tens.indexOf(ten)+2)*10+(unit?units.indexOf(unit):0)))
    .replace(new RegExp('\\b('+units.join('|')+')\\b','g'),word=>String(units.indexOf(word)));
  const match = numberText.match(/\b\d{1,3}\b/);
  const n = match ? Number(match[0]) : null;
  const groups = [
    ['grad', /\b(grad(?:uate)? (?:school|student)|postgrad|master'?s|ph\.?d\.?|doctoral)/],
    ['13-17', /\b(middle school|junior high|high school|secondary school|teen)/],
    ['college', /\b(college|university|undergrad)/],
    ['8-12', /\b(child|kid|elementary|primary school)/],
    ['older', /\b(older adult|senior|retired)/],
    ['18+', /\b(adult|middle aged)/],
    ['other', /\b(other|something else|none of these)/]
  ];
  const identified = groups.find(([,pattern])=>pattern.test(text));
  const age = identified?.[0] ?? (n===null||n<1||n>120 ? null : n<13?'8-12':n<18?'13-17':n<65?'18+':'older');
  let knowledge=null;
  if (/not (?:very |that )?familiar|unfamiliar|beginner|new to|know (?:very )?little(?! bit)|don't know much|no experience|^new$/.test(text)) knowledge='new';
  else if (/a (?:little|bit)|\blittle bit\b|\bsome\b/.test(text)) knowledge='some';
  else if (/familiar|expert|art history|know (?:a lot|art well)|study art|studied art/.test(text)) knowledge='familiar';
  return {age,knowledge};
}

const bridgeLines = {
  '8-12': 'The fog’s playing hide-and-seek with the bridge. See that little bit peeking out? The rest is almost the same blue as the mist.',
  '13-17': 'Look halfway across the bridge. The blue of the bridge gets so close to the blue of the fog that you lose the edge. Painters call that low contrast.',
  grad: 'Follow the bridge until its edge fades. Where the colors meet, can you tell which marks belong to the bridge and which belong to the fog?',
  college: 'The bridge almost disappears, yet the little orange sun is easy to pick out. Compare the color on either side of the sun with the color on either side of the bridge.',
  '18+': 'Think of a skyline on a misty morning. You can recognize the silhouette even when individual buildings fade. Here, the bridge and the fog share much the same blue.',
  older: 'The bridge runs across the middle of the painting. On the right, you can see its dark edge. Toward the middle, the blue of the bridge blends into the blue of the fog.',
  unspecified: 'The bridge and the fog are close in color. Where their blues meet, the edge is hard to see.'
};
export function bridgeReply(profile) {
  const base=bridgeLines[profile.age] || bridgeLines.unspecified;
  if(profile.knowledge==='familiar'||profile.depth==='deep')return base+' Compare the edges: Monet lets the boundary disappear in one place and reappear a little farther along.';
  if(profile.knowledge==='some')return base+' Notice where a darker stroke brings the outline back.';
  return base;
}
