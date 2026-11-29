// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {commit,make,researchCity} from '../formal/developmentTestSupport';
import {UNIT_CATALOG,UNIT_LINES} from '../formal/unitCatalog';
import {displayClock} from './liveClock';
import {recruitmentConditions} from './cityActions';
import {recruitmentLines} from './recruitmentLines';
import {ArmyView} from './DevelopmentViews';

function fixture(){
 const w=make(),city=researchCity(w),f=w.factions[0],elite=UNIT_CATALOG.swordsman;
 city.military!.units={militia:1000,swordsman:300,'modern.militia':100};
 return {w,city,f,elite};
}
it('picks the highest unlocked city tier and never bundles its underlying IDs',()=>{
 const {w,city,f,elite}=fixture();
 const card=()=>recruitmentLines(w,city).find(l=>l.id==='militia')!;
 expect(card()).toMatchObject({definition:{id:'militia'},commandId:'militia',counts:{ordinary:1000,elite:300,modern:100,total:1400}});
 f.techIds.push(elite.eliteTech!);
 expect(card().definition.id).toBe('militia');
 city.economy!.milestones.push(elite.milestone);
 expect(card()).toMatchObject({definition:{id:'swordsman'},commandId:'militia'});
 expect(recruitmentConditions(w,city,card().commandId,2).d.id).toBe('swordsman');
 f.reverseEngineering=['modern.militia'];
 expect(card()).toMatchObject({definition:{id:'modern.militia'},commandId:'modern.militia'});
 expect(recruitmentLines(w,city).find(l=>l.id==='spearman')!.definition.era).not.toBe('modern');
 city.stock.food=0;
 expect(card().commandId).toBe('modern.militia');
 delete city.buildings[UNIT_CATALOG['modern.militia'].producer];
 expect(card().unlocks).not.toHaveLength(0);
 expect(card().definition.era).not.toBe('modern');
});
for(const mobile of [false,true])it(`shows one stable card per line on ${mobile?'mobile':'desktop'} and keeps the chosen old ID read-only`,async()=>{
 const {w,city,f}=fixture(),issue=vi.fn(),box=document.createElement('div'),root=createRoot(box);
 f.reverseEngineering=['modern.militia'];
 document.body.append(box);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 try{
  await act(async()=>root.render(<ArmyView world={w} city={city} issue={issue} busy={false} mobile={mobile}/>));
  expect(Array.from(box.querySelectorAll('[data-recruit-line]'),e=>e.getAttribute('data-recruit-line'))).toEqual([...UNIT_LINES]);
  const card=box.querySelector<HTMLElement>('[data-recruit-line="militia"]')!;
  expect(card.querySelector('[data-garrison-line-counts]')?.textContent).toContain('一般 1,000／精銳 300／現代 100 · 合計 1,400');
  await act(async()=>(mobile?card:card.querySelector('button')!).click());
  const details=box.querySelector<HTMLSelectElement>('select[aria-label="兵種明細"]')!;
  expect([...details.options].map(o=>o.value)).toEqual(['militia','swordsman','modern.militia']);
  await act(async()=>{details.value='swordsman';details.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(box.querySelector('dialog')!.textContent).toContain('（swordsman）');
  await act(async()=>box.querySelector<HTMLButtonElement>('dialog button.primary')!.click());
  expect(issue).toHaveBeenCalledExactlyOnceWith({type:'military.recruit',cityId:city.id,unitId:'modern.militia',count:1});
 }finally{await act(async()=>root.unmount());box.remove();displayClock.stop();vi.unstubAllGlobals();}
});

it('keeps the original queued ID, costs and duration when the card unlocks later',()=>{
 const {w,city,elite}=fixture(),next=commit(w,{type:'military.recruit',cityId:city.id,unitId:'militia',count:8}),c=next.cities[0];
 const original=structuredClone(c.military!.queue[0]);
 next.factions[0].techIds.push(elite.eliteTech!);
 c.economy!.milestones.push(elite.milestone);
 next.factions[0].reverseEngineering=['modern.militia'];
 expect(recruitmentLines(next,c).find(l=>l.id==='militia')!.commandId).toBe('modern.militia');
 expect(c.military!.queue[0]).toEqual(original);
 expect(original.unitId).toBe('militia');
});

for(const mobile of [false,true])it(`keeps a captured castle's source, mixed guards and old batch on ${mobile?'mobile':'desktop'}`,async()=>{
 const {w,city,f}=fixture();
 const owner=f.civilizationId,source=owner==='civ_byzantium'?'civ_frankia':'civ_byzantium';
 const guard='guard.'+source,ownerGuard='guard.'+owner,elite='elite.'+guard,modern='modern.'+guard;
 city.castleCivilizationId=source;
 city.military!.units={[ownerGuard]:5,[guard]:7,[elite]:3,[modern]:2};
 const next=commit(w,{type:'military.recruit',cityId:city.id,unitId:guard,count:4}),captured=next.cities[0];
 const faction=next.factions[0],oldBatch=structuredClone(captured.military!.queue);
 faction.techIds.push(UNIT_CATALOG[elite].eliteTech!);
 captured.economy!.milestones.push(UNIT_CATALOG[elite].milestone);
 faction.reverseEngineering=['modern.militia','modern.'+ownerGuard];
 const line=()=>recruitmentLines(next,captured).find(l=>l.id==='guard')!;
 expect(line()).toMatchObject({commandId:guard,definition:{id:elite},counts:{ordinary:12,elite:3,modern:2,total:17}});
 faction.reverseEngineering=[modern];
 expect(line()).toMatchObject({commandId:modern,definition:{id:modern}});
 expect(recruitmentLines(next,captured).find(l=>l.id==='militia')!.definition.era).not.toBe('modern');
 const issue=vi.fn(),box=document.createElement('div'),root=createRoot(box);
 document.body.append(box);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 try{
  await act(async()=>root.render(<ArmyView world={next} city={captured} issue={issue} busy={false} mobile={mobile}/>));
  const card=box.querySelector<HTMLElement>('[data-recruit-line="guard"]')!;
  expect(card.textContent).toContain(UNIT_CATALOG[modern].name);
  expect(card.querySelector('[data-garrison-line-counts]')?.textContent).toContain('一般 12／精銳 3／現代 2 · 合計 17');
  await act(async()=>(mobile?card:card.querySelector('button')!).click());
  const dialog=box.querySelector('dialog')!,details=dialog.querySelector<HTMLSelectElement>('select[aria-label="兵種明細"]')!;
  expect([...details.options].find(o=>o.value===ownerGuard)?.text).toContain('5 名');
  expect([...details.options].find(o=>o.value===elite)?.text).toContain('3 名');
  await act(async()=>{details.value=ownerGuard;details.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(dialog.textContent).toContain(`（${ownerGuard}） · 本城 5 名`);
  await act(async()=>dialog.querySelector<HTMLButtonElement>('button.primary')!.click());
  expect(issue).toHaveBeenCalledExactlyOnceWith({type:'military.recruit',cityId:captured.id,unitId:modern,count:1});
  expect(captured.military!.queue).toEqual(oldBatch);
  expect(oldBatch[0].unitId).toBe(guard);
 }finally{await act(async()=>root.unmount());box.remove();displayClock.stop();vi.unstubAllGlobals();}
});

it('keeps the released base carry display for a zero-load unit and both supply vehicles',async()=>{
 const {w,city,f}=fixture(),box=document.createElement('div'),root=createRoot(box);
 const zero=UNIT_LINES.filter(id=>id!=='guard').find(id=>UNIT_CATALOG[id].carry===0)!;
 expect(zero).toBeDefined();
 expect(UNIT_CATALOG.baggage.carry).toBeGreaterThan(0);
 expect(UNIT_CATALOG['modern.baggage'].carry).toBeGreaterThan(0);
 f.reverseEngineering=['modern.baggage'];
 document.body.append(box);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 try{
  await act(async()=>root.render(<ArmyView world={w} city={city} issue={vi.fn()} busy={false} mobile={false}/>));
  const carry=(id:string)=>UNIT_CATALOG[id].carry.toLocaleString('zh-TW');
  expect(box.querySelector(`[data-recruit-line="${zero}"]`)?.textContent).toContain('每名基礎負重 0');
  const bag=box.querySelector<HTMLElement>('[data-recruit-line="baggage"]')!;
  expect(bag.textContent).toContain('每名基礎負重 '+carry('modern.baggage'));
  await act(async()=>bag.querySelector('button')!.click());
  const details=box.querySelector<HTMLSelectElement>('select[aria-label="兵種明細"]')!;
  await act(async()=>{details.value='baggage';details.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(details.closest('details')?.textContent).toContain('每名基礎負重 '+carry('baggage'));
 }finally{await act(async()=>root.unmount());box.remove();displayClock.stop();vi.unstubAllGlobals();}
});

for(const tier of ['elite','modern'] as const)it(`requires review when an open 0050-person order changes to ${tier}`,async()=>{
 const {w,city,f,elite}=fixture(),box=document.createElement('div'),root=createRoot(box),issue=vi.fn();
 document.body.append(box);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const render=(world:typeof w)=>root.render(<ArmyView world={world} city={world.cities[0]} issue={issue} busy={false} mobile/>);
 try{
  await act(async()=>render(w));
  await act(async()=>box.querySelector<HTMLButtonElement>('[data-recruit-line="militia"]')!.click());
  const dialog=box.querySelector('dialog')!,input=dialog.querySelector<HTMLInputElement>('input[aria-label="招募數量"]')!;
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'0050');input.dispatchEvent(new Event('input',{bubbles:true}));});
  expect(input.value).toBe('0050');
  const next=structuredClone(w);
  if(tier==='elite'){next.factions[0].techIds=[...f.techIds,elite.eliteTech!];next.cities[0].economy!.milestones.push(elite.milestone);}
  else next.factions[0].reverseEngineering=['modern.militia'];
  await act(async()=>render(next));
  const button=dialog.querySelector<HTMLButtonElement>('button.primary')!;
  expect(input.value).toBe('0050');
  const effective=tier==='elite'?elite:UNIT_CATALOG['modern.militia'];
  await act(async()=>button.click());
  expect(issue).not.toHaveBeenCalled();
  expect(dialog.textContent).toContain(effective.name);
  expect(button.textContent).toContain(effective.name);
  await act(async()=>button.click());
  expect(issue).toHaveBeenCalledExactlyOnceWith({type:'military.recruit',cityId:city.id,unitId:tier==='elite'?'militia':'modern.militia',count:50});
 }finally{await act(async()=>root.unmount());box.remove();displayClock.stop();vi.unstubAllGlobals();}
});
