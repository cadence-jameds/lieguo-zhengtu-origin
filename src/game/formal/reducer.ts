import {observeCommandEvidence,pruneCommandEvidence} from './commandEvidence';
import {beginReplayPendingMembership,endReplayPendingMembership,appendReceipt,commandHistory,copyHistory,pendingHistory,findReceipt,originalResult,normalizeOutcomeRevisions} from './commandLedger';
import {endProtection,protectionNotice} from './protection';
import {worldPaused} from './extinction';
import {migrateV95Economy} from './economy';
import {syncGrowthTasks,captureGrowthEvent,recordGrowthEvent,recordGrowthCommand,claimGrowthReward} from './growthTasks';
import {isMissionArmy} from './combatModel';
import {chainDecision,invalidateEndgameIntel} from './endgameAI';
import {invalidateMilitaryPower,inheritMilitaryPower} from './militaryPower';
import {handleVictoryEvent,reconcileVictory} from './victory';
import {handleRepairEvent,reconcileWonders} from './wonderCondition';
import {applyCatchupCommand,handleCatchupEvent,reconcileCatchup} from './modernCatchup';
import {selectReverseEngineering} from './modernAwareness';
import {diplomacySnapshot,diplomacyChanges} from './diplomacyReports';
import {cloneWorldDraft} from './worldDraft';
import {handleGovernance,applyGovernance,retireGovernors} from './governance';
import {politicalMemory} from './aiKnowledge';
import {submitAutonomous,handleAutonomy,retireAutonomy,type Submit} from './autonomy';
import {applyBreakthroughCommand,handleBreakthroughEvent} from './breakthrough';
import {applyWonderCommand,handleWonderEvent} from './wonder';
import {reconcileExileSites,applyExtinctionCommand,resolveExtinctions,handleCraftsmanEvent} from './extinction';
import {applyPolitics,reconcilePolitics,reconcilePoliticalEvents} from './politics';
import {applyCooperation} from './cooperation';
import {configureCampaign,setClockMode} from './campaignTime';
import {configureDeveloper} from './developerCommand';
import {canonicalJSON} from './canonical';
import {eventId,reportId,sequenceKey,type CommandId,type FactionId} from './ids';
import type {CommandAck,CommandReceipt,FormalOrder,FormalReport,FormalTransition,FormalWorld,ResearchProject} from './model';
import {resourceKeys} from './model';
import {orderSchema,validateFormalWorld} from './schema';
import {withDraftShipmentSyntax} from './shipmentSyntax';
import {EventScheduler} from './scheduler';
import {runReplayQueueDraft} from './replayQueueOverlay';
import {applyEconomyCommand,handleEconomyEvent,settleCity,settleFaction,promoteCityQueues,RuleViolation} from './economy';
import {spatial} from './spatial';
import {startResearch,startAge,completeAge} from './research';
import {applyMilitaryCommand,handleMilitaryEvent} from './military';
import {applySettlementCommand,handleSettlementEvent} from './settlement';
import {runAutoLogistics,runWonderAutoSupply,setAutoLogistics} from './autoLogistics';
import {applyArmyCommand} from './armies';
import {handleCombatEvent,refreshBattleDefense} from './battles';
export function orderFingerprint(order:FormalOrder):string {
 return canonicalJSON({campaignId:order.campaignId,issuerId:order.issuerId,payload:order.payload});
}
function report(w:FormalWorld,title:string,text:string,owner:FactionId=w.playerFactionId):FormalReport {
 const sequence=w.sequences.report++;return{id:reportId(sequenceKey(sequence)),sequence,campaignId:w.campaignId,ownerFactionId:owner,at:w.time,category:'research',title,text};
}
type ReplayAdmission={offline:boolean;receipts:Map<CommandId,CommandReceipt>;indexedReceipts:number;shareAutonomy:boolean;shareCityDraft:boolean;shippingPlainGraph:boolean;shareWonderShipmentRows:boolean;shareCommandFacts:boolean;completedResearch?:WeakSet<ResearchProject>;fullCommandClone:boolean};
/** Scan once before the first replay command draft. Engine writers add fresh snapshots/records and IDs, never cross-domain objects. */
function replayClonePolicy(current:FormalWorld,offline:boolean):Pick<ReplayAdmission,'shareAutonomy'|'shareCityDraft'|'shippingPlainGraph'|'shareWonderShipmentRows'|'shareCommandFacts'|'completedResearch'|'fullCommandClone'> {
 const readonly=1,autonomy=2,mutable=4,facts=8,ownership=new WeakMap<object,number>(),owners=new WeakMap<object,number>();
 const duplicates=offline?new WeakSet<object>():undefined;
 let researchGraphPlain=true;
 let fullCommandClone=false,shareAutonomy=!!current.autonomy,shareCityDraft=true,nextOwner=0;
 const data=current.commandFacts;
 const plain=(value:unknown)=>!!value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
 let shareCommandFacts=!!(offline&&data&&plain(data)&&data.format===1&&
  Number.isSafeInteger(data.effects)&&data.effects>=0&&data.effects<Number.MAX_SAFE_INTEGER&&
  Number.isSafeInteger(data.foregroundRevision)&&data.foregroundRevision>=0&&
  [data.evidence,data.origins,data.minimumOrigins,data.governance,data.minimumGovernance].every(plain)&&
  (data.replayReservations===undefined||plain(data.replayReservations)));
 const collect=(roots:unknown[],domain:number,descend=true)=>{
  for(const root of roots){
   const owner=++nextOwner,pending=[root];
   while(pending.length){
    const value=pending.pop();if(value===null||typeof value!=='object')continue;
    const priorOwner=owners.get(value);if(priorOwner!==undefined&&priorOwner!==owner)shareCityDraft=false;else owners.set(value,owner);
    const previous=ownership.get(value)??0,owned=previous|domain;
    if(duplicates){
     if(previous)duplicates.add(value);
     // A Map/Set/etc. could hide a reference from Object.values.
     if(!plain(value)&&!(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype))researchGraphPlain=false;
    }
    // A repeated evidence node (within facts or across roots) needs the existing clone.
    if(shareCommandFacts&&((previous!==0&&owned&facts)||!plain(value)&&!Array.isArray(value)))shareCommandFacts=false;
    if((previous&domain)===domain)continue;
    ownership.set(value,owned);
    if(owned&readonly&&owned&(autonomy|mutable))fullCommandClone=true;
    if(owned&autonomy&&owned&mutable)shareAutonomy=false;
    if(descend)for(const child of Object.values(value))pending.push(child);
   }
  }
 };
 collect([current.worldLayer,pendingHistory(current),current.completionReceipts,current.combat?.receipts],readonly);
 collect([current.autonomy],autonomy);
 // Register containers separately so each city has its own owner; combat receipt rows keep their readonly domain.
 collect([current.cities,current.combat],mutable,false);
 const body={...current,ledger:undefined,cities:undefined,worldLayer:undefined,commandReceipts:undefined,completionReceipts:undefined,autonomy:undefined,combat:current.combat?{...current.combat,receipts:undefined}:current.combat};
 if(offline){delete body.commandFacts;collect([data],mutable|facts);}
 collect(Object.values(body),mutable);
 collect(current.cities,mutable);
 // Only initial completed identities are eligible. Do not trust newly completed
 // shallow spreads (their former mutable nested objects were not audited here).
 const completedResearch=duplicates&&researchGraphPlain&&!fullCommandClone?auditedCompletedResearch(current.researchProjects,duplicates,plain):undefined;
 // Reject intra-project aliases too: a reused old shipment node may be
 // reachable through a field reconciled on this same draft. Native new
 // shipment records own their resources and authorization snapshots.
 const shareWonderShipmentRows=!!duplicates&&researchGraphPlain&&!fullCommandClone&&current.largeProjects.every(project=>{
  if(project.kind!=='world-wonder')return true;
  const pending:unknown[]=[project.shipments];
  while(pending.length){
   const value=pending.pop();
   if(!value||typeof value!=='object')continue;
   if(duplicates.has(value))return false;
   for(const child of Object.values(value))pending.push(child);
  }
  return true;
 });
 return{fullCommandClone,completedResearch,shareWonderShipmentRows,shippingPlainGraph:offline&&researchGraphPlain,shareCommandFacts:shareCommandFacts&&!fullCommandClone,shareAutonomy:shareAutonomy&&!fullCommandClone,shareCityDraft:shareCityDraft&&!fullCommandClone};
}
/** Completed projects are never edited by command handlers. Keep the original
 * native graph clone if any candidate node is shared or has non-data shape. */
function auditedCompletedResearch(projects:ResearchProject[],duplicates:WeakSet<object>,plain:(value:unknown)=>boolean){
 if(!Array.isArray(projects)||Object.getPrototypeOf(projects)!==Array.prototype||duplicates.has(projects))return;
 const selected=new WeakSet<ResearchProject>();let any=false;
 for(const project of projects){
  if(!plain(project)||!['funding','researching','completed'].includes(project.phase))return;
  if(project.phase!=='completed')continue;
  const pending:unknown[]=[project];
  while(pending.length){
   const value=pending.pop();
   if(value===null||typeof value!=='object')continue;
   if(duplicates.has(value)||!plain(value)&&!(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype))return;
   for(const item of Object.values(value))pending.push(item);
  }
  selected.add(project);any=true;
 }
 return any?selected:undefined;
}
/** Only the isolated replay uses this draft. Commands never mutate worldLayer or existing receipt rows. */
function cloneReplayCommandDraft(current:FormalWorld,shareAutonomy:boolean,shareCommandFacts:boolean,completedResearch?:WeakSet<ResearchProject>):FormalWorld {
 const body:Omit<FormalWorld,'researchProjects'>&{researchProjects:(ResearchProject|undefined)[]}={...current,commandReceipts:[],completionReceipts:[]};delete body.ledger;
 if(Object.hasOwn(current,'worldLayer'))body.worldLayer=undefined;
 if(shareAutonomy)body.autonomy=undefined;
 if(shareCommandFacts)body.commandFacts=undefined;
 if(current.combat)body.combat={...current.combat,receipts:[]};
 if(completedResearch)body.researchProjects=current.researchProjects.map(p=>completedResearch.has(p)?undefined:p);
 const w=structuredClone(body) as FormalWorld;
 if(completedResearch)for(const [i,p] of current.researchProjects.entries())if(completedResearch.has(p))w.researchProjects[i]=p;
 copyHistory(current,w,true);w.completionReceipts=current.completionReceipts.slice();
 if(Object.hasOwn(current,'worldLayer'))w.worldLayer=current.worldLayer;
 if(shareAutonomy)w.autonomy=current.autonomy;
 if(shareCommandFacts)w.commandFacts=current.commandFacts;
 if(current.combat)w.combat!.receipts=current.combat.receipts.slice();
 inheritMilitaryPower(current,w);return w;
}
/** These three handlers, lazy settlement and queue promotion write only this city, sequences and political cleanup. */
const offlineReplayCityIndex=new WeakMap<FormalWorld,number>();
function cloneReplayCityDraft(current:FormalWorld,index:number,shareCommandFacts:boolean,offline:boolean):FormalWorld {
 const draft=structuredClone({city:current.cities[index],sequences:current.sequences,politics:current.politics});
 const w={...current,...(!shareCommandFacts&&current.commandFacts?{commandFacts:structuredClone(current.commandFacts)}:{}),...(current.growthTasks?{growthTasks:structuredClone(current.growthTasks)}:{}),cities:current.cities.slice(),sequences:draft.sequences,commandReceipts:[] as CommandReceipt[],completionReceipts:current.completionReceipts.slice()};
 copyHistory(current,w,true);w.cities[index]=draft.city;if(Object.hasOwn(current,'politics'))w.politics=draft.politics;
 // A V95 draft survives migration by identity. Remember only the city it actually cloned.
 if(offline&&current.economyVersion===95)offlineReplayCityIndex.set(w,index);
 inheritMilitaryPower(current,w);return w;
}
function isolatedShippingBreakthrough(current:FormalWorld,projectId?:import('./ids').ProjectId){
  if(current.largeProjects.length!==2)return;
  const project=current.largeProjects.find(x=>x.kind==='civilization-breakthrough'&&(projectId===undefined||x.projectId===projectId)),b=project?.breakthrough;
  if(!project||project.kind!=='civilization-breakthrough'||project.owner.kind!=='empire'||b?.phase!=='funding'||b.recaptureRequired||
     project.wonder||project.repair||project.catchup)return;
  const wonder=current.largeProjects.find(x=>x.projectId===b.wonderProjectId&&x!==project);
  if(!wonder||wonder.kind!=='world-wonder'||wonder.owner.kind!=='empire'||wonder.owner.empireId!==project.owner.empireId||
     wonder.initiatingCityId!==project.initiatingCityId||wonder.wonder?.phase!=='completed'||
     (wonder.wonder.integrity&&wonder.wonder.integrity!=='intact')||wonder.wonder.recaptureRequired||
     wonder.breakthrough||wonder.repair||wonder.catchup)return;
  return project;
}
/** Eligible project funding and manual logistics share the same two-city write set.
 * All post-handler project/politics/victory effects are still isolated. This
 * deliberately leaves both original gameplay and full scheduler copies intact. */
function cloneReplayShippingDraft(current:FormalWorld,order:FormalOrder,replay:ReplayAdmission):FormalWorld|undefined{
 const p=order.payload;
 if((p.type!=='wonder.ship'&&p.type!=='logistics.dispatch'&&p.type!=='breakthrough.ship')||!replay.offline||!replay.shippingPlainGraph||
    !replay.shareCityDraft||!replay.shareAutonomy||!replay.shareCommandFacts||current.economyVersion!==95)return;
 let destinationId;
 if(p.type==='wonder.ship'){
  const project=current.largeProjects[0];
  if(current.largeProjects.length!==1||project.projectId!==p.projectId||project.kind!=='world-wonder'||project.wonder?.phase!=='funding'||project.catchup||project.repair||project.breakthrough)return;
  destinationId=project.initiatingCityId;
 }else if(p.type==='breakthrough.ship'){
  // Only one linked, completed wonder and one funding breakthrough. The real
  // handler still authorizes the city/empire and checks available caravans and
  // in-transit cargo. All project, politics, victory and queue reconciliation
  // runs unchanged on the private roots below.
  const project=isolatedShippingBreakthrough(current,p.projectId);
  if(!project)return;
  destinationId=project.initiatingCityId;
 }else{
  // This first slice deliberately does not prove arbitrary project mixes.
  if((current.largeProjects.length>1||current.largeProjects.some(x=>x.kind!=='world-wonder'||x.wonder?.phase!=='funding'||x.catchup||x.repair||x.breakthrough))&&
     !isolatedShippingBreakthrough(current))return;
  destinationId=p.destinationCityId;
 }
 const source=current.cities.findIndex(c=>c.id===p.cityId),destination=current.cities.findIndex(c=>c.id===destinationId);
 if(source<0||destination<0)return;
 // Only the single funding wonder dispatch appends to this isolated ledger.
 const wonderShip=p.type==='wonder.ship'&&replay.shareWonderShipmentRows?current.largeProjects[0]:undefined;
 const {source:sourceDraft,destination:destinationDraft,...draft}=structuredClone({source:current.cities[source],destination:current.cities[destination],
  sequences:current.sequences,politics:current.politics,growthTasks:current.growthTasks,victory:current.victory,
  largeProjects:wonderShip?[{...wonderShip,shipments:[]}]:current.largeProjects});
 if(wonderShip)draft.largeProjects[0].shipments=wonderShip.shipments.slice();
 const w={...current,...draft,cities:current.cities.slice(),commandReceipts:[] as CommandReceipt[],completionReceipts:current.completionReceipts.slice()};
 for(const root of ['politics','growthTasks','victory'] as const)if(!Object.hasOwn(current,root))delete w[root];
 // Both handlers only append here. Arrival/return runs later on the adopted draft.
 if(current.logistics)w.logistics=current.logistics.slice();
 if(current.combat)w.combat={...current.combat,receipts:current.combat.receipts.slice()};
 w.cities[source]=sourceDraft;w.cities[destination]=destinationDraft;
 copyHistory(current,w,true);inheritMilitaryPower(current,w);return w;
}
/** Only AI wild raids and AI city scout/raids with already-inactive protection.
 * No protection changes or edits to existing armies. Common reconciliation
 * still runs on private project/politics/victory roots and the same scheduler. */
function cloneReplayLimitedDispatchDraft(current:FormalWorld,order:FormalOrder,replay:ReplayAdmission):FormalWorld|undefined{
 const p=order.payload;
 if(p.type!=='army.dispatch'||p.wonderPriority||
    order.issuerId===current.playerFactionId||!replay.offline||!replay.shippingPlainGraph||
    !replay.shareCityDraft||!replay.shareAutonomy||!replay.shareCommandFacts||current.economyVersion!==95)return;
 if(p.target.kind==='city'&&(p.mission==='scout'||p.mission==='raid')){
  const f=current.factions.find(x=>x.id===order.issuerId);
  // endProtection never writes the developer shield for a non-player. Also
  // use the same absent-as-zero default and leave non-finite or active cases wide.
  if(!f||!Number.isFinite(f.protectionUntil??0)||(f.protectionUntil??0)>current.time)return;
 }else if(p.target.kind!=='wild'||p.mission!=='raid')return;
 const index=current.cities.findIndex(c=>c.id===p.cityId&&c.ownerFactionId===order.issuerId);
 if(index<0)return;
 const {city,...privateRoots}=structuredClone({city:current.cities[index],sequences:current.sequences,politics:current.politics,
  growthTasks:current.growthTasks,victory:current.victory,largeProjects:current.largeProjects});
 const w={...current,...privateRoots,cities:current.cities.slice(),armies:current.armies.slice(),
  commandReceipts:[] as CommandReceipt[],completionReceipts:current.completionReceipts.slice()};
 for(const root of ['politics','growthTasks','victory'] as const)if(!Object.hasOwn(current,root))delete w[root];
 if(current.combat)w.combat={...current.combat,receipts:current.combat.receipts.slice()};
 w.cities[index]=city;
 offlineReplayCityIndex.set(w,index);
 copyHistory(current,w,true);inheritMilitaryPower(current,w);return w;
}
function cloneOrderDraft(current:FormalWorld,order:FormalOrder,replay?:ReplayAdmission):FormalWorld {
 if(!replay)return cloneWorldDraft(current);
 if(replay.fullCommandClone)return cloneWorldDraft(current);
 const type=order.payload.type;
 if(type==='army.dispatch'){const draft=cloneReplayLimitedDispatchDraft(current,order,replay);if(draft)return draft;}
 if(type==='wonder.ship'||type==='logistics.dispatch'||type==='breakthrough.ship'){const draft=cloneReplayShippingDraft(current,order,replay);if(draft)return draft;}
 if(replay.shareCityDraft&&(type==='field.upgrade'||type==='building.upgrade'||type==='military.recruit')){
  const index=current.cities.findIndex(city=>city.id===order.payload.cityId);
  if(index>=0)return cloneReplayCityDraft(current,index,replay.shareCommandFacts,replay.offline);
 }
 return cloneReplayCommandDraft(current,replay.shareAutonomy&&type!=='politics',replay.shareCommandFacts,replay.completedResearch);
}
function replayReceipt(current:FormalWorld,admission:ReplayAdmission,id:CommandId){
 if(current.ledger)return findReceipt(current,id);
 // Every replay writer appends history. Object.assign may replace the array with a copied prefix.
 for(;admission.indexedReceipts<commandHistory(current).length;admission.indexedReceipts++){
  const receipt=commandHistory(current)[admission.indexedReceipts];
  if(!admission.receipts.has(receipt.commandId))admission.receipts.set(receipt.commandId,receipt);
 }
 return admission.receipts.get(id);
}
function replaySubmit(offline:boolean):Submit {
 // Logistics/clock-only replay needs no command draft policy. Inspect the
 // actual current graph once, immediately before its first command draft;
 // receipt indexing still starts at zero and follows the same replay order.
 let admission:ReplayAdmission|undefined;
 const submit:Submit=(current,value)=>{
  if(!admission){
   admission={offline,receipts:new Map(),indexedReceipts:0,...replayClonePolicy(current,offline)};
   if(offline&&!admission.fullCommandClone)beginReplayPendingMembership(current);
  }
  return submitOrderDraft(current,value,admission);
 };
 // These audited city drafts do not inspect the materialized queue. The live
 // replay heap can journal their changes instead of serializing both sides.
 if(offline)submit.submitWithJournal=(current,order,s)=>{
  const type=order.payload.type;
  if(!admission||admission.fullCommandClone||!admission.shareCityDraft||!admission.shareAutonomy||!admission.shareCommandFacts||
     !admission.shippingPlainGraph||current.economyVersion!==95||order.issuerId===current.playerFactionId||
     !(type==='field.upgrade'||type==='building.upgrade'||type==='military.recruit')||
     !current.cities.some(c=>c.id===order.payload.cityId))return;
  return runReplayQueueDraft(s,draft=>submitOrderDraft(current,order,admission,draft),x=>x.ack?.status==='committed');
 };
 return submit;
}
/** Keep the original public validation boundary observable exactly once. */
function validateFormalDraft(w:FormalWorld){return withDraftShipmentSyntax(w,()=>validateFormalWorld(w));}
/** Pure transition; only persistence may expose the draft as committed world. */
export function submitFormalOrder(current:FormalWorld,value:unknown):FormalTransition {
 return submitOrderDraft(current,value);
}
function submitOrderDraft(current:FormalWorld,value:unknown,replay?:ReplayAdmission,journal?:EventScheduler):FormalTransition {
 const parsed=orderSchema.safeParse(value);
 if(!parsed.success)throw new Error('命令格式無效。');
 const order=parsed.data;
 const reject=(reason:string):FormalTransition=>({world:current,reports:[],ack:{commandId:order.commandId,status:'rejected',revision:current.revision,reason}});
 if(order.campaignId!==current.campaignId||!current.factions.some(f=>f.id===order.issuerId))return reject('命令不屬於目前戰役。');
 const original=originalResult(current,order.commandId);if(original){if(original.issuerId!==order.issuerId||original.fingerprint!==orderFingerprint(order))return reject('CommandId 已用於不同命令。');if(original.state!=='committed')return {world:current,reports:[],ack:structuredClone(original.ack)};}
 const fingerprint=orderFingerprint(order),receipt=replay?replayReceipt(current,replay,order.commandId):findReceipt(current,order.commandId);
 if(receipt){
  if(receipt.issuerId!==order.issuerId||receipt.fingerprint!==fingerprint)return reject('CommandId 已用於不同命令。');
  return{world:current,reports:[],ack:{commandId:order.commandId,status:receipt.disposition==='applied'?'duplicate':'rolled-back',revision:current.revision,originalRevision:receipt.committedRevision,reason:receipt.disposition==='rolled-back'?'此命令已由回復點撤銷；如需重新操作，請建立新的命令。':undefined}};
 }
 if(order.expectedRevision!==current.revision)return reject('世界版本已更新，請重新確認狀態。');
 if(order.issuedWorldTime>current.time)return reject('命令時間超前於世界。');
 if(worldPaused(current)&&!['player.rebirth','player.end'].includes(order.payload.type))return reject('滅國期間世界已暫停。');
 const w=migrateV95Economy(cloneOrderDraft(current,order,replay)),reports:FormalReport[]=[];
 if(journal){
  if(!offlineReplayCityIndex.has(w))throw Error('Expected isolated city draft');
  // A future handler needing the serialized queue must use the ordinary path.
  // Guard this draft so it cannot accidentally act on the stale event array.
  Object.defineProperty(w,'events',{configurable:true,enumerable:false,
   get(){throw Error('Journaled command read the serialized event queue');},
   set(){throw Error('Journaled command wrote the serialized event queue');},
  });
 }
 // The outer offline reducer owns commandFacts after its initial clone. A command
 // may read that graph, but only an accepted command writes evidence into it.
 const deferEvidence=replay?.shareCommandFacts===true;
 const appendOrderReceipt=()=>{
  const receipt:CommandReceipt={commandId:order.commandId,issuerId:order.issuerId,fingerprint,committedRevision:w.revision,disposition:'applied'};
  if(deferEvidence)commandHistory(w).push(receipt);else appendReceipt(w,receipt);
  return receipt;
 };
 const p=order.payload;
 let offlineDraftScheduler:EventScheduler|undefined;
 if(order.issuerId===w.playerFactionId)syncGrowthTasks(w);
 const narrowIndex=offlineReplayCityIndex.get(w);
 const narrowCity=narrowIndex===undefined?undefined:w.cities[narrowIndex];
 const city=narrowCity?.id===p.cityId?narrowCity:spatial(w).cities.get(p.cityId);
 if(p.type!=='player.rebirth'&&p.type!=='player.end'&&p.type!=='campaign.configure'&&(!city||city.ownerFactionId!==order.issuerId))return reject('只能操作自己實際控制的城市。');
 if(city&&!worldPaused(w)&&p.type!=='campaign.configure')settleCity(w,city);
 if(p.type==='player.rebirth'||p.type==='player.end'){try{const scheduler=replay?EventScheduler.forReplay(w.events):new EventScheduler(w.events);applyExtinctionCommand(w,city,order,p,scheduler);w.events=scheduler.snapshot();
 // Restore the clock only on the accepted rebirth draft, after its active scheduler is captured.
 if(p.type==='player.rebirth')setClockMode(w,'foreground');w.revision++;const receipt=appendOrderReceipt();if(!replay)validateFormalDraft(w);if(deferEvidence)observeCommandEvidence(w,receipt);return{world:w,reports,ack:{commandId:order.commandId,status:'committed',revision:w.revision}};}catch(error){if(error instanceof RuleViolation)return reject(error.message);throw error;}}
 if(!city)return reject('城市不存在。');
 if(p.type==='campaign.configure'){try{configureCampaign(w,order.issuerId,p);}catch(error){if(error instanceof RuleViolation)return reject(error.message);throw error;}}
 else if(p.type==='developer.configure'){try{configureDeveloper(w,city,p);}catch(error){if(error instanceof RuleViolation)return reject(error.message);throw error;}}
 else if(p.type==='tasks.claim'){try{claimGrowthReward(w,city,order,p);}catch(error){if(error instanceof RuleViolation)return reject(error.message);throw error;}}
 else if(p.type==='city.rename')city.name=p.name;
 else if(p.type==='research.contribute'){
  const project=w.researchProjects.find(x=>x.projectId===p.projectId);
  if(!project||project.ownerFactionId!==order.issuerId||project.phase!=='funding')return reject('此科研專案不可投入。');
  if(project.paymentMode==='single-city'&&project.initiatingCityId!==city.id)return reject('此科技只允許發起城市付款。');
  if(!resourceKeys.some(r=>p.resources[r]>0))return reject('請選擇投入資源。');
  if(resourceKeys.some(r=>p.resources[r]>city.stock[r]||p.resources[r]>project.requiredResources[r]-project.contributedResources[r]))return reject('投入量超過庫存或專案需求。');
  for(const r of resourceKeys){city.stock[r]-=p.resources[r];project.contributedResources[r]+=p.resources[r];}
  project.contributions.push({commandId:order.commandId,sourceFactionId:order.issuerId,sourceCityId:city.id,resources:{...p.resources},at:w.time});
  if(resourceKeys.every(r=>project.contributedResources[r]===project.requiredResources[r])){
   const completionEventId=eventId(sequenceKey(w.sequences.event++));
   const running:ResearchProject={...project,phase:'researching',startedAt:w.time,fundingTransitionCommandId:order.commandId,completionEventId};
   w.researchProjects[w.researchProjects.indexOf(project)]=running;
   const scheduler=replay?EventScheduler.forReplay(w.events):new EventScheduler(w.events);scheduler.push({id:completionEventId,at:w.time+running.durationSnapshot.durationMs,type:'research.complete',projectId:running.projectId});w.events=scheduler.snapshot();
   reports.push(report(w,'科研開始','四資源投入完成，依建立時工期快照開始倒數。',project.ownerFactionId));
  }
 }
 else {
  try{const scheduler=journal??(replay?EventScheduler.forReplay(w.events):new EventScheduler(w.events));
   if(p.type!=='construction.cancel'&&p.type!=='military.cancel')promoteCityQueues(w,city,scheduler);
   if(p.type==='modern.transfer.start'||p.type==='modern.emergency.start'||p.type==='modern.project.ship')applyCatchupCommand(w,city,order,p,scheduler);
   else if(p.type==='craftsman.move'||p.type==='craftsman.castle')applyExtinctionCommand(w,city,order,p,scheduler);
   else if(p.type==='breakthrough.start'||p.type==='breakthrough.ship')applyBreakthroughCommand(w,city,order,p,scheduler);
   else if(p.type==='modern.reverse')selectReverseEngineering(w,order.issuerId,p.unitId);
   else if(p.type==='wonder.start'||p.type==='wonder.ship'||p.type==='wonder.repair.start'||p.type==='wonder.repair.ship')applyWonderCommand(w,city,order,p,scheduler);
   else if(p.type==='governance.set')applyGovernance(w,city,order,p,scheduler);
   else if(p.type==='politics'){politicalMemory(w,order.issuerId,p);applyPolitics(w,city,order,p,scheduler);}
   else if(p.type==='defense.set'||p.type==='defense.dispatch'||p.type==='joint.create'||p.type==='joint.join')applyCooperation(w,city,order,p,scheduler);
   else if(p.type==='research.start')startResearch(w,city,order,p.techId,scheduler);
   else if(p.type==='age.start')startAge(w,city,order,scheduler);
   else if(p.type==='military.modernize'||p.type==='military.recruit'||p.type==='military.cancel'||p.type==='military.disband')applyMilitaryCommand(w,city,order,p,scheduler);
   else if(p.type==='settlement.prepare'||p.type==='settlement.cancel'||p.type==='settlement.dispatch')applySettlementCommand(w,city,order,p,scheduler);
   else if(p.type==='logistics.auto.set'||p.type==='logistics.configure')setAutoLogistics(w,city,p.rules,p.type==='logistics.configure'?p.settings:undefined);
   else if(p.type==='army.dispatch'||p.type==='army.recall'||p.type==='army.advance')applyArmyCommand(w,city,order,p,scheduler);
   else applyEconomyCommand(w,city,order,p,scheduler);
   promoteCityQueues(w,city,scheduler);reconcileWonders(w,scheduler);reconcileCatchup(w,scheduler);reconcilePoliticalEvents(w,scheduler);if(replay?.offline)offlineDraftScheduler=scheduler;else w.events=scheduler.snapshot();}catch(error){if(error instanceof RuleViolation)return reject(error.message);throw error;}
 }
 {if(p.type==='politics'||p.type==='military.modernize'||p.type==='military.disband'||p.type==='settlement.dispatch'||p.type==='settlement.cancel')invalidateMilitaryPower(w);// This scheduler is private to the accepted command draft. Reconcile victory before
  // its single canonical snapshot rather than rebuilding an already-validated heap.
  const s=offlineDraftScheduler??new EventScheduler(w.events);reconcileVictory(w,s);if(!journal)w.events=s.snapshot();}
 if(p.type==='politics'&&p.action==='war')endProtection(w,order.issuerId,'主動宣戰');
 reports.push(...protectionNotice(current,w,order.issuerId),...diplomacyChanges(w,diplomacySnapshot(current)));
 w.revision++;
 const written=appendOrderReceipt();
 recordGrowthCommand(w,order.issuerId,p);
 // Growth tracking does not read commandFacts. Keep existing rows private until
 // all potentially failing command work is done; no await or yield crosses here.
 if(deferEvidence)observeCommandEvidence(w,written);
 // Replay admissions still use every command rule; the whole private draft is validated at its boundary.
 if(!replay)validateFormalDraft(w);
 // The inner draft is adopted only by submitAutonomous. The outer replay
 // keeps the live queue until it materializes the next ordinary/wire snapshot.
 if(journal)delete (w as Partial<FormalWorld>).events;
 const ack:CommandAck={commandId:order.commandId,status:'committed',revision:w.revision};
 return{world:w,reports,ack};
}
/** Event replay and repeated completions are no-ops; owner and duration never re-evaluate city. */
export function completeResearch(w:FormalWorld,event:Extract<import('./model').FormalEvent,{type:'research.complete'}>):FormalReport[] {
 if(w.completionReceipts.some(r=>r.eventId===event.id))return[];
 const p=w.researchProjects.find(p=>p.projectId===event.projectId);
 if(!p||p.phase==='completed')return[];
 if(p.phase!=='researching'||p.completionEventId!==event.id||event.at!==p.startedAt+p.durationSnapshot.durationMs)throw new Error('Research completion contract mismatch');
 const f=w.factions.find(f=>f.id===p.ownerFactionId);if(!f)throw new Error('Research owner missing');
 settleFaction(w,f.id);
 w.researchProjects[w.researchProjects.indexOf(p)]={...p,phase:'completed',completedAt:event.at};
 if(!f.techIds.includes(p.techId))f.techIds.push(p.techId);
 if(p.techId==='research.cooperation')f.researchCooperation=true;
 if(f.researchQueue===p.projectId)f.researchQueue=null;
 w.completionReceipts.push({eventId:event.id,projectId:p.projectId,at:event.at});
 return[report(w,'科研完成','科技研究完成，成果屬於原勢力。',p.ownerFactionId)];
}
/** One scheduler event. Both ordinary and cooperative replays use this exact reducer. */
function advanceOneEvent(w:FormalWorld,scheduler:EventScheduler,reports:FormalReport[],submit:Submit){
  const beforePolitics=diplomacySnapshot(w);
  const e=scheduler.pop()!;w.time=e.at;
  const growthObservation=captureGrowthEvent(w,e);
  const returningSource=e.type==='logistics.return'?w.logistics?.find(t=>t.shipmentId===e.shipmentId)?.sourceCityId:undefined;
  const governanceReports=handleGovernance(w,e,scheduler,submit);
  const aiReports=governanceReports??handleAutonomy(w,e,scheduler,submit);
  const combatReports=aiReports===null?handleCombatEvent(w,e,scheduler):null;
  if(aiReports!==null)reports.push(...aiReports);
  else
  if(combatReports!==null)reports.push(...combatReports);
  else if(handleCraftsmanEvent(w,e,scheduler)){}
  else if(e.type==='politics.end-friendly'){if(w.politics)w.politics.relations=w.politics.relations.filter(r=>r.eventId!==e.id);}
  else if(e.type==='research.complete')reports.push(...completeResearch(w,e));
  else if(e.type==='age.complete')completeAge(w,e);
  else if(e.type==='military.train'){handleMilitaryEvent(w,e,scheduler);const city=spatial(w).cities.get(e.cityId);if(city)refreshBattleDefense(w,city);}
  else if(e.type==='settlement.ready'||e.type==='settlement.arrive')handleSettlementEvent(w,e,scheduler);
  else if(handleCatchupEvent(w,e,scheduler)){}
  else if(handleVictoryEvent(w,e,scheduler,reports)){}
  else if(handleRepairEvent(w,e,scheduler,reports)){}
  else if(handleBreakthroughEvent(w,e,scheduler,reports)){}
  else if(handleWonderEvent(w,e,scheduler,reports)){}
  else if(handleEconomyEvent(w,e,scheduler)){
   if(e.type==='economy.settle'){const c=spatial(w).cities.get(e.cityId);if(c){runAutoLogistics(w,c,scheduler);runWonderAutoSupply(w,c,scheduler);}}
   if(e.type==='logistics.return'){const c=returningSource&&spatial(w).cities.get(returningSource);if(c){runAutoLogistics(w,c,scheduler);runWonderAutoSupply(w,c,scheduler);}}
  }
  else if(e.type!=='fixture.marker')throw new Error('Unhandled formal event');
  recordGrowthEvent(w,e,growthObservation,combatReports??[]);
  if(['combat.round','army.arrive','army.return','military.train','research.complete','settlement.arrive'].includes(e.type))invalidateMilitaryPower(w);
  invalidateEndgameIntel(w);
  const extinctBefore=w.extinction?.extinct.length??0;resolveExtinctions(w,scheduler);if((w.extinction?.extinct.length??0)!==extinctBefore)invalidateMilitaryPower(w);reconcileWonders(w,scheduler);reconcileCatchup(w,scheduler);reconcileVictory(w,scheduler);retireAutonomy(w,scheduler);retireGovernors(w,scheduler);
  if(!worldPaused(w)&&combatReports!==null)for(const army of [...w.armies]){if(!isMissionArmy(army)||army.mission!=='conquest'||army.status!=='returning'||army.departedAt!==w.time||!army.chain?.conquests)continue;const agent=w.autonomy?.agents.find(a=>a.factionId===army.ownerFactionId);if(!agent)continue;const command=chainDecision(w,army,agent);if(command)reports.push(...submitAutonomous(w,scheduler,e,agent.factionId,[command],submit));}
  if(aiReports===null)reports.push(...diplomacyChanges(w,beforePolitics));
  if('cityId' in e){const c=spatial(w).cities.get(e.cityId);if(c)promoteCityQueues(w,c,scheduler);}
}
function finishFormalAdvance(current:FormalWorld,w:FormalWorld,scheduler:EventScheduler,reports:FormalReport[],target:number):FormalTransition {
 endReplayPendingMembership(w);
  const beforeReconcile=diplomacySnapshot(w);reconcilePolitics(w);reports.push(...diplomacyChanges(w,beforeReconcile));reconcilePoliticalEvents(w,scheduler);w.time=worldPaused(w)?w.time:target;reconcileWonders(w,scheduler);reconcileVictory(w,scheduler);w.events=scheduler.snapshot();w.revision=current.revision+1;
 for(const r of pendingHistory(w))if(r.committedRevision>w.revision)r.committedRevision=w.revision;
 normalizeOutcomeRevisions(w);
 if(w.extinction?.resumedAt!==undefined&&w.extinction.resumedAt<w.time)delete w.extinction.resumedAt;
 syncGrowthTasks(w);if(w.commandFacts)pruneCommandEvidence(w);validateFormalDraft(w);return{world:w,reports};
}
export function advanceFormal(current:FormalWorld,target:number):FormalTransition {
 if(!Number.isSafeInteger(target)||target<current.time)throw new Error('世界時間無效。');
 if(worldPaused(current))return{world:current,reports:[]};
 if(target===current.time&&(!current.events.length||current.events.every(e=>e.at>target)))return{world:current,reports:[]};
 const w=migrateV95Economy(reconcileExileSites(cloneWorldDraft(current))),scheduler=EventScheduler.forReplay(w.events),reports:FormalReport[]=[],submit=replaySubmit(current.clockMode==='offline');syncGrowthTasks(w);reconcileVictory(w,scheduler);
 while(!worldPaused(w)&&scheduler.peek()&&scheduler.peek()!.at<=target)advanceOneEvent(w,scheduler,reports,submit);
 return finishFormalAdvance(current,w,scheduler,reports,target);
}
/** Yield between completed events, never between an event's mutations or during an IDB transaction. */
export type CooperativeAdvanceOptions={yieldIntervalMs?:number;yieldBeforeStart?:boolean;shouldYield?:(elapsedMs:number)=>boolean;yieldControl?:(boundary:'start'|'event')=>Promise<void>};
export async function advanceFormalCooperative(current:FormalWorld,target:number,onProgress?:(time:number,target:number,processed:number)=>void,options:CooperativeAdvanceOptions={}):Promise<FormalTransition> {
 if(!Number.isSafeInteger(target)||target<current.time)throw new Error('世界時間無效。');
 const yieldIntervalMs=options.yieldIntervalMs??50;
 if(!Number.isFinite(yieldIntervalMs)||yieldIntervalMs<0)throw new Error('世界推進讓出間隔無效。');
 if(worldPaused(current))return{world:current,reports:[]};
 if(target===current.time&&(!current.events.length||current.events.every(e=>e.at>target)))return{world:current,reports:[]};
 // A queued input can start T1 before an expensive private-draft clone. This
 // checkpoint has no event/world mutations; the fixed logical target is kept.
 if(options.yieldBeforeStart)await(options.yieldControl?.('start')??new Promise<void>(resolve=>setTimeout(resolve,0)));
 const w=migrateV95Economy(reconcileExileSites(cloneWorldDraft(current))),scheduler=EventScheduler.forReplay(w.events),reports:FormalReport[]=[],submit=replaySubmit(current.clockMode==='offline');syncGrowthTasks(w);reconcileVictory(w,scheduler);
 let processed=0,lastYield=performance.now();
 while(!worldPaused(w)&&scheduler.peek()&&scheduler.peek()!.at<=target){
  advanceOneEvent(w,scheduler,reports,submit);processed++;
  const elapsed=performance.now()-lastYield;
  if((options.yieldIntervalMs!==undefined||options.shouldYield||processed%16===0)&&(elapsed>=yieldIntervalMs||options.shouldYield?.(elapsed))){
   onProgress?.(w.time,target,processed);
   // Hooks receive no draft. Only complete events can yield; no partial
   // scheduler, RNG, report or world state is published by this boundary.
   await (options.yieldControl?.('event')??new Promise<void>(resolve=>setTimeout(resolve,0)));
   lastYield=performance.now();
  }
 }
 onProgress?.(worldPaused(w)?w.time:target,target,processed);
 return finishFormalAdvance(current,w,scheduler,reports,target);
}
