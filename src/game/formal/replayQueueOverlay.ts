import type {EventId} from './ids';
import type {FormalEvent} from './model';
import {compareEvents,EventScheduler,EVENT_PRIORITY} from './scheduler';

/** Replay-only, synchronous scheduler draft. The original queue is not mutated
 * on rejection. Ordinary appends need one source snapshot, not a second heap.
 * Queue drains, cancellation and replacement keep the fully isolated slow path. */
export function runReplayQueueDraft<T>(live:EventScheduler,run:(draft:EventScheduler)=>T,accept:(result:T)=>boolean):T {
 let captured:FormalEvent[]|undefined;
 let detached:EventScheduler|undefined;
 let ids:Set<EventId>|undefined;
 const pending:FormalEvent[]=[];
 // Captured and staged values already passed through the scheduler's clone or
 // native cloning. Their own enumerable values are data, not accessors.
 const flat=(event:FormalEvent)=>Object.getPrototypeOf(event)===Object.prototype&&
  Object.values(event).every(value=>value===null||typeof value!=='object');
 let inputFlat:boolean|undefined;
 let pendingFlat=true;
 const input=()=>captured??=live.snapshot();
 const materialize=()=>detached??=EventScheduler.forReplay([...input(),...pending]);
 const draft=EventScheduler.forReplay();
 // Use a per-draft facade; no prototype writes, aliases to live event objects,
 // or changes to the historic EventScheduler implementation are required.
 Object.defineProperty(draft,'size',{get:()=>detached?.size??(live.size+pending.length)});
 draft.push=e=>{
  if(detached){detached.push(e);return;}
  if(!Number.isSafeInteger(e.at)||e.at<0||!Object.hasOwn(EVENT_PRIORITY,e.type))throw new Error('Invalid event');
  ids??=new Set(input().map(event=>event.id));
  if(ids.has(e.id))throw new Error('Duplicate EventId');
  const saved=structuredClone(e);
  pendingFlat=pendingFlat&&flat(saved);
  pending.push(saved);
  ids.add(e.id);
 };
 draft.snapshot=()=>{
  if(detached)return detached.snapshot();
  const source=input();
  inputFlat??=source.every(flat);
  const copies=inputFlat&&pendingFlat
   ?[...source.map(e=>({...e})),...pending.map(e=>({...e}))]
   :structuredClone([...source,...pending]);
  return copies.sort(compareEvents);
 };
 draft.discard=removed=>{if(removed.size)materialize().discard(removed);};
 draft.pop=()=>materialize().pop();
 draft.peek=()=>materialize().peek();
 draft.replace=events=>materialize().replace(events);
 const result=run(draft);
 if(result&&typeof (result as {then?:unknown}).then==='function')throw new Error('Asynchronous replay scheduler transaction');
 if(accept(result)){
  if(detached)live.replace(detached.snapshot());
  else for(const event of pending)live.push(event);
 }
 return result;
}
