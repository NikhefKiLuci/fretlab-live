// Pure signal processing and lesson helpers, shared with the automated tests.
export const TUNING = [40,45,50,55,59,64]; // MIDI, low E to high e.
export const NAMES = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const FINGERS = ['Open','Index','Middle','Ring','Pinky'];
export const COLORS = ['#e1e7eb','#f05252','#a775f2','#519dff','#f4c84e'];
export const frequency = midi => 440 * 2 ** ((midi-69)/12);
export const noteName = midi => `${NAMES[((midi%12)+12)%12]}${Math.floor(midi/12)-1}`;
export const noteFromFrequency = hz => {
  const exact=69+12*Math.log2(hz/440), midi=Math.round(exact);
  return {midi,name:noteName(midi),cents:100*(exact-midi),hz};
};
export const note = (string,fret,finger=fret===0?0:Math.min(4,Math.max(1,fret)),beats=1) => ({string,fret,finger,beats,midi:TUNING[6-string]+fret});
export const rms = buffer => Math.sqrt(buffer.reduce((sum,v)=>sum+v*v,0)/buffer.length);
// YIN-style difference function with downsampling, cumulative normalization and interpolation.
export function detectPitch(buffer,sampleRate,{minRms=.006,minHz=70,maxHz=1500,threshold=.17}={}) {
  const level=rms(buffer); if(level<minRms) return {level,confidence:0,hz:null};
  const factor=Math.max(1,Math.floor(sampleRate/12000)), rate=sampleRate/factor;
  const n=Math.floor(buffer.length/factor), data=new Float32Array(n);
  let mean=0; for(let i=0;i<n;i++){let sum=0;for(let j=0;j<factor;j++)sum+=buffer[i*factor+j];data[i]=sum/factor;mean+=data[i];}mean/=n;
  for(let i=0;i<n;i++) data[i]-=mean;
  const minTau=Math.max(2,Math.floor(rate/maxHz)), maxTau=Math.min(Math.floor(rate/minHz),Math.floor(n/2)-1);
  const window=n-maxTau, dif=new Float32Array(maxTau+1), cm=new Float32Array(maxTau+1); cm[0]=1;
  let running=0;
  for(let t=1;t<=maxTau;t++){let d=0;for(let i=0;i<window;i++){let delta=data[i]-data[i+t];d+=delta*delta;}dif[t]=d; running+=d;cm[t]=running?d*t/running:1;}
  let best=-1;
  for(let t=minTau;t<maxTau;t++){if(cm[t]<threshold){while(t+1<=maxTau&&cm[t+1]<cm[t])t++;best=t;break;}}
  if(best<0){for(let t=minTau;t<=maxTau;t++)if(best<0||cm[t]<cm[best])best=t;if(best<0||cm[best]>.29)return {level,confidence:0,hz:null};}
  const conf=1-cm[best];let refined=best;
  if(best>0&&best<maxTau){const a=cm[best-1],b=cm[best],c=cm[best+1],den=2*(a-2*b+c);if(Math.abs(den)>1e-8)refined+=Math.max(-.5,Math.min(.5,(a-c)/den));}
  const hz=rate/refined;if(hz<minHz||hz>maxHz||!Number.isFinite(hz))return {level,confidence:0,hz:null};
  return {...noteFromFrequency(hz),level,confidence:conf};
}
export function isMatch(detected,target,tolerance=45){return Boolean(detected?.hz)&&Math.abs(1200*Math.log2(detected.hz/frequency(target.midi)))<=tolerance;}
export function scoreStats(stats){const total=stats.correct+stats.wrong+stats.missed;return {accuracy:total?Math.round(100*stats.correct/total):null,timing:stats.timing.length?Math.round(stats.timing.reduce((a,b)=>a+b,0)/stats.timing.length):null};}
// Dynamic programming over possible string, fret, and finger assignments. No claim to infer original fingering.
export function chooseFingering(melody){
  if(!melody.length)return [];
  const layers=melody.map(item=>{
    const candidates=[];
    for(let s=6;s>=1;s--){const f=item.midi-TUNING[6-s];if(f<0||f>20)continue;if(f===0)candidates.push({...note(s,0,0,item.beats??1),pos:0});else for(let finger=1;finger<=4;finger++){const pos=f-finger+1;if(pos>=1)candidates.push({...note(s,f,finger,item.beats??1),pos});}}
    if(!candidates.length)throw Error(`Note ${noteName(item.midi)} is outside the supported guitar range.`);return candidates;
  });
  let costs=layers[0].map(c=>c.fret*.12+Math.max(0,c.pos-5)*.8+(c.fret===0?-.2:0)+(c.pos===1?-.3:0)); const backs=[];
  for(let i=1;i<layers.length;i++){const prev=layers[i-1],curr=layers[i];let back=[];const next=curr.map((c,j)=>{let best=Infinity,idx=0;prev.forEach((p,k)=>{const shift=p.pos&&c.pos?Math.abs(p.pos-c.pos):0;const same=p.midi===c.midi&&p.string!==c.string?2:0;const val=costs[k]+shift*1.35+Math.abs(p.string-c.string)*.35+Math.abs(p.fret-c.fret)*.06+c.fret*.09+Math.max(0,c.pos-5)*.65+same+(c.pos===1?-.25:0);if(val<best){best=val;idx=k;}});back[j]=idx;return best;});backs.push(back);costs=next;}
  let j=costs.indexOf(Math.min(...costs));const out=[];for(let i=layers.length-1;i>=0;i--){const {pos,...n}=layers[i][j];out.push(n);if(i>0)j=backs[i-1][j];}return out.reverse();
}
export function parseTab(value){return value.trim().split(/[\s,;]+/).filter(Boolean).map(token=>{const m=/^([1-6]):(\d{1,2})(?::([0-4]))?(?:\/([0-9.]+))?$/.exec(token);if(!m)throw Error(`Invalid note “${token}”. Use string:fret (e.g. 6:0 6:3).`);const s=+m[1],f=+m[2],finger=m[3]===undefined?(f===0?0:Math.min(4,f)): +m[3],beats=m[4]?+m[4]:1;if(f>20||beats<.25||beats>8||!Number.isFinite(beats)||(f===0&&finger!==0)||(f!==0&&finger===0))throw Error(`Out of range: ${token}`);return note(s,f,finger,beats);});}
// A stable-pitch note event generator, including rearticulated notes after silence or a strong new attack.
export class PitchGate{
  constructor(){this.reset();}
  reset(){this.lastMidi=null;this.frames=0;this.emitted=null;this.quiet=0;this.lastLevel=0;this.lastEvent=-Infinity;this.firstTime=0;}
  push(pitch,time){if(!pitch.hz||pitch.confidence<.74){this.quiet++;this.frames=0;this.lastMidi=null;if(this.quiet>=2)this.emitted=null;this.lastLevel=pitch.level||0;return null;}
    const changed=pitch.midi!==this.lastMidi;const attack=!changed&&pitch.level>Math.max(.02,this.lastLevel*2.6)&&time-this.lastEvent>190;
    if(changed||attack){this.lastMidi=pitch.midi;this.frames=1;this.firstTime=time;if(attack)this.emitted=null;}else this.frames++;
    this.quiet=0;this.lastLevel=pitch.level;
    if(this.frames>=2&&this.emitted!==pitch.midi&&time-this.lastEvent>105){this.emitted=pitch.midi;this.lastEvent=time;return {...pitch,time:this.firstTime};}return null;
  }
}
export const LESSONS=[
{id:'warmup',title:'Finger independence',subtitle:'Four fingers · one string at a time',level:'Foundation',bpm:70,notes:[note(6,1,1),note(6,2,2),note(6,3,3),note(6,4,4),note(5,1,1),note(5,2,2),note(5,3,3),note(5,4,4),note(4,1,1),note(4,2,2),note(4,3,3),note(4,4,4)]},
{id:'open',title:'Find your strings',subtitle:'Open-string accuracy and tuning',level:'Foundation',bpm:60,notes:[6,5,4,3,2,1,2,3,4,5,6].map(s=>note(s,0,0))},
{id:'cross',title:'String crossing',subtitle:'Alternating strings · first position',level:'Intermediate',bpm:85,notes:[note(5,2,2),note(4,2,2),note(5,3,3),note(4,3,3),note(4,0,0),note(3,0,0),note(4,2,2),note(3,2,2),note(3,0,0),note(2,0,0),note(3,2,2),note(2,3,3)]},
{id:'scale',title:'E minor scale',subtitle:'Melodic precision · ascending and descending',level:'Intermediate',bpm:90,notes:[note(6,0,0),note(6,2,2),note(6,3,3),note(5,0,0),note(5,2,2),note(5,3,3),note(4,0,0),note(4,2,2),note(4,0,0),note(5,3,3),note(5,2,2),note(5,0,0),note(6,3,3),note(6,2,2),note(6,0,0)]},
{id:'reach',title:'Position shifts',subtitle:'Move between the fifth and seventh positions',level:'Challenge',bpm:95,notes:[note(4,5,1),note(4,7,3),note(3,5,1),note(3,7,3),note(2,5,1),note(2,8,4),note(1,5,1),note(1,7,3),note(1,8,4),note(1,7,3),note(2,8,4),note(2,5,1)]}
];
