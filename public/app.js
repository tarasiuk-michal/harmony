// ═══════════════════════════════════════════════════
// AUDIO
// ═══════════════════════════════════════════════════
const actx = new (window.AudioContext || window.webkitAudioContext)();
const convolver = actx.createConvolver();
(()=>{
  const sr=actx.sampleRate,len=sr*2.5,buf=actx.createBuffer(2,len,sr);
  for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2);}
  convolver.buffer=buf;
})();
const reverbGain=actx.createGain(); reverbGain.gain.value=0.22;
const master=actx.createGain(); master.gain.value=0.6;
convolver.connect(reverbGain); reverbGain.connect(actx.destination);
master.connect(actx.destination); master.connect(convolver);

// ═══════════════════════════════════════════════════
// THEORY
// ═══════════════════════════════════════════════════
const NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const MIDI_MIN=24, MIDI_MAX=96;
const midiToFreq=m=>440*Math.pow(2,(m-69)/12);
const noteName=m=>NAMES[m%12]+(Math.floor(m/12)-1);
const isBlack=m=>[1,3,6,8,10].includes(m%12);

// Voice colours — used on canvas AND in sequencer rows to link them visually
const VOICE_COLORS=[
  '#5bcfff','#4db8f0','#3aa0e0','#5be8cf','#4ed4bc',
  '#3fc0a8','#5bd4ff','#3d9ee0'
];

// ═══════════════════════════════════════════════════
// VOICE
// ═══════════════════════════════════════════════════
const START_MIDIS=[48,52,55,60,64,67,72,76];

class Voice {
  constructor(idx,midi){
    this.idx=idx; this.midi=midi;
    this.y=0; this.targetY=0;
    this.color=VOICE_COLORS[idx];

    this.gainNode=actx.createGain(); this.gainNode.gain.value=0;
    this.gainNode.connect(master);
    this.osc=actx.createOscillator(); this.osc.type='sine';
    this.osc.frequency.value=midiToFreq(midi);
    this.osc.connect(this.gainNode); this.osc.start();
    this.gainNode.gain.linearRampToValueAtTime(idx<2?0.18:0, actx.currentTime+1.4);

    // Timeline events: [{beat, midi, duration}]
    // beat = start beat within the loop, duration in beats
    this.events=[]; // empty = hold current note
    this.transition='glide';
    this.muted=idx>=2;
  }
  setMidi(m, smooth=true){
    this.midi=Math.round(Math.max(MIDI_MIN,Math.min(MIDI_MAX,m)));
    const now=actx.currentTime;
    this.osc.frequency.cancelScheduledValues(now);
    const tc=smooth?(this.transition==='glide'?0.18:this.transition==='step'?0.04:0.002):0;
    if(tc>0) this.osc.frequency.setTargetAtTime(midiToFreq(this.midi),now,tc);
    else      this.osc.frequency.setValueAtTime(midiToFreq(this.midi),now);
    updateVoiceLabel(this.idx);
  }
  setWave(t){this.osc.type=t}
  setGainDirect(v){
    if(this.muted) v=0;
    const now=actx.currentTime;
    this.gainNode.gain.cancelScheduledValues(now);
    this.gainNode.gain.setTargetAtTime(v,now,0.08);
  }
  toggleMute(gainVal){
    this.muted=!this.muted;
    const now=actx.currentTime;
    this.gainNode.gain.cancelScheduledValues(now);
    this.gainNode.gain.setTargetAtTime(this.muted?0:gainVal,now,0.12);
  }
}

let voices=START_MIDIS.map((m,i)=>new Voice(i,m));
let playing=true;

// ═══════════════════════════════════════════════════
// CANVAS
// ═══════════════════════════════════════════════════
const canvas=document.getElementById('c');
const cx=canvas.getContext('2d');
let W,H;

function resizeCanvas(){
  const wrap=document.getElementById('canvas-wrap');
  W=wrap.clientWidth; H=wrap.clientHeight;
  canvas.width=W*devicePixelRatio; canvas.height=H*devicePixelRatio;
  cx.scale(devicePixelRatio,devicePixelRatio);
  voices.forEach(v=>{v.y=midiToY(v.midi);v.targetY=v.y});
  positionVoiceControls();
}
const midiToY=m=>H-((m-MIDI_MIN)/(MIDI_MAX-MIDI_MIN))*H;
const yToMidi=y=>Math.round(MIDI_MAX-(y/H)*(MIDI_MAX-MIDI_MIN));

// ═══════════════════════════════════════════════════
// DRAW
// ═══════════════════════════════════════════════════
let phase=0, scrollOff=0;

function draw(ts){
  requestAnimationFrame(draw);
  phase=ts*0.001; scrollOff=ts*0.03;

  cx.clearRect(0,0,W,H);
  cx.fillStyle='#070910'; cx.fillRect(0,0,W,H);

  // Semitone stripes
  for(let m=MIDI_MIN;m<=MIDI_MAX;m++){
    const y1=midiToY(m),y2=midiToY(m-1);
    cx.fillStyle=isBlack(m)?'rgba(4,7,14,0.85)':'rgba(11,17,32,0.65)';
    cx.fillRect(0,y1,W,y2-y1);
  }

  // Scrolling grid
  const beatW=W/8;
  for(let i=-1;i<11;i++){
    const x=i*beatW-(scrollOff%beatW);
    cx.strokeStyle='rgba(35,65,115,0.25)'; cx.lineWidth=0.5;
    cx.beginPath();cx.moveTo(x,0);cx.lineTo(x,H);cx.stroke();
    for(let s=1;s<4;s++){
      cx.strokeStyle='rgba(22,42,85,0.13)'; cx.lineWidth=0.25;
      const sx=x+s*beatW/4;
      cx.beginPath();cx.moveTo(sx,0);cx.lineTo(sx,H);cx.stroke();
    }
  }

  // Octave lines
  for(let m=MIDI_MIN;m<=MIDI_MAX;m+=12){
    const y=midiToY(m);
    cx.strokeStyle='rgba(45,85,145,0.2)'; cx.lineWidth=0.7;
    cx.beginPath();cx.moveTo(0,y);cx.lineTo(W,y);cx.stroke();
    cx.fillStyle='rgba(70,120,170,0.28)'; cx.font='8px monospace';
    cx.fillText('C'+(Math.floor(m/12)-1),4,y-3);
  }

  // Lerp
  voices.forEach(v=>{v.y+=(v.targetY-v.y)*0.1});

  // Bezier webs
  for(let i=0;i<voices.length;i++){
    for(let j=i+1;j<voices.length;j++){
      const va=voices[i],vb=voices[j];
      if(va.muted||vb.muted) continue;
      const dist=Math.abs(va.y-vb.y)/H;
      if(dist>0.7) continue;
      const alpha=(0.05+0.05*Math.sin(phase*0.55+i*0.9+j*0.4))*(1-dist);
      cx.strokeStyle=`rgba(90,190,255,${alpha.toFixed(3)})`; cx.lineWidth=0.6;
      const d1=W*0.15*Math.sin(phase*0.22+i*1.1);
      const d2=W*0.15*Math.cos(phase*0.22+j*1.1);
      cx.beginPath();cx.moveTo(0,va.y);
      cx.bezierCurveTo(W*0.33+d1,va.y,W*0.66+d2,vb.y,W,vb.y);cx.stroke();
    }
  }

  // Voice lines
  voices.forEach((v,i)=>{
    const y=v.y;
    const wobble=v.muted?0:0.5*Math.sin(phase*1.1+i*0.85);
    const yw=y+wobble;
    cx.save();
    if(v.muted){
      cx.strokeStyle='#1e3a5a'; cx.lineWidth=1; cx.globalAlpha=0.25;
      cx.beginPath();cx.moveTo(0,yw);cx.lineTo(W,yw);cx.stroke();
    } else {
      cx.shadowColor=v.color; cx.shadowBlur=20;
      cx.strokeStyle=v.color; cx.lineWidth=3; cx.globalAlpha=0.45;
      cx.beginPath();cx.moveTo(0,yw);cx.lineTo(W,yw);cx.stroke();
      cx.shadowBlur=4; cx.strokeStyle='#d8f0ff'; cx.lineWidth=0.9; cx.globalAlpha=0.9;
      cx.beginPath();cx.moveTo(0,yw);cx.lineTo(W,yw);cx.stroke();
    }
    cx.restore();
    const el=document.querySelector(`.voice-ctrl[data-idx="${i}"]`);
    if(el) el.style.top=yw+'px';
  });

  // ── LOOP PLAYHEAD on canvas ──
  const px=(loopBeat/loopLen)*W;
  // Glow
  const pg=cx.createLinearGradient(px-20,0,px+20,0);
  pg.addColorStop(0,'rgba(180,225,255,0)');
  pg.addColorStop(0.5,'rgba(180,225,255,0.07)');
  pg.addColorStop(1,'rgba(180,225,255,0)');
  cx.fillStyle=pg; cx.fillRect(px-20,0,40,H);
  // Line
  cx.save();
  cx.strokeStyle='rgba(200,230,255,0.75)'; cx.lineWidth=1.2;
  cx.setLineDash([4,4]);
  cx.beginPath();cx.moveTo(px,0);cx.lineTo(px,H);cx.stroke();
  cx.setLineDash([]);
  // Arrow tip
  cx.fillStyle='rgba(200,230,255,0.9)';
  cx.beginPath();cx.moveTo(px-5,0);cx.lineTo(px+5,0);cx.lineTo(px,8);cx.closePath();cx.fill();
  cx.restore();

  detectChord();
}

// ═══════════════════════════════════════════════════
// VOICE OVERLAY
// ═══════════════════════════════════════════════════
function buildVoiceOverlay(){
  const overlay=document.getElementById('voice-overlay');
  overlay.innerHTML='';
  voices.forEach((v,i)=>{
    const div=document.createElement('div');
    div.className='voice-ctrl'+(v.muted?' is-muted':'');
    div.dataset.idx=i;
    // color accent on label border
    div.innerHTML=`
      <button class="vc-arrow" data-idx="${i}" data-d="-12">«</button>
      <button class="vc-arrow" data-idx="${i}" data-d="-1">▼</button>
      <span class="vc-label" data-idx="${i}" style="border-color:${v.color}">${noteName(v.midi)}</span>
      <button class="vc-arrow" data-idx="${i}" data-d="+1">▲</button>
      <button class="vc-arrow" data-idx="${i}" data-d="+12">»</button>
      <button class="vc-mute ${v.muted?'muted':'unmuted'}" data-idx="${i}">${v.muted?'M':'◉'}</button>`;
    overlay.appendChild(div);
  });

  overlay.addEventListener('pointerdown',e=>{
    const arr=e.target.closest('.vc-arrow');
    if(arr){
      e.stopPropagation();
      const idx=+arr.dataset.idx, delta=+arr.dataset.d;
      const v=voices[idx];
      v.setMidi(v.midi+delta); v.targetY=midiToY(v.midi);
      actx.resume(); renderSeqRows(); return;
    }
    const mb=e.target.closest('.vc-mute');
    if(mb){
      e.stopPropagation();
      const idx=+mb.dataset.idx, v=voices[idx];
      v.toggleMute(currentGain());
      mb.textContent=v.muted?'M':'◉';
      mb.className=`vc-mute ${v.muted?'muted':'unmuted'}`;
      overlay.querySelector(`.voice-ctrl[data-idx="${idx}"]`).classList.toggle('is-muted',v.muted);
      renderSeqRows(); actx.resume();
    }
  });
  positionVoiceControls();
}

function positionVoiceControls(){
  voices.forEach((v,i)=>{
    const el=document.querySelector(`.voice-ctrl[data-idx="${i}"]`);
    if(el) el.style.top=midiToY(v.midi)+'px';
  });
}
function updateVoiceLabel(idx){
  const el=document.querySelector(`.vc-label[data-idx="${idx}"]`);
  if(el) el.textContent=noteName(voices[idx].midi);
}

// ═══════════════════════════════════════════════════
// DRAG (canvas right side)
// ═══════════════════════════════════════════════════
let dragging=-1;
const canvasWrap=document.getElementById('canvas-wrap');
function closestVoice(y){
  let best=-1,bestD=28;
  voices.forEach((v,i)=>{const d=Math.abs(v.y-y);if(d<bestD){bestD=d;best=i}});
  return best;
}
canvasWrap.addEventListener('pointerdown',e=>{
  if(e.target.closest('.voice-ctrl')) return;
  actx.resume();
  const r=canvasWrap.getBoundingClientRect();
  const x=e.clientX-r.left, y=e.clientY-r.top;
  if(x<115) return;
  dragging=closestVoice(y);
  if(dragging>=0) canvasWrap.setPointerCapture(e.pointerId);
});
canvasWrap.addEventListener('pointermove',e=>{
  if(dragging<0) return;
  const r=canvasWrap.getBoundingClientRect();
  const y=Math.max(0,Math.min(H,e.clientY-r.top));
  voices[dragging].targetY=y; voices[dragging].setMidi(yToMidi(y));
});
canvasWrap.addEventListener('pointerup',()=>{dragging=-1});
canvasWrap.addEventListener('pointercancel',()=>{dragging=-1});

// ═══════════════════════════════════════════════════
// LOOP ENGINE
// ═══════════════════════════════════════════════════
let loopBeat=0, loopLen=8, tempo=60;
let lastTick=null, loopRunning=false, loopTimer=null;

// For each voice, get effective midi at a given beat position
function midiAtBeat(voice, beat){
  if(!voice.events.length) return voice.midi;
  // find last event that started at or before this beat
  const sorted=[...voice.events].sort((a,b)=>a.beat-b.beat);
  let result=voice.midi;
  for(const ev of sorted){ if(ev.beat<=beat) result=ev.midi; }
  return result;
}

function tickLoop(){
  if(!loopRunning) return;
  const now=performance.now();
  if(lastTick===null) lastTick=now;
  const dt=(now-lastTick)/1000; lastTick=now;
  const prev=loopBeat;
  loopBeat=(loopBeat+dt*(tempo/60))%loopLen;

  if(playing){
    voices.forEach(v=>{
      if(!v.events.length) return;
      // Check if any event was crossed this tick
      v.events.forEach(ev=>{
        const b=ev.beat;
        const crossed=prev<=loopBeat?(b>prev&&b<=loopBeat):(b>prev||b<=loopBeat);
        if(crossed){ v.setMidi(ev.midi,true); v.targetY=midiToY(v.midi); }
      });
    });
  }

  const pct=(loopBeat/loopLen)*100;
  document.getElementById('loop-fill').style.width=pct+'%';
  document.getElementById('loop-time').textContent=(loopLen/(tempo/60)).toFixed(1)+'s';
  document.getElementById('beat-counter').textContent='BEAT '+(Math.floor(loopBeat)+1);
  updateTimelinePlayheads();
}

function startLoopTimer(){
  loopRunning=true; lastTick=null;
  clearInterval(loopTimer); loopTimer=setInterval(tickLoop,16);
}
function stopLoopTimer(){
  loopRunning=false; clearInterval(loopTimer); loopBeat=0;
  document.getElementById('loop-fill').style.width='0%';
  document.getElementById('beat-counter').textContent='BEAT 0';
}

function updateTimelinePlayheads(){
  const pct=(loopBeat/loopLen)*100;
  document.querySelectorAll('.tl-playhead').forEach(el=>{el.style.left=pct+'%'});
}

// ═══════════════════════════════════════════════════
// SEQUENCER UI
// Rows ordered by CURRENT PITCH (high → low) to match visual canvas order
// ═══════════════════════════════════════════════════
function renderSeqRows(){
  const container=document.getElementById('seq-rows');
  container.innerHTML='';

  // Sort voices by pitch descending (top of canvas = highest = first row)
  const sorted=[...voices].sort((a,b)=>b.midi-a.midi);

  sorted.forEach(v=>{
    const vi=v.idx;
    const row=document.createElement('div');
    row.className='seq-row'+(v.muted?' is-muted':'');
    row.dataset.vi=vi;

    // Header
    const hdr=document.createElement('div');
    hdr.className='seq-row-header';
    hdr.innerHTML=`
      <div class="seq-color-dot" style="background:${v.color}"></div>
      <span class="seq-row-name">${noteName(v.midi)}</span>
      <select class="seq-transition" data-idx="${vi}">
        <option value="glide" ${v.transition==='glide'?'selected':''}>GLIDE</option>
        <option value="step"  ${v.transition==='step' ?'selected':''}>STEP</option>
        <option value="instant" ${v.transition==='instant'?'selected':''}>SNAP</option>
      </select>
      <button class="seq-mute-btn ${v.muted?'muted':''}" data-idx="${vi}">${v.muted?'MUTED':'ON'}</button>`;

    // Timeline
    const tl=document.createElement('div');
    tl.className='seq-timeline';
    tl.dataset.vi=vi;
    tl.title='Click to add pitch event';

    // Render events
    renderTimelineEvents(tl, v);

    // Playhead
    const ph=document.createElement('div');
    ph.className='tl-playhead';
    ph.style.left=(loopBeat/loopLen*100)+'%';
    tl.appendChild(ph);

    row.appendChild(hdr);
    row.appendChild(tl);
    container.appendChild(row);
  });

  // Events
  container.querySelectorAll('.seq-transition').forEach(sel=>{
    sel.addEventListener('change',e=>{voices[+e.target.dataset.idx].transition=e.target.value});
  });
  container.querySelectorAll('.seq-mute-btn').forEach(btn=>{
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      const idx=+btn.dataset.idx, v=voices[idx];
      v.toggleMute(currentGain());
      const overlayBtn=document.querySelector(`.vc-mute[data-idx="${idx}"]`);
      if(overlayBtn){
        overlayBtn.textContent=v.muted?'M':'◉';
        overlayBtn.className=`vc-mute ${v.muted?'muted':'unmuted'}`;
        document.querySelector(`.voice-ctrl[data-idx="${idx}"]`)?.classList.toggle('is-muted',v.muted);
      }
      actx.resume(); renderSeqRows();
    });
  });
  container.querySelectorAll('.seq-timeline').forEach(tl=>{
    tl.addEventListener('click',e=>{
      if(e.target.closest('.tl-event')) return;
      const vi=+tl.dataset.vi, v=voices[vi];
      const rect=tl.getBoundingClientRect();
      const xPct=(e.clientX-rect.left)/rect.width;
      const beat=Math.max(0,Math.min(loopLen-0.01, xPct*loopLen));
      // Add event at this beat with current voice midi
      const ev={beat:parseFloat(beat.toFixed(2)), midi:v.midi, duration:1};
      v.events.push(ev);
      v.events.sort((a,b)=>a.beat-b.beat);
      renderSeqRows(); actx.resume();
    });
    tl.querySelectorAll('.tl-event').forEach(el=>{
      el.addEventListener('click',e=>{
        e.stopPropagation();
        const vi=+el.dataset.vi, ei=+el.dataset.ei;
        openEvEditor(vi,ei,el);
      });
    });
  });
}

function renderTimelineEvents(tl, v){
  v.events.forEach((ev,ei)=>{
    const el=document.createElement('div');
    el.className='tl-event';
    el.dataset.vi=v.idx; el.dataset.ei=ei;
    const leftPct=(ev.beat/loopLen)*100;
    const widthPct=(ev.duration/loopLen)*100;
    el.style.left=leftPct+'%';
    el.style.width=Math.max(widthPct,1.2)+'%';
    el.title=`${noteName(ev.midi)} @ beat ${ev.beat.toFixed(1)}`;
    el.textContent=noteName(ev.midi);
    tl.appendChild(el);
  });
}

// ═══════════════════════════════════════════════════
// EVENT EDITOR
// ═══════════════════════════════════════════════════
let editVi=-1, editEi=-1;

function openEvEditor(vi,ei,anchor){
  editVi=vi; editEi=ei;
  const ev=voices[vi].events[ei];
  document.getElementById('ee-note').textContent=noteName(ev.midi);
  document.getElementById('ee-dur').value=ev.duration;
  const ed=document.getElementById('ev-editor');
  const rect=anchor.getBoundingClientRect();
  ed.style.left=Math.min(rect.left,window.innerWidth-180)+'px';
  ed.style.top=Math.max(10,rect.top-145)+'px';
  ed.classList.add('visible');
}
function closeEvEditor(){document.getElementById('ev-editor').classList.remove('visible');editVi=-1;editEi=-1}
function adjustEv(delta){
  if(editVi<0) return;
  const ev=voices[editVi].events[editEi];
  ev.midi=Math.round(Math.max(MIDI_MIN,Math.min(MIDI_MAX,ev.midi+delta)));
  document.getElementById('ee-note').textContent=noteName(ev.midi);
  renderSeqRows();
}
document.getElementById('ee-s-up').onclick=()=>adjustEv(+1);
document.getElementById('ee-s-dn').onclick=()=>adjustEv(-1);
document.getElementById('ee-o-up').onclick=()=>adjustEv(+12);
document.getElementById('ee-o-dn').onclick=()=>adjustEv(-12);
document.getElementById('ee-dur').addEventListener('change',e=>{
  if(editVi<0) return;
  voices[editVi].events[editEi].duration=+e.target.value;
  renderSeqRows();
});
document.getElementById('ee-del').onclick=()=>{
  if(editVi<0) return;
  voices[editVi].events.splice(editEi,1);
  closeEvEditor(); renderSeqRows();
};
document.getElementById('ee-close').onclick=closeEvEditor;
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#ev-editor')&&!e.target.closest('.tl-event')) closeEvEditor();
});

// ═══════════════════════════════════════════════════
// CHORD DETECTION
// ═══════════════════════════════════════════════════
const CHORDS={'MAJ':[0,4,7],'MIN':[0,3,7],'DOM7':[0,4,7,10],
  'MAJ7':[0,4,7,11],'MIN7':[0,3,7,10],'SUS4':[0,5,7],
  'SUS2':[0,2,7],'DIM':[0,3,6],'AUG':[0,4,8],'5':[0,7]};
function detectChord(){
  const pcs=[...new Set(voices.filter(v=>!v.muted).map(v=>v.midi%12))].sort((a,b)=>a-b);
  let found='';
  outer:for(const root of pcs){
    const rel=[...new Set(pcs.map(p=>((p-root+12)%12)))].sort((a,b)=>a-b);
    for(const[name,pat] of Object.entries(CHORDS)){
      if(pat.length===rel.length&&pat.every((n,i)=>n===rel[i])){found=NAMES[root]+' '+name;break outer}
    }
  }
  document.getElementById('chord-lbl').textContent=found;
}

// ═══════════════════════════════════════════════════
// CONTROLS
// ═══════════════════════════════════════════════════
const currentGain=()=>+document.getElementById('vol').value/100*0.25;

document.getElementById('btn-play').addEventListener('click',()=>{
  if(playing){
    voices.forEach(v=>{v.gainNode.gain.setTargetAtTime(0,actx.currentTime,0.08)});
    stopLoopTimer();
    document.getElementById('btn-play').textContent='▶ PLAY';
    document.getElementById('btn-play').classList.remove('on');
    playing=false;
  } else {
    const g=currentGain();
    voices.forEach(v=>{if(!v.muted)v.gainNode.gain.setTargetAtTime(g,actx.currentTime,0.08)});
    startLoopTimer();
    document.getElementById('btn-play').textContent='■ STOP';
    document.getElementById('btn-play').classList.add('on');
    playing=true; actx.resume();
  }
});
document.getElementById('vol').addEventListener('input',()=>{
  if(!playing) return;
  const g=currentGain();
  voices.forEach(v=>{if(!v.muted)v.gainNode.gain.setTargetAtTime(g,actx.currentTime,0.08)});
});
document.getElementById('wave').addEventListener('change',e=>voices.forEach(v=>v.setWave(e.target.value)));
document.getElementById('loop-len').addEventListener('change',e=>{loopLen=Math.max(1,Math.min(64,+e.target.value));loopBeat=0;renderSeqRows()});
document.getElementById('tempo').addEventListener('change',e=>{tempo=Math.max(20,Math.min(240,+e.target.value))});
document.getElementById('btn-reset').addEventListener('click',()=>{
  loopBeat=0;
  const g=currentGain();
  START_MIDIS.forEach((m,i)=>{
    const v=voices[i];
    v.midi=m; v.events=[]; v.transition='glide'; v.muted=i>=2;
    v.setMidi(m,false); v.targetY=midiToY(m);
    v.gainNode.gain.setTargetAtTime((!v.muted&&playing)?g:0,actx.currentTime,0.1);
  });
  buildVoiceOverlay(); renderSeqRows();
});

// ═══════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════
window.addEventListener('resize',()=>{resizeCanvas();positionVoiceControls()});
resizeCanvas(); buildVoiceOverlay(); renderSeqRows();
requestAnimationFrame(draw);
const ig=currentGain();
voices.forEach(v=>{if(!v.muted)v.gainNode.gain.setTargetAtTime(ig,actx.currentTime+1.4,0.1)});
startLoopTimer(); actx.resume();
