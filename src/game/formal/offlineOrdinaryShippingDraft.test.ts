import {afterEach,expect,it,vi} from 'vitest';
import * as autonomy from './autonomy';
import * as economy from './economy';
import {eventId,sequenceKey} from './ids';
import {zeroResources,type FormalCommand,type FormalWorld} from './model';
import {breakthroughWorld} from './breakthroughTestSupport';
import {advanceFormal} from './reducer';
import {wonderAct} from './wonderTestSupport';
import {order} from './developmentTestSupport';

afterEach(()=>vi.restoreAllMocks());
const resources={food:25,wood:0,stone:0,gold:0};
const dispatch=(w:FormalWorld):FormalCommand=>({type:'logistics.dispatch',cityId:w.cities[1].id,destinationCityId:w.cities[0].id,resources});
function install(callback:(...args:Parameters<typeof autonomy.handleAutonomy>)=>ReturnType<typeof autonomy.handleAutonomy>){
 const original=autonomy.handleAutonomy;
 vi.spyOn(autonomy,'handleAutonomy').mockImplementation((...args)=>{
  if(args[1].type!=='fixture.marker')return original(...args);
  const state=args[0];
  // The tiny existing wonder fixture has no 99-faction registry.
  state.autonomy={version:1,agents:[],accepted:0,rejected:0};
  try{return callback(...args);}finally{delete state.autonomy;}
 });
}
function hits(){
 const spy=vi.spyOn(globalThis,'structuredClone');
 return ()=>spy.mock.calls.filter(([x])=>x&&typeof x==='object'&&Object.hasOwn(x,'source')&&Object.hasOwn(x,'destination')&&Object.hasOwn(x,'largeProjects')).length;
}

function breakthroughFixture(){
 let w=breakthroughWorld();
 w.cities[0].stock=zeroResources();
 w.cities[1].stock={...resources,food:1000};
 w=wonderAct(w,{type:'breakthrough.ship',cityId:w.cities[1].id,projectId:w.largeProjects[1].projectId,resources});
 w.clockMode='offline';w.events.push({type:'fixture.marker',marker:'ordinary-pair-shipping',at:w.time+1,id:eventId(sequenceKey(w.sequences.event++))});
 return w;
}
it('reserves and delivers ordinary cargo separately beside real breakthrough freight',()=>{
 const w=breakthroughFixture(),before=structuredClone(w),count=hits();
 install((state,e,s,submit)=>autonomy.submitAutonomous(state,s,e,state.playerFactionId,[dispatch(state)],submit));
 const launched=advanceFormal(w,w.time+1).world;
 expect(count()).toBe(1);expect(w).toEqual(before);
 expect(launched.logistics).toHaveLength(2);
 expect(launched.logistics![0]).toEqual(before.logistics![0]);
 expect(launched.largeProjects).toEqual(before.largeProjects);
 expect(launched.cities[1].stock.food).toBeCloseTo(before.cities[1].stock.food-resources.food,2);
 expect(launched.cities[0].economy!.reservedIncoming).toEqual(resources);
 const arrived=advanceFormal(launched,launched.logistics![1].arrivalAt).world;
 expect(arrived.logistics![1].phase).toBe('returning');
 expect(arrived.cities[0].stock.food).toBeGreaterThanOrEqual(resources.food);
 expect(arrived.largeProjects[1].poolResources).toEqual(resources);
 expect(arrived.cities[0].economy!.reservedIncoming).toEqual(zeroResources());
 const returned=advanceFormal(arrived,Math.max(...arrived.logistics!.map(t=>t.returnAt))).world;
 expect(returned.logistics).toHaveLength(0);
 expect(returned.largeProjects[1].poolResources).toEqual(resources);
},120000);
it('rolls back narrowed ordinary debit, reserve, trip and pending events when dispatch rejects after writing',()=>{
 const w=breakthroughFixture(),before=structuredClone(w),count=hits(),apply=economy.applyEconomyCommand;
 vi.spyOn(economy,'applyEconomyCommand').mockImplementation((...args)=>{apply(...args);throw new economy.RuleViolation('after ordinary dispatch writes');});
 install((state,_e,s,submit)=>{
  state.events=s.snapshot();
  const shot=structuredClone(state),r=submit(state,order(state,dispatch(state),'ordinary-pair-reject'));
  expect(r.ack?.reason).toBe('after ordinary dispatch writes');
  expect(r.world).toBe(state);expect(state).toEqual(shot);return [];
 });
 const out=advanceFormal(w,w.time+1).world;
 expect(count()).toBe(1);expect(w).toEqual(before);expect(out.logistics).toEqual(before.logistics);
},120000);
it('uses the general private draft for an offline project pair requiring recapture',()=>{
 const w=breakthroughFixture(),count=hits();
 install((state,_e,s,submit)=>{
  state.largeProjects[0].wonder!.recaptureRequired=true;
  try{
   state.events=s.snapshot();
   const r=submit(state,order(state,dispatch(state),'ordinary-pair-recapture'));
   expect(r.ack?.status).toBe('committed');
  }finally{delete state.largeProjects[0].wonder!.recaptureRequired;}
  return [];
 });
 advanceFormal(w,w.time+1);
 expect(count()).toBe(0);
},120000);
