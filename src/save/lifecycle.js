// Revision counts successful game edits; time advances independently of edits.
export class SaveLifecycle {
  constructor(){this.session=0;this.reset(0,0);}
  reset(time,revision){this.session++;this.saved={time,revision};this.auto={time,revision};this.busy=false;}
  dirty(time,revision){return time>this.saved.time+1e-6||revision!==this.saved.revision;}
  due(time,revision,paused){return !this.busy&&(time>=this.auto.time+60||paused&&revision!==this.auto.revision);}
  savedAt(time,revision,automatic=false){this.saved={time,revision};if(automatic)this.auto={time,revision};}
}
