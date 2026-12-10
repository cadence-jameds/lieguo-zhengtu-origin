import {afterEach,expect,it,vi} from 'vitest';
import * as autonomy from './autonomy';
import {eventId} from './ids';
import {advanceFormal} from './reducer';
import {wonderAct,wonderWorld} from './wonderTestSupport';
import {order} from './developmentTestSupport';
import type {FormalCommand,FormalWorld} from './model';

afterEach(()=>vi.restoreAllMocks());
const resources={food:25,wood:0,stone:0,gold:0};
function payload(w:FormalWorld,kind:'wonder.ship'|'logistics.dispatch'):FormalCommand{
 return kind==='wonder.ship'
 ?{type:kind,cityId:w.cities[1].id,projectId:w.largeProjects[0].projectId,resources}
 :{type:kind,cityId:w.cities[1].id,destinationCityId:w.cities[0].id,resources};
}
function fixture(){
 let w=wonderWorld();
 w=wonderAct(w,payload(w,'wonder.ship'));
 w.clockMode='offline';
 w.events.push({type:'fixture.marker',marker:'dual-shipping',at:1,id:eventId(String(w.sequences.event++).padStart(16,'0'))});
 return w;
}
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
it('shares only audited old records, appends privately, and retains originals after arrival and return',()=>{
 const w=fixture(),before=structuredClone(w);
 let checked=false;
 install((state,e,s,submit)=>{
  const old=Object.freeze(state.largeProjects[0].shipments);
  for(const t of old){Object.freeze(t.resources);Object.freeze(t.authorizationSnapshot);Object.freeze(t);}
  const out=autonomy.submitAutonomous(state,s,e,state.playerFactionId,[payload(state,'wonder.ship')],submit);
  expect(state.largeProjects[0].shipments).not.toBe(old);
  expect(state.largeProjects[0].shipments[0]).toBe(old[0]);
  expect(old).toHaveLength(1);
  checked=true;return out;
 });
 const launched=advanceFormal(w,1).world;
 expect(checked).toBe(true);expect(w).toEqual(before);
 const done=advanceFormal(launched,Math.max(...launched.logistics!.map(x=>x.returnAt))).world;
 expect(launched.largeProjects[0].shipments.map(x=>x.phase)).toEqual(['in-transit','in-transit']);
 expect(done.largeProjects[0].shipments.map(x=>x.phase)).toEqual(['arrived','arrived']);
 expect(done.largeProjects[0].poolResources.food).toBe(50);
 expect(done.logistics).toHaveLength(0);
});
it('deep-clones an intra-project alias instead of disconnecting the old shipment',()=>{
 const w=fixture(),count=hits();let checked=false;
 install((state,_e,s,submit)=>{
  const p=state.largeProjects[0];
  const original=p.poolResources;
  p.poolResources=p.shipments[0].resources;
  try{
  state.events=s.snapshot();
  const r=submit(state,order(state,payload(state,'wonder.ship'),'wonder-same-root-alias'));
  expect(r.ack?.status).toBe('committed');
  const next=r.world.largeProjects[0];
  expect(next.poolResources).toBe(next.shipments[0].resources);
  expect(next.shipments[0]).not.toBe(p.shipments[0]);
  expect(p.shipments).toHaveLength(1);
  checked=true;return [];
  }finally{p.poolResources=original;}
 });
 advanceFormal(w,1);
 expect(checked).toBe(true);expect(count()).toBe(1);
});
