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
import * as overlay from './replayQueueOverlay';
const transaction=overlay.runReplayQueueDraft;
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
 const journal=vi.spyOn(overlay,'runReplayQueueDraft');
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
 expect(()=>transaction(s,d=>{
  d.peek()!.at=99;
  d.pop()!.at=123;
  d.discard(new Set([event(1).id]));
  d.replace([event(5)]);
  d.push(event(6));
  d.push(event(6));
  return true;
 },Boolean)).toThrow('Duplicate EventId');
 expect(s.snapshot()).toEqual(before);
 expect(transaction(s,d=>{d.pop();return false;},Boolean)).toBe(false);
 expect(s.snapshot()).toEqual(before);
 expect(transaction(s,d=>{d.discard(new Set([event(1).id]));return true;},Boolean)).toBe(true);
 expect(s.snapshot()).toEqual(before.filter(e=>e.id!==event(1).id));
});

it('overlay snapshots do not expose either staged events or live events',()=>{
 const a:FormalEvent={id:eventId('overlay-a'),at:12,type:'fixture.marker',marker:'a'};
 const b:FormalEvent={id:eventId('overlay-b'),at:4,type:'fixture.marker',marker:'b'};
 const s=EventScheduler.forReplay([a]);
 expect(transaction(s,d=>{
  d.push(b);b.at=55;
  const copied=d.snapshot();
  expect(copied.map(e=>e.id)).toEqual([b.id,a.id]);
  copied[0].at=66;copied[1].at=88;copied.pop();
  expect(d.snapshot().map(e=>e.at)).toEqual([4,12]);
  return true;
 },Boolean)).toBe(true);
 expect(s.snapshot().map(e=>e.at)).toEqual([4,12]);
});

it('overlay retains native cloning for nested draft metadata',()=>{
 const a={id:eventId('overlay-a'),at:12,type:'fixture.marker' as const,marker:'a',extra:{flag:true}};
 const s=EventScheduler.forReplay([a]);
 transaction(s,d=>{
  (d.snapshot()[0] as typeof a).extra.flag=false;
  expect((d.snapshot()[0] as typeof a).extra.flag).toBe(true);
  return false;
 },Boolean);
 expect((s.snapshot()[0] as typeof a).extra.flag).toBe(true);
});
