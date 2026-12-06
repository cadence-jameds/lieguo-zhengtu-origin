import {afterEach,expect,it,vi} from 'vitest';
import * as armies from './armies';
import * as autonomy from './autonomy';
import {ensureCommandFacts} from './commandEvidence';
import {make,order} from './developmentTestSupport';
import {RuleViolation} from './economy';
import {eventId,sequenceKey} from './ids';
import {advanceFormal,advanceFormalCooperative} from './reducer';
import {route} from './routing';
import {invalidateSpatial} from './spatial';
import {inheritMilitaryPower} from './militaryPower';
import type {FormalCommand,FormalWorld} from './model';

afterEach(()=>vi.restoreAllMocks());
function setup(mission:'raid'|'scout',state:'expired'|'active'|'boundary'|'absent'='expired'){
 const w=make(), c=w.cities.find(c=>c.ownerFactionId!==w.playerFactionId)!;
 const f=w.factions.find(f=>f.id===c.ownerFactionId)!;
 if(state==='absent')delete f.protectionUntil;
 else f.protectionUntil=state==='active'?w.time+60_000:state==='boundary'?w.time+1:0;
 c.military!.units={militia:200,scout:9};
 const target=w.cities.find(t=>{if(t.ownerFactionId===c.ownerFactionId||!armies.hostileAllowed(w,c.ownerFactionId,t.ownerFactionId))return false;try{return !!route(w,c,t);}catch{return false;}})!;
 expect(target).toBeDefined();
 const p:FormalCommand={type:'army.dispatch',cityId:c.id,mission,target:{kind:'city',cityId:target.id},units:mission==='raid'?{militia:75}:{scout:5},...(mission==='scout'?{scoutMode:'resources-army' as const}:{})};
 w.clockMode='offline';ensureCommandFacts(w);
 w.events.push({type:'fixture.marker',at:w.time+1,marker:'city-scout-probe',id:eventId(sequenceKey(w.sequences.event++))});
 return {w,c,p,f};
}
function observe(propose:()=>boolean,run:(w:FormalWorld,attempt:(payload:FormalCommand)=>ReturnType<Parameters<typeof autonomy.handleAutonomy>[3]>)=>void){
 const inner=autonomy.handleAutonomy;
 vi.spyOn(autonomy,'handleAutonomy').mockImplementation((...args)=>{
  if(args[1].type!=='fixture.marker'||args[1].marker!=='city-scout-probe')return inner(...args);
  const [w,,scheduler,submit]=args;
  const prior=w.autonomy;w.autonomy=propose()?{version:1,agents:[],accepted:0,rejected:0}:undefined;
  try{
   w.events=scheduler.snapshot();
   let reports:ReturnType<typeof submit>['reports']=[];
   run(w,p=>{
    const t=submit(w,order(w,p,'candidate-city-dispatch',w.cities.find(c=>c.id===('cityId' in p?p.cityId:undefined))!.ownerFactionId));
    if(t.ack?.status==='committed'){Object.assign(w,t.world);inheritMilitaryPower(t.world,w);invalidateSpatial(w);scheduler.replace(w.events);reports=t.reports;}
    return t;
   });
   return reports;
  }finally{if(prior===undefined)delete w.autonomy;else w.autonomy=prior;}
 });
}
function count(){
 const f=vi.spyOn(globalThis,'structuredClone');
 return ()=>f.mock.calls.filter(([x])=>x&&typeof x==='object'&&Object.hasOwn(x,'city')&&Object.hasOwn(x,'victory')&&Object.hasOwn(x,'largeProjects')).length;
}
for(const [mission,state] of [['raid','expired'],['scout','expired'],['scout','boundary'],['raid','absent']] as const)it(`identical ${mission} dispatch and arrival with ${state} protection`,async()=>{
 const {w,c,p}=setup(mission,state),original=structuredClone(w),seen=count();let fast=true;
 observe(()=>fast,(_draft,attempt)=>{const t=attempt(p);expect(t.ack?.status,t.ack?.reason).toBe('committed');});
 const a=await advanceFormalCooperative(w,w.time+1);expect(seen()).toBe(1);
 fast=false;
 const b=await advanceFormalCooperative(w,w.time+1);expect(seen()).toBe(1);
 expect(w).toEqual(original);
 expect(a).toEqual(b);
 const depart=a.world.armies.find(x=>x.ownerFactionId===c.ownerFactionId)!;
 expect(depart).toBeDefined();
 const wave=a.world.events.find(x=>x.type==='army.arrive'&&x.armyId===depart.id)!;
 expect(advanceFormal(a.world,wave.at)).toEqual(advanceFormal(b.world,wave.at));
},30_000);
it('keeps active protection on the wide path and produces the normal early termination report',async()=>{
 const {w,p,f}=setup('scout','active'),original=structuredClone(w),seen=count();
 observe(()=>true,(_draft,attempt)=>{const t=attempt(p);expect(t.ack?.status,t.ack?.reason).toBe('committed');});
 const a=await advanceFormalCooperative(w,w.time+1);expect(seen()).toBe(0);
 expect(w).toEqual(original);
 expect(a.world.factions.find(x=>x.id===f.id)?.protectionEnded?.reason).toBe('偵察其他領主城市');
 expect(a.reports.some(x=>x.ownerFactionId===f.id&&x.title.includes('保護提前解除'))).toBe(true);
},30_000);
it('rejection after army writes leaves the narrow source and schedule unchanged',async()=>{
 const {w,p}=setup('raid'),original=structuredClone(w),seen=count(),apply=armies.applyArmyCommand;
 vi.spyOn(armies,'applyArmyCommand').mockImplementation((...a)=>{apply(...a);throw new RuleViolation('fixture rollback');});
 observe(()=>true,(draft,attempt)=>{const saved=structuredClone(draft);const t=attempt(p);expect(t.ack?.reason).toBe('fixture rollback');expect(t.world).toBe(draft);expect(draft).toEqual(saved);});
 const a=await advanceFormalCooperative(w,w.time+1);expect(seen()).toBe(1);expect(w).toEqual(original);expect(a.world.armies).toEqual(original.armies);
},30_000);
