import type {BuildingKind} from './formal/catalogB3';
import {trainingSlotsUsed} from './formal/trainingSlots';
import {memo} from 'react';
import type {WorldRead} from './presentationModel';
import type {GovernanceBase} from './governanceAdmission';
import {GovernorControls} from './presentation/GovernanceView';
import {QUEUE_CAPACITY} from './formal/economy';
import {buildingRequirements} from './formal/buildingDetailData';
import {BuildingDetail,BuildingPrerequisiteSummary,buildingPrerequisiteLabel} from './presentation/BuildingDetail';
import {useConstructionPreviews,PreviewStatus} from './presentation/useConstructionPreviews';
import type {PreviewTarget} from './constructionPreviewProtocol';
import {useCallback,useEffect,useMemo,useState} from 'react';
import type {FormalCommand} from './formal/model';
import type {CityId} from './formal/ids';
import {administrationMultiplier,citySnapshot,cityTitle,constructionConcurrency,growPopulation,offeringPerHour,HOUR,MILESTONES} from './formal/economy';
import {BUILDING_CATALOG,buildingLevel,storageCapacity,protection,FIELD_PRODUCTION} from './formal/catalogB3';
import {resourceKeys} from './formal/model';
import {CityScenes} from './presentation/CityScenes';
import {CityQueues} from './presentation/CityQueues';
import {FormalBuildingSprite,FormalResourceSprite} from './presentation/Art';
import {Dialog,Cost,fmt,clock,realTime} from './presentation/UI';
import {Countdown} from './presentation/LiveValues';
import {useLiveCity} from './presentation/liveClock';
import {AGE_NAMES,LABELS,FIELD_NAMES,FIELD_ALIAS,cityPresentation} from './presentation/artMap';
import {BUILDING_CATEGORIES,BUILDING_DESCRIPTIONS,constructionAction,newBuildingKey,availableBuildings} from './presentation/cityActions';

type Selection={key:string;slot?:number}|{field:number}|{emptySlot:number}|{wall:true};
function FormalCityPanel({world,cityId,issue,busy,mobile=false,onRename,centerRequest=0,onCenterOpened,buildingRequest,onBuildingOpened,onNavigate}:{world:WorldRead;cityId:CityId;issue:(p:FormalCommand,base?:GovernanceBase)=>void|Promise<boolean>;busy:boolean;mobile?:boolean;onRename?:()=>void;centerRequest?:number;onCenterOpened?:()=>void;buildingRequest?:BuildingKind;onBuildingOpened?:()=>void;onNavigate?:(view:'army'|'research')=>void}){
 const [governorCity,setGovernorCity]=useState<CityId|null>(null);
 useEffect(()=>{setGovernorCity(null);setSelection(null);},[cityId,world.campaignId]);
 const [noSlot,setNoSlot]=useState<BuildingKind>();
 const [townRequest,setTownRequest]=useState(0);
 const [district,setDistrict]=useState<'town'|'outskirts'>('outskirts');
 const [selection,setSelection]=useState<Selection|null>(null),[category,setCategory]=useState<string>('civil');
 useEffect(()=>{if(centerRequest>0){setDistrict('town');setSelection({key:'center'});onCenterOpened?.();}},[centerRequest,onCenterOpened]);
 const sceneCity=useMemo(()=>citySnapshot(world,cityId),[world,cityId]),c=useLiveCity(world,sceneCity,selection!==null);
 const openPrerequisite=useCallback((kind:BuildingKind)=>{
  if(!sceneCity)return;
  setGovernorCity(null);setNoSlot(undefined);setDistrict('town');setTownRequest(n=>n+1);
  if(kind==='wall'){setSelection({wall:true});return;}
  const lots=cityPresentation(world,sceneCity).lots;
  const existing=lots.filter(l=>l.kind===kind&&l.key).sort((a,b)=>b.level-a.level)[0];
  if(existing?.key){setSelection({key:existing.key});return;}
  const free=lots.find(l=>l.slot>=0&&!l.key&&!l.job);
  if(!free){setSelection(null);setNoSlot(kind);return;}
  setSelection({key:newBuildingKey(sceneCity,kind),slot:free.slot});
 },[world,sceneCity]);
 useEffect(()=>{if(buildingRequest&&sceneCity){openPrerequisite(buildingRequest);onBuildingOpened?.();}},[buildingRequest,sceneCity,openPrerequisite,onBuildingOpened]);
 const selectBuilding=useCallback((key?:string,slot?:number)=>(setSelection(key?{key}:{emptySlot:slot!})),[]),selectField=useCallback((field:number)=>setSelection({field}),[]),selectWall=useCallback(()=>setSelection({wall:true}),[]);
 const previewTargets:PreviewTarget[]=!c||!selection?[]:'emptySlot' in selection?availableBuildings(c,category).map(kind=>({key:newBuildingKey(c,kind),slot:selection.emptySlot})):'field' in selection?[{field:selection.field}]:[];
 const previews=useConstructionPreviews(world,c?.id,previewTargets);
 if(!c?.economy||!sceneCity)return null;
 const p=cityPresentation(world,c),cap=storageCapacity(c),work=c.integrationWorkHours??0,totalWork=c.integrationTotalWorkHours,eta=work*administrationMultiplier(world,c.ownerFactionId)*HOUR,nextMilestone=MILESTONES.find(n=>!c.economy!.milestones.includes(n)),growth=growPopulation(c.population,c.housing,buildingLevel(c,'monastery'),1)-c.population,full=resourceKeys.filter(r=>c.stock[r]+c.economy!.reservedIncoming[r]>=cap),target=selection&&('key' in selection||'field' in selection)?selection:selection&&'wall' in selection?{key:'wall'}:null,action=target?constructionAction(world,c,target):null;
 const build=(key:string,slot?:number)=>{issue({type:'building.upgrade',cityId,key,...(slot===undefined?{}:{slot})});setSelection(null);};
 return <section className="formal-city-panel"><CityScenes townRequest={townRequest} onRename={onRename} onGovernor={()=>{setSelection(null);setGovernorCity(cityId);}} onDistrictChange={setDistrict} world={world} city={sceneCity} mobile={mobile} onBuilding={selectBuilding} onField={selectField} onWall={selectWall}/>
 {noSlot&&<p role="status"><strong>{LABELS[noSlot]}</strong>：本城沒有可用建地。</p>}
 <details className="city-overview" open={mobile?undefined:true}><summary>城市概況 · {fmt(c.population)} / {fmt(c.housing)} 人 · 建造 {c.economy.construction.length}/{QUEUE_CAPACITY} · 訓練 {trainingSlotsUsed(world,c)}/{QUEUE_CAPACITY}</summary><div className="city-stats formal-city-stats">
 <div><span>人口與住房</span><strong>{fmt(c.population)} / {fmt(c.housing)}</strong><small>自然成長 +{growth.toFixed(1)}／世界時</small><div className="meter"><span style={{width:Math.min(100,c.population/c.housing*100)+'%'}}/></div></div>
 <div><span>城市規模</span><strong>{cityTitle(c.population)}</strong><small>{c.cityPromotionCompleted?'City 正式晉升完成':c.economy.promotion?<>City 晉升中 · <Countdown at={c.economy.promotion.startedAt+c.economy.promotion.durationMs} world={world}/></>:'City 尚未正式晉升'}</small></div>
 <div><span>城市狀態</span><strong>{work>0?'統治初定':'治理完成'}</strong>{work>0?<><small>ETA {clock(eta)} · 資源田與信仰奉獻 ×0.40</small>{totalWork!==undefined&&totalWork>0&&<div className="meter" role="progressbar" aria-label="統治初定完成度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((1-work/totalWork)*100)}><span style={{width:Math.max(0,1-work/totalWork)*100+'%'}}/></div>}<small>剩餘工作 {work.toFixed(2)} 時</small></>:<small>資源田按本城建築與勢力科技結算</small>}<small>城牆 Lv{p.wall}</small></div>
 <div><span>每類倉儲</span><strong>{fmt(cap)}</strong><small>地庫保護 {fmt(protection(c))}／類</small><small className={full.length?'negative':''}>{full.length?full.map(r=>LABELS[r]).join('／')+'已滿倉':'庫存尚有空間'}</small><small>已用建地 {Object.keys(c.economy.slots).length}/15</small></div>
 <div><span>修道院信仰奉獻</span><strong>{fmt(offeringPerHour(c))} 金／世界時</strong><small>依實際人口；不受鑄幣所與採礦科技加成</small><small>受本城倉庫容量限制，溢出不保留</small></div>
 <div><span>人口里程碑</span><strong>{nextMilestone?fmt(nextMilestone):'全部達成'}</strong><small>{nextMilestone?'下一個永久里程碑':'永久資格已取得'}</small><small>同時施工 {constructionConcurrency(c)} · 同時訓練 {c.economy.milestones.includes(20000)?2:1}</small><small>15k解鎖第二施工 · 20k解鎖第二訓練</small></div>
 </div><CityQueues world={world} city={c} issue={issue} busy={busy}/></details>
 <details className="plot-register"><summary>{district==='town'?'城內建築名冊':'城郊資源地名冊'}</summary><div className="plot-register-grid">{district==='town'?p.lots.map(l=><button key={l.slot} onClick={()=>setSelection(l.key?{key:l.key}:{emptySlot:l.slot})}>{l.kind?LABELS[l.kind]:'空地 '+(l.slot+1)} <strong>Lv{l.level}</strong></button>):p.fields.map(f=><button key={f.slot} onClick={()=>setSelection({field:f.slot})}>{FIELD_NAMES[f.resource]} {f.slot+1} <strong>Lv{f.level}</strong></button>)}{district==='town'&&<button onClick={selectWall}>城牆 <strong>Lv{p.wall}</strong></button>}</div></details>

 {governorCity===cityId&&c.ownerFactionId===world.playerFactionId&&<Dialog title={'委任總督 · '+c.name} onClose={()=>setGovernorCity(null)}><GovernorControls key={world.campaignId+cityId} world={world} city={c} issue={issue} busy={busy}/></Dialog>}
 {selection&&<Dialog title={'emptySlot' in selection?'空地 '+(selection.emptySlot+1)+' · 建築選擇':'wall' in selection?'城門與城防':'field' in selection?FIELD_NAMES[c.fields!.find(f=>f.slot===selection.field)!.resource]+' '+(selection.field+1):LABELS[selection.key.split('.')[0]]} onClose={()=>{setSelection(null);}}>
 <PreviewStatus preview={previews}/>{'emptySlot' in selection?<><div className="build-categories" role="group" aria-label="建築分類">{BUILDING_CATEGORIES.map(cat=><button key={cat.id} aria-pressed={category===cat.id} onClick={()=>setCategory(cat.id)}>{cat.name}</button>)}</div><div className="construction-menu">{availableBuildings(c,category).length===0&&<p className="empty">此分類的建築皆已建造，可點選城內建築進行升級。</p>}{availableBuildings(c,category).map((kind,index)=>{const key=newBuildingKey(c,kind),a=constructionAction(world,c,{key}),d=BUILDING_CATALOG[kind],preview=previews.displayResults[index]?.status==='ready'?previews.displayResults[index].quote:undefined,requirements=buildingRequirements(world,c,kind,a.next),otherReasons=a.reasons.filter(reason=>!requirements.some(r=>buildingPrerequisiteLabel(r)===reason));return <article className="card build-choice" key={kind}><FormalBuildingSprite kind={kind} civ={p.civ} age={p.visualAge}/><div><div className="build-name-row"><h3><button className="build-info-name" aria-label={'查看'+LABELS[kind]+'資訊'} onClick={()=>setSelection({key,slot:selection.emptySlot})}>{LABELS[kind]}</button></h3><small>{AGE_NAMES[d.age]}時代 · 最高Lv{d.maxLevel}</small></div><p>{BUILDING_DESCRIPTIONS[kind]}</p></div><div className="build-choice-facts">{a.cost&&<Cost cost={a.cost} stock={c.stock}/>}<p>施工時間 {realTime(a.duration,world)} · 含排隊約 {preview?realTime(Math.max(world.time,preview.startsAt)+preview.durationMs-world.time,world):'—'}</p><BuildingPrerequisiteSummary items={requirements} onPrerequisite={openPrerequisite}/>{otherReasons.length>0&&<p className="unmet">{otherReasons.join('、')}</p>}</div><button className="primary" disabled={busy||!a.cost||a.reasons.length>0} onClick={()=>build(key,selection.emptySlot)}>建造{LABELS[kind]}</button></article>;})}</div></>:target&&'key' in target?<BuildingDetail key={target.key} world={world} city={c} buildingKey={target.key} slot={'slot' in target?target.slot:undefined} issue={issue} busy={busy} onDone={()=>setSelection(null)} onNavigate={onNavigate} onPrerequisite={openPrerequisite}/>:target&&'field' in target&&action?<>{(()=>{const field=c.fields!.find(f=>f.slot===target.field)!,current=field.level,jobs=c.economy!.construction.filter(j=>j.target.kind==='field'&&j.target.slot===field.slot),preview=previews.displayResults[0]?.status==='ready'?previews.displayResults[0].quote:undefined;return <><div className="building-detail"><FormalResourceSprite building={FIELD_ALIAS[field.resource]} level={current} age={p.visualAge} constructing={jobs.some(j=>j.startsAt<=world.time)} targetLevel={jobs.find(j=>j.startsAt<=world.time)?.toLevel}/><div><span className="badge">Lv{current}</span><p>為城市持續生產{LABELS[field.resource]}，零級即有產量。</p><p>基礎產量 {FIELD_PRODUCTION[current]} → {FIELD_PRODUCTION[Math.min(action.next,15)]}／世界時</p></div></div>{jobs.map(j=><div className="construction-preview card" key={j.commandId}><strong>{j.startsAt>world.time?'⏳ 排隊中':'施工中'} · Lv{j.toLevel}</strong><p>剩餘 <Countdown at={j.startsAt+j.durationMs} world={world}/></p><button disabled={busy} onClick={()=>{issue({type:'construction.cancel',cityId,constructionCommandId:j.commandId});setSelection(null);}}>取消工程</button><small>取消退款 {j.startsAt>world.time?'100%':'50%'}</small></div>)}{action.cost&&<Cost cost={action.cost} stock={c.stock}/>}<p>{action.cost?'施工時間 '+realTime(action.duration,world)+' · 含排隊約 '+(preview?realTime(Math.max(world.time,preview.startsAt)+preview.durationMs-world.time,world):'—'):'已達最高等級'}</p><p>{action.reasons.join('、')||'符合升級條件'}</p><div className="dialog-actions building-actions"><button className="primary" disabled={busy||!action.cost||action.reasons.length>0} onClick={()=>{issue({type:'field.upgrade',cityId,slot:target.field});setSelection(null);}}>升級至 Lv{action.next}</button></div></>;})()}</>:null}
 </Dialog>}
 </section>;
}

export default memo(FormalCityPanel);
