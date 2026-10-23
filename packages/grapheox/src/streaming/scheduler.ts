/** Schedules at most one pending frame, throttles drawing without throttling ingestion. */
export interface StreamClock { now():number; request(callback:()=>void):number; cancel(id:number):void }
export interface FrameBatcher {
  readonly pending:boolean; readonly paused:boolean;
  invalidate():void; flush():void; pause():void; resume():void; dispose():void;
}
export function createFrameBatcher(clock:StreamClock,render:()=>void,maxFPS=60):FrameBatcher{
  if(!Number.isFinite(maxFPS)||maxFPS<1||maxFPS>120)throw new RangeError('maxFPS must be 1–120');
  const interval=1000/maxFPS;
  let id:number|null=null,dirty=false,paused=false,disposed=false,last=-Infinity;
  const schedule=()=>{if(disposed||paused||!dirty||id!==null)return;id=clock.request(tick);};
  const tick=()=>{
    id=null;if(disposed||paused||!dirty)return;
    const now=clock.now();
    if(now-last+1e-6<interval){schedule();return;}
    dirty=false;last=now;render();if(dirty)schedule();
  };
  return {
    get pending(){return dirty;},get paused(){return paused;},
    invalidate(){if(disposed)throw new Error('Stream scheduler is disposed');dirty=true;schedule();},
    flush(){if(disposed)throw new Error('Stream scheduler is disposed');if(id!==null){clock.cancel(id);id=null;}if(!dirty)return;dirty=false;last=clock.now();render();if(dirty)schedule();},
    pause(){if(disposed)throw new Error('Stream scheduler is disposed');paused=true;if(id!==null){clock.cancel(id);id=null;}},
    resume(){if(disposed)throw new Error('Stream scheduler is disposed');paused=false;schedule();},
    dispose(){disposed=true;dirty=false;if(id!==null){clock.cancel(id);id=null;}},
  };
}
