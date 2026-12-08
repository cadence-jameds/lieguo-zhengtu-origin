import { afterEach, expect, it, vi } from 'vitest';
import { make } from './developmentTestSupport';
import { projectId } from './ids';
import type { FormalWorld, WildSite } from './model';
import { invalidateSpatial, spatial } from './spatial';
import * as terrain from './terrain';
import { respawnWild } from './wildLifecycle';

// The prior algorithm sorted all 1,024 tiles before finding the first legal one.
// Use that deliberately different implementation as the compatibility oracle.
function sortedCoordinate(w:FormalWorld, site:WildSite) {
 const index=spatial(w), home=Math.floor(site.spawnSlot/3), salt=site.spawnSlot+(site.generation+1)*433;
 const quota=(r:number)=>w.worldLayer!.wildSites.filter(s=>s.phase==='active'&&s.region===r).length>=3;
 const distance=(r:number)=>Math.hypot(r%12-home%12,Math.floor(r/12)-Math.floor(home/12));
 const regions=Array.from({length:144},(_,i)=>i).sort((a,b)=>Number(quota(a))-Number(quota(b))||distance(a)-distance(b)||a-b);
 for(const r of regions){
  const points=Array.from({length:1024},(_,n)=>({x:r%12*32+n%32,y:Math.floor(r/12)*32+Math.floor(n/32)}));
  points.sort((a,b)=>terrain.seedHash(w.seed,a.x,a.y,salt)-terrain.seedHash(w.seed,b.x,b.y,salt)||a.y-b.y||a.x-b.x);
  const p=points.find(({x,y})=>{
   const cell=index.at(x,y);
   return terrain.buildable(terrain.terrainAt(w,x,y))&&!cell.city&&!cell.site&&!cell.reservation;
  });
  if(p)return {...p,region:r};
 }
 return undefined;
}
function fixture(seed:number,generation:number) {
 const w=make();w.seed=seed;
 const site=w.worldLayer!.wildSites[0];
 site.phase='cooldown';site.generation=generation;
 invalidateSpatial(w);
 return {w,site};
}
afterEach(()=>vi.restoreAllMocks());
it('keeps the sorted coordinate across seeds and respawn generations',()=>{
 for(const seed of [0,3,982173,2147483647])for(const generation of [1,7,15,21]){
  const {w,site}=fixture(seed,generation);
  const expected=sortedCoordinate(w,site);
  expect(expected).toBeDefined();
  respawnWild(w,site);
  expect(site).toMatchObject({...expected,generation:generation+1,phase:'active'});
 }
},15000);
it('skips a full home region and keeps y/x order across ties, water and reservations',()=>{
 const {w,site}=fixture(13021,0);
 site.spawnSlot=0;
 w.worldLayer!.wildSites.filter(s=>s.phase==='active').forEach((s,i)=>{s.region=i<3?0:143;});
 invalidateSpatial(w);
 const hash=terrain.seedHash,originalTerrain=terrain.terrainAt;
 vi.spyOn(terrain,'seedHash').mockImplementation((s,x,y,salt)=>salt===433?17:hash(s,x,y,salt));
 vi.spyOn(terrain,'terrainAt').mockImplementation((world,x,y)=>y===0&&x>=32&&x<=60?(x===60?'water':'land'):originalTerrain(world,x,y));
 const index=spatial(w);
 for(let x=32;x<60;x++){
  const cell=index.at(x,0);
  if(!cell.city&&!cell.site&&!cell.reservation)index.reserve(x,0,projectId('wild-respawn-reserved-'+x));
 }
 const expected=sortedCoordinate(w,site);
 expect(expected?.region).toBe(1);
 respawnWild(w,site);
 expect(site).toMatchObject(expected!);
 expect(site.y>0||site.x>60).toBe(true);
});
it('fails without changing the site when no tile is legal',()=>{
 const {w,site}=fixture(3,3);
 const before=structuredClone(w);
 vi.spyOn(terrain,'buildable').mockReturnValue(false);
 expect(()=>respawnWild(w,site)).toThrow('No legal wild respawn coordinate');
 expect(w).toEqual(before);
},15000);
