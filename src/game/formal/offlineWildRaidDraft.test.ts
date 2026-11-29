import {afterEach,expect,it,vi} from 'vitest';
import * as autonomy from './autonomy';
import * as armies from './armies';
import {ensureCommandFacts} from './commandEvidence';
import {make,order} from './developmentTestSupport';
import {RuleViolation} from './economy';
import {eventId,sequenceKey} from './ids';
import {advanceFormal,advanceFormalCooperative} from './reducer';
import {route} from './routing';
import type {FormalCommand} from './model';

afterEach(()=>vi.restoreAllMocks());
type Raid=Extract<FormalCommand,{type:'army.dispatch'}>;
function fixture(){
 const w=make(), c=w.cities.find(c=>c.ownerFactionId!==w.playerFactionId)!;
 c.military!.units={militia:200};
 const sites=w.worldLayer!.wildSites.filter(s=>s.phase==='active').sort((a,b)=>Math.abs(a.x-c.x)+Math.abs(a.y-c.y)-Math.abs(b.x-c.x)-Math.abs(b.y-c.y));
 const site=sites.find(s=>{try{return !!route(w,c,s);}catch{return false;}})!;
 expect(site).toBeDefined();
 const q:Raid={type:'army.dispatch',cityId:c.id,mission:'raid',target:{kind:'wild',siteId:site.id,generation:site.generation},units:{militia:75}};
 w.clockMode='offline';ensureCommandFacts(w);
 const marker=eventId(sequenceKey(w.sequences.event++));
 w.events.push({type:'fixture.marker',at:w.time+1,marker:'wild-raid-draft',id:marker});
 return {w,c,q};
}
function probe(){
 const f=vi.spyOn(globalThis,'structuredClone');
 return ()=>f.mock.calls.filter(([x])=>x&&typeof x==='object'&&Object.hasOwn(x,'city')&&Object.hasOwn(x,'victory')&&Object.hasOwn(x,'largeProjects')).length;
}
function withMarker(callback:(...args:Parameters<typeof autonomy.handleAutonomy>)=>ReturnType<typeof autonomy.handleAutonomy>,allow=()=>true){
 const original=autonomy.handleAutonomy;
 vi.spyOn(autonomy,'handleAutonomy').mockImplementation((...args)=>{
  if(args[1].type!=='fixture.marker'||args[1].marker!=='wild-raid-draft')return original(...args);
  const w=args[0],prior=w.autonomy;
  w.autonomy=allow()?{version:1,agents:[],accepted:0,rejected:0}:undefined;
  try{return callback(...args);}finally{if(prior===undefined)delete w.autonomy;else w.autonomy=prior;}
 });
}
it('replays the same wild raid and preserves the source world, arrival and subsequent reports',async()=>{
 const {w,c,q}=fixture(),before=structuredClone(w),count=probe();let allow=true;
 withMarker((world,e,s,submit)=>autonomy.submitAutonomous(world,s,e,c.ownerFactionId,[q],submit),()=>allow);
 const proposed=await advanceFormalCooperative(w,w.time+1);
 expect(count()).toBe(1);expect(proposed.world.cities.find(x=>x.id===c.id)!.military!.units.militia).toBe(125);
 allow=false;
 const original=await advanceFormalCooperative(w,w.time+1);
 expect(count()).toBe(1);expect(proposed).toEqual(original);expect(w).toEqual(before);
 const arrival=proposed.world.events.find(e=>e.type==='army.arrive')!;
 expect(arrival).toBeDefined();
 expect(advanceFormal(proposed.world,arrival.at)).toEqual(advanceFormal(original.world,arrival.at));
},30_000);
it('rejection after private army and origin writes never leaks into the source or accepts another order',()=>{
 const {w,c,q}=fixture(),before=structuredClone(w),count=probe(),apply=armies.applyArmyCommand;
 vi.spyOn(armies,'applyArmyCommand').mockImplementation((...args)=>{apply(...args);throw new RuleViolation('fixture after writes');});
 withMarker((world,_e,s,submit)=>{
  world.events=s.snapshot();const previous=structuredClone(world);
  const a=submit(world,order(world,q,'wild-raid-rollback',c.ownerFactionId));
  expect(a.ack?.reason).toBe('fixture after writes');expect(a.world).toBe(world);expect(world).toEqual(previous);return [];
 });
 const result=advanceFormal(w,w.time+1);
 expect(count()).toBe(1);expect(result.world.armies).toEqual(before.armies);expect(w).toEqual(before);
},30_000);
it('does not use the offline private raid draft during ordinary play',()=>{
 const {w,c,q}=fixture(),count=probe();w.clockMode='foreground';
 withMarker((world,_e,s,submit)=>{world.events=s.snapshot();const result=submit(world,order(world,q,'wild-raid-foreground',c.ownerFactionId));expect(result.ack?.status).toBe('committed');return [];});
 advanceFormal(w,w.time+1);expect(count()).toBe(0);
},30_000);
it('rejects a stale wild-site generation without changing the army, city, or event queue',()=>{
 const {w,c,q}=fixture(),before=structuredClone(w),count=probe();
 if(q.target.kind!=='wild')throw new Error('Expected fixture wild site');
 q.target.generation++;
 withMarker((world,_e,s,submit)=>{
  world.events=s.snapshot();
  const previous=structuredClone(world);
  const result=submit(world,order(world,q,'wild-raid-stale-generation',c.ownerFactionId));
  expect(result.ack?.reason).toContain('世代');
  expect(result.world).toBe(world);
  expect(world).toEqual(previous);
  return [];
 });
 advanceFormal(w,w.time+1);
 expect(count()).toBe(1);
 expect(w).toEqual(before);
},30_000);
