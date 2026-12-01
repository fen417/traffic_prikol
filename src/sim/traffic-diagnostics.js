// Delay accounting reflects the actual simulation gates, not visual congestion guesses.
export function updateDelay(v,dt,reason=null,node=null,road=null,currentRoad=null){
  if(v.delaySection!==currentRoad){v.delaySection=currentRoad;v.sectionDelay=0;v.sectionReasons={};}
  if(!reason){v.delayReason=null;v.delayStreak=0;v.delayNode=null;v.delayRoad=null;return;}
  v.delayStreak=v.delayReason===reason?(v.delayStreak||0)+dt:dt;
  v.delayReason=reason;v.delayNode=node;v.delayRoad=road;
  v.sectionDelay=(v.sectionDelay||0)+dt;v.delayTotal=(v.delayTotal||0)+dt;
  v.sectionReasons??={};v.sectionReasons[reason]=(v.sectionReasons[reason]||0)+dt;
}
export function aggregateDelay(load,v){
  load.delay=(load.delay||0)+(v.sectionDelay||0);
  load.waiting=(load.waiting||0)+(v.delayReason?1:0);
  load.reasons??={};
  if(v.delayReason){
    const key=v.delayReason+':'+(v.delayNode??'')+':'+(v.delayRoad??'');
    const d=load.reasons[key]??={reason:v.delayReason,node:v.delayNode,road:v.delayRoad,count:0,seconds:0};
    d.count++;d.seconds+=v.delayStreak||0;
  }
}
