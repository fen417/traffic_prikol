// Original synthesized UI sounds and traffic ambience; no downloaded assets.
export class GameAudio {
 constructor(){
    this.enabled=true;
    this.ctx=null;
    this.gain=null;
    this.ambience=null;
    this.lastWarning=-1;
    this.lastStage=1
  }
 unlock(){
    if(!this.enabled)return;
    try{
      if(!this.ctx){
        let A=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(!A)return;
        this.ctx=new A();
        this.gain=this.ctx.createGain();
        this.gain.gain.value=.17;
        this.gain.connect(this.ctx.destination);
        let n=this.ctx.createOscillator(),g=this.ctx.createGain(),filter=this.ctx.createBiquadFilter();
        n.type='triangle';
        n.frequency.value=48;
        filter.type='lowpass';
        filter.frequency.value=110;
        g.gain.value=0;
        n.connect(filter);
        filter.connect(g);
        g.connect(this.gain);
        n.start();
        this.ambience={
          n,g
        }
      }if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{
      })
    }catch{
    }
  }
 setEnabled(on){
    this.enabled=!!on;
    if(this.gain)this.gain.gain.setTargetAtTime(on?.17:0,this.ctx.currentTime,.05)
  }
 tone(freq,len=.12,kind='sine',delay=0){
    if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;
    let t=this.ctx.currentTime+delay,o=this.ctx.createOscillator(),g=this.ctx.createGain();
    o.type=kind;
    o.frequency.setValueAtTime(freq,t);
    g.gain.setValueAtTime(.001,t);
    g.gain.exponentialRampToValueAtTime(.32,t+.015);
    g.gain.exponentialRampToValueAtTime(.001,t+len);
    o.connect(g);
    g.connect(this.gain);
    o.start(t);
    o.stop(t+len+.025)
  }
 action(op,ok){
    if(!ok){
      this.tone(165,.16,'triangle');
      return
    }if(op==='build'||op==='track'||op==='station'||op==='interchange'){
      this.tone(440,.1);
      this.tone(660,.13,'sine',.075)
    }else if(op==='delete')this.tone(230,.12,'triangle');
    else if(!['pause','speed','new','load','preview'].includes(op))this.tone(520,.08)
  }
 update(s,cabin){
    if(!this.ctx||!this.ambience)return;
    let t=this.ctx.currentTime,volume=s.paused?0:Math.min(.12,(s.vehicles.length||0)*.0015+(cabin?.id!==null?.035:0));
    this.ambience.g.gain.setTargetAtTime(volume,t,.3);
    let v=cabin?.id!==null?s.vehicles.find(v=>v.id===cabin.id):null;
    this.ambience.n.frequency.setTargetAtTime(v?35+v.speed*2:48,t,.2);
    if(s.stage>this.lastStage){
      this.tone(523,.18);
      this.tone(659,.18,'sine',.12);
      this.tone(784,.23,'sine',.24)
    }this.lastStage=s.stage
  }
 achievement(){
    this.tone(587,.16);
    this.tone(740,.16,'sine',.1);
    this.tone(880,.25,'sine',.2)
  }
}
