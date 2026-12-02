// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {make,researchCity} from '../formal/developmentTestSupport';
import {UNIT_CATALOG} from '../formal/unitCatalog';
import {ArmyView} from './DevelopmentViews';

for(const mobile of [true,false])it(`rounds the pikeman attack only in the ${mobile?'mobile dialog':'desktop list and dialog'}`,async()=>{
 const world=make(),city=researchCity(world),unit=UNIT_CATALOG.pikeman;
 const raw=unit.attack;
 expect(raw).toBe(6.8999999999999995);
 world.factions[0].techIds.push(unit.eliteTech!);
 city.economy!.milestones.push(unit.milestone);
 const box=document.createElement('div'),root=createRoot(box),issue=vi.fn();
 document.body.append(box);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 try{
  await act(async()=>root.render(<ArmyView world={world} city={city} issue={issue} busy={false} mobile={mobile}/>));
  const row=box.querySelector<HTMLElement>('[data-recruit-line="spearman"]')!;
  if(!mobile)expect(row.querySelector('.unit-stats')?.textContent).toContain('攻 7 · 近防 1 · 遠防 1 · 速 45');
  await act(async()=>(mobile?row:row.querySelector('button')!).click());
  const dialog=box.querySelector('dialog')!;
  expect(dialog.querySelector('.unit-stats')?.textContent).toContain('攻 7 · 近防 1 · 遠防 1 · 速 45');
  expect(dialog.querySelector('details .unit-stats')?.textContent).toContain('攻 7 · 近防 1 · 遠防 1 · 速 45');
  expect(dialog.textContent).not.toContain(String(raw));
  expect(unit.attack).toBe(raw);
  expect(issue).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());box.remove();vi.unstubAllGlobals();}
});
