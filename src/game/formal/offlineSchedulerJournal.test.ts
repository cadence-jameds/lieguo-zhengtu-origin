import {afterEach,expect,it,vi} from 'vitest';
import {handleAutonomy,submitAutonomous} from './autonomy';
import * as autonomy from './autonomy';
import * as economy from './economy';
import {ensureCommandFacts} from './commandEvidence';
import {make,rich} from './developmentTestSupport';
import {eventId,sequenceKey} from './ids';
import {advanceFormalCooperative} from './reducer';
import type {FormalCommand,FormalEvent} from './model';
import {EventScheduler} from './scheduler';
afterEach(()=>vi.restoreAllMocks());
it('rolled-back narrow command can be followed by a successful command at the same clock instant',async()=>{
 const w=make(),c=w.cities.find(c=>c.ownerFactionId!==w.playerFactionId)!;rich(w,c);
 w.clockMode='offline';ensureCommandFacts(w);
 if(!w.autonomy)autonomy.enableAutonomy(w);
 const e:FormalEvent={type:'fixture.marker',at:w.time+1,marker:'journal-mixed',id:eventId(sequenceKey(w.sequences.event++))};
 w.events.push(e);const before=structuredClone(w);
 const p=(slot:number):FormalCommand=>({type:'field.upgrade',cityId:c.id,slot});
 const govern=handleAutonomy;
 let useJournal=false;
 const journal=vi.spyOn(EventScheduler.prototype,'transactReplay');
 vi.spyOn(autonomy,'handleAutonomy').mockImplementation((draft,event,s,submit)=>{
  if(event.type!=='fixture.marker'||event.marker!==e.marker)return govern(draft,event,s,submit);
  return submitAutonomous(draft,s,event,c.ownerFactionId,[p(0),p(1),p(2)],useJournal?submit:(d,o)=>submit(d,o));
 });
 const apply=economy.applyEconomyCommand;let checked=0;
 vi.spyOn(economy,'applyEconomyCommand').mockImplementation((...args)=>{
  apply(...args);
  const payload=args[3];
  if(payload.type==='field.upgrade'&&payload.slot===1){checked++;throw new economy.RuleViolation('fixture after queue write');}
 });
 const first=await advanceFormalCooperative(w,e.at);
 expect(journal).not.toHaveBeenCalled();
 useJournal=true;
 const test=await advanceFormalCooperative(w,e.at);
 expect(journal).toHaveBeenCalledTimes(2);
 expect(checked).toBe(2);
 expect(test).toEqual(first);expect(w).toEqual(before);
 expect(test.world.cities.find(x=>x.id===c.id)!.economy!.construction).toHaveLength(2);
 expect(test.world.autonomy!.accepted).toBe(2);
 expect(test.world.autonomy!.rejected).toBe(1);
 const after=Math.max(...test.world.cities.find(x=>x.id===c.id)!.economy!.construction.map(j=>j.startsAt+j.durationMs));
 useJournal=false;
 const afterBase=await advanceFormalCooperative(first.world,after);
 useJournal=true;
 expect(await advanceFormalCooperative(test.world,after)).toEqual(afterBase);
},30_000);

it('a replay journal undoes partial drains, whole-heap replacement and duplicate-ID failures',()=>{
 const event=(n:number)=>({id:eventId('journal-'+n),at:n%3,type:'fixture.marker' as const,marker:'journal'});
 const s=EventScheduler.forReplay([event(3),event(2),event(1)]),before=s.snapshot();
 expect(()=>new EventScheduler().transactReplay(()=>true,Boolean)).toThrow('requires a replay scheduler');
 expect(()=>s.transactReplay(()=>{
  s.peek()!.at=99;
  s.pop()!.at=123;
  s.discard(new Set([event(1).id]));
  s.replace([event(5)]);
  s.push(event(6));
  s.push(event(6));
  return true;
 },Boolean)).toThrow('Duplicate EventId');
 expect(s.snapshot()).toEqual(before);
 expect(s.transactReplay(()=>{s.pop();return false;},Boolean)).toBe(false);
 expect(s.snapshot()).toEqual(before);
 expect(s.transactReplay(()=>{s.discard(new Set([event(1).id]));return true;},Boolean)).toBe(true);
 expect(s.snapshot()).toEqual(before.filter(e=>e.id!==event(1).id));
});
