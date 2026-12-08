import {batchGovernancePlan,runGovernanceBatch,type GovernanceTemplate} from './administration';
import type {CityId} from './formal/ids';
import {playerMessage} from './playerMessage';
import {healthySave,type SaveStatus} from './saveStatus';
import {retainCommandViews} from './commandViewRetention';
import {playerCommandId} from './replayFence';
import {PresentationStore} from './presentationStore';
import {ProjectionRecovery} from './projectionRecovery';
import {usePresentationSelector,selectPresentationWorld} from './usePresentation';
import type {WorldRead,PresentationWorld} from './presentationModel';
import {orderSchema} from './formal/schema';
import {captureIntent,resultState,type InboxCommand} from './durableCommands';
import {worldPaused} from './formal/extinction';
import {inspectCampaignStorage,exportCampaignArchive} from './campaignStorage';
import {updateEligibility,UpdateSafetyError,type CampaignStatus,type EngineStatus} from './updateEligibility';
import {feedbackForAck,uncertainFeedback,type CommandFeedback} from './commandFeedback';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {effectiveSpeed} from './formal/playtest';
import {withSaveLock} from './saveLock';
import type {CommandAck,FormalCommand,FormalOrder,FormalReport} from './formal/model';
import type {OfflineSummary} from './formal/offline';
import type {RuntimeRequest} from './runtime.worker';
import {PendingRequests,PendingCommand} from './interaction';
import {playerOrderBase} from './orderAdmission';
import {displayClock} from './presentation/liveClock';
import type {CityIntel} from './formal/combatModel';
import {governanceBase,type GovernanceBase} from './governanceAdmission';
export type CommandView={commandId:string;order:FormalOrder;state:InboxCommand['state']|'created'|'receive-failed'|'blocked'|'retired';text?:string;sequence?:number;announceTerminalFailure?:true;outsideActiveCampaign?:true};
export function useGame(){
 const storeRef=useRef<PresentationStore|null>(null);if(!storeRef.current)storeRef.current=new PresentationStore();const presentationStore=storeRef.current;
 const recoveryRef=useRef<ProjectionRecovery|null>(null);
 const world=usePresentationSelector(presentationStore,selectPresentationWorld),renderedWorld=useRef(world);useLayoutEffect(()=>{renderedWorld.current=world;},[world]);const [status,setStatus]=useState<EngineStatus>('loading');
 const statusRef=useRef<EngineStatus>('loading');const changeStatus=(next:EngineStatus)=>{statusRef.current=next;setStatus(next);};
 const [legacyAvailable,setLegacyAvailable]=useState(false);
 const [incompatibleStart,setIncompatibleStart]=useState<string>();
 const [campaignStatus,setCampaignStatus]=useState<CampaignStatus>('checking');
 const [offline,setOffline]=useState<OfflineSummary|null>(null);
 const [loadPhase,setLoadPhase]=useState('啟動世界引擎'),[loadProgress,setLoadProgress]=useState<number|null>(null),[loadEvents,setLoadEvents]=useState(0);
 const stopCurrentLoad=useRef<(()=>void)|null>(null);
 const [engineGeneration,setEngineGeneration]=useState(0);const restartMode=useRef<'load'|'recovery'>('load');
 const suspendRuntime=useRef<()=>Promise<void>>(async()=>{});
 const [commandRows,setCommandRows]=useState<CommandView[]>([]);
 const commandRequests=useRef(new Map<string,Extract<RuntimeRequest,{type:'command'}>&{retired?:true}>()),branch=useRef<number|undefined>(undefined);
 const governorBatch=useRef(false);
 const [governorBatchBusy,setGovernorBatchBusy]=useState(false);
 const batchWait=useRef(new Map<string,(ack?:CommandAck)=>void>());
 const finishBatchOrder=(campaign:string,id:string,ack?:CommandAck)=>batchWait.current.get(campaign+'/'+id)?.(ack);
 const latestCommandCampaign=useRef<string|undefined>(undefined);
 const blocking=useRef(new Set<string>());const [inputBusy,setInputBusy]=useState(false);
 const waitTimers=useRef(new Map<string,ReturnType<typeof setTimeout>>()),waitExpired=useRef(new Set<string>());
 const waitKey=(campaign:string,id:string)=>campaign+'/'+id;
 const isWaiting=(state:CommandView['state']|undefined)=>state==='created'||state==='pending'||state==='retryable';
 const waitWarning='等待結果逾時；請查詢結果或重新載入。原操作內容保留，請勿直接重複下單。';
 const updateCommand=(id:string,patch:Partial<CommandView>,sourceCampaign?:string)=>{
  const key=waitKey(sourceCampaign??patch.order?.campaignId??current.current?.campaignId??'',id);
  if(patch.state&&!isWaiting(patch.state)&&patch.state!=='blocked'){clearTimeout(waitTimers.current.get(key));waitTimers.current.delete(key);waitExpired.current.delete(key);}
  setCommandRows(rows=>{const campaign=sourceCampaign??patch.order?.campaignId??current.current?.campaignId,key=waitKey(campaign??'',id),old=rows.find(r=>r.commandId===id&&r.order.campaignId===campaign);
  // A pending observation cannot undo a timeout or a previously known terminal result.
  if(isWaiting(patch.state)&&old&&!isWaiting(old.state)&&old.state!=='blocked'&&old.state!=='receive-failed')return rows;
  const next=isWaiting(patch.state)&&waitExpired.current.has(key)?{...patch,state:'blocked' as const,text:waitWarning}:patch;
  return retainCommandViews(old?rows.map(r=>r===old?{...r,...next}:r):next.order?[...rows,{commandId:id,...next} as CommandView]:rows);});};
 const preserveDrafts=()=>{try{sessionStorage.setItem('formal-command-drafts-v1',JSON.stringify([...commandRequests.current.values()]));}catch{/* Memory retains the original operation; T1 is still the only durable acceptance. */}};
 const forgetDraft=(id:string,campaign=current.current?.campaignId)=>{if(campaign&&commandRequests.current.delete(waitKey(campaign,id)))preserveDrafts();};
 const [feedback,setFeedbackValue]=useState<CommandFeedback>({kind:'idle',text:''});
 const setFeedback=(value:CommandFeedback)=>setFeedbackValue({...value,text:playerMessage(value.text)});
 const commandTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const [error,setErrorValue]=useState(''),[notice,setNoticeValue]=useState(''),[busy,setBusy]=useState(false),[saveStatus,setSaveStatus]=useState<SaveStatus>(healthySave);
 const saveStatusRef=useRef<SaveStatus>(healthySave),lastNotice=useRef('');
 const [noticeEvent,setNoticeEvent]=useState(0);
 const setError=(value:string)=>setErrorValue(playerMessage(value,'無法完成操作，原始資料保留；請重新讀取或匯出備份。'));
 const setNotice=(value:string)=>{if(value!==lastNotice.current){lastNotice.current=value;setNoticeEvent(n=>n+1);}setNoticeValue(playerMessage(value));};
 const [transition,setTransition]=useState(''),[synced,setSynced]=useState(0),[reportCount,setReportCount]=useState(0),[reportEpoch,setReportEpoch]=useState(0),[reportStatus,setReportStatus]=useState({unread:0,alerts:0,counts:{all:0,battle:0,diplomacy:0,chronicle:0}}),[reportData,setReportData]=useState<{page:number;filter:string;count:number}|null>(null);
 const [backups,setBackups]=useState<{id:number;at:number;label:string;time:number}[]>([]),[reports,setReports]=useState<FormalReport[]>([]);
 const intakeIdentity=useRef<{epoch:string;sequence:number}|undefined>(undefined);
 const worker=useRef<Worker|null>(null),current=useRef<PresentationWorld|null>(null),writerHeld=useRef(false);
 const intelQueries=useRef(new Map<string,{resolve:(value:CityIntel)=>void;reject:(error:Error)=>void}>());
 const readCityIntel=useCallback((snapshot:WorldRead,cityId:string,generation?:number)=>new Promise<CityIntel>((resolve,reject)=>{if(!worker.current){resolve({});return;}const queryId=crypto.randomUUID();intelQueries.current.set(queryId,{resolve,reject});worker.current.postMessage({type:'cityIntel',queryId,cityId,...(generation!==undefined?{generation}:{}),campaignId:snapshot.campaignId,reportCursor:snapshot.sequences.report,time:snapshot.time});}),[]);
 const rejectIntel=()=>{for(const q of intelQueries.current.values())q.reject(new Error('情報查詢已中斷。'));intelQueries.current.clear();};
 const requests=useRef(new PendingRequests()),commands=useRef(new PendingCommand());
 const saves=useRef(new Map<string,{resolve:()=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>());
 const finishSave=(id:string,error?:Error)=>{const pending=saves.current.get(id);if(!pending)return;clearTimeout(pending.timer);saves.current.delete(id);error?pending.reject(error):pending.resolve();};
 const rejectSaves=(error:Error)=>{for(const id of saves.current.keys())finishSave(id,error);};
 const sync=useCallback(()=>new Promise<void>((resolve,reject)=>{
  if(!worker.current){reject(new Error('存檔尚未就緒。'));return;}
  const requestId=crypto.randomUUID();
  const timer=setTimeout(()=>{finishSave(requestId,new Error('保存等待逾時，請稍後再試。'));requests.current.finish(requestId);setBusy(requests.current.busy);},30000);
  saves.current.set(requestId,{resolve,reject,timer});requests.current.add(requestId);setBusy(true);worker.current.postMessage({type:'sync',requestId});
 }),[]);
 const prepareUpdate=useCallback(async(options?:{preserveHistory?:boolean}):Promise<void|'no-campaign'|'historical'>=>{
  const guard=()=>{const gate=updateEligibility({status:statusRef.current,hasWorld:!!current.current,busy:requests.current.busy||commands.current.busy,updating:false,campaignStatus:current.current?'active':'empty'});if(gate.disabled)throw new UpdateSafetyError(gate.reason);};
  guard();const campaign=current.current?.campaignId;
  if(campaign){await sync();if(current.current?.campaignId!==campaign||statusRef.current!=='ready')throw new UpdateSafetyError('戰役狀態已變更，請重新確認後再更新。');return;}
  let found:Awaited<ReturnType<typeof inspectCampaignStorage>>;try{found=await inspectCampaignStorage();setCampaignStatus(found);}catch{setCampaignStatus('unreadable');throw new UpdateSafetyError('無法讀取本機資料，已停止更新；原始資料保留，請重新讀取。');}
  guard();if(current.current)throw new UpdateSafetyError('本機仍有未成功載入的戰役資料，請重新讀取或匯出原始備份後再確認。');
  if(found==='historical'){
   if(!writerHeld.current)throw new UpdateSafetyError('尚未取得當前戰役鎖定，無法確認歷史資料保全，已停止更新。');
   if(!options?.preserveHistory)throw new UpdateSafetyError('請先確認保留唯讀歷史資料，再載入新版。');
   return 'historical';
  }
  if(found!=='empty')throw new UpdateSafetyError('本機仍有未成功載入的戰役資料，請重新讀取或匯出原始備份後再確認。');return 'no-campaign';
 },[sync]);
 useEffect(()=>{let disposed=false;if(world){setCampaignStatus('active');return;}if(status==='loading'||status==='locked'){setCampaignStatus('checking');return;}setCampaignStatus('checking');void inspectCampaignStorage().then(found=>{if(!disposed)setCampaignStatus(found);},()=>{if(!disposed)setCampaignStatus('unreadable');});return()=>{disposed=true;};},[world,status,error]);
 const exportRawBackup=async()=>{try{const text=await exportCampaignArchive(),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='列國征途-原始歷史備份.realm-save';a.click();URL.revokeObjectURL(url);}catch(e){setNotice(e instanceof Error?e.message:'無法匯出原始備份，原始資料保留。');}};
 const send=useCallback((r:RuntimeRequest)=>{
  if(!worker.current){setFeedback({kind:'error',text:'引擎未就緒，操作尚未受理；請重新載入後確認。'});return;}
  const requestId=crypto.randomUUID();
  if(r.type==='command'){
   latestCommandCampaign.current=r.order.campaignId;commands.current.track(r.order.commandId);commandRequests.current.set(waitKey(r.order.campaignId,r.order.commandId),r);preserveDrafts();
   updateCommand(r.order.commandId,{order:r.order,state:'created',announceTerminalFailure:true,text:'已建立，尚未持久保存。'});
   setError('');setNotice('指令受理中：已建立，尚未持久保存。');setFeedback({kind:'sending',text:'指令已建立，尚未持久保存。'});
  }
  if(['start','restore','import','reset','load'].includes(r.type)){blocking.current.add(requestId);setInputBusy(true);}
  requests.current.add(requestId);setBusy(true);worker.current.postMessage({...r,requestId});
 },[]);
 useEffect(()=>{
  try{const drafts:unknown=JSON.parse(sessionStorage.getItem('formal-command-drafts-v1')??'[]');if(Array.isArray(drafts))for(const raw of drafts){const parsed=orderSchema.safeParse(raw?.order);if(!parsed.success)continue;const r={...raw,type:'command',order:parsed.data} as Extract<RuntimeRequest,{type:'command'}>&{retired?:true};commandRequests.current.set(waitKey(r.order.campaignId,r.order.commandId),r);updateCommand(r.order.commandId,{order:r.order,state:r.retired?'retired':'receive-failed',...(!r.retired?{announceTerminalFailure:true}:{}),text:r.retired?'此舊身份已關閉，原始操作保留；請核對目前世界後重新確認。':'上次操作尚未確認持久接收。請先查詢結果，再決定是否重送原命令。'});}}catch{/* Invalid/unavailable session storage does not authorize execution. */}
  let disposed=false,release:(()=>void)|undefined;let lockDone:Promise<void>=Promise.resolve();const abort=new AbortController();
  const stopForStorage=async()=>{stopCurrentLoad.current?.();disposed=true;abort.abort();release?.();worker.current?.terminate();worker.current=null;stopCurrentLoad.current=null;rejectIntel();rejectSaves(new Error('引擎已停止；已持久接收的命令仍保留。'));requests.current.clear();commands.current.clear();blocking.current.clear();setBusy(false);setInputBusy(false);displayClock.stop();changeStatus('error');setError('世界引擎已停止，可管理本機存檔或重新讀取。');await lockDone;};
  suspendRuntime.current=stopForStorage;
  if(!navigator.locks){changeStatus('error');setError('瀏覽器無法鎖定正式存檔，請使用支援 Web Locks 的瀏覽器。');return;}
  lockDone=withSaveLock(navigator.locks,abort.signal,async()=>{
   if(disposed)return;
   writerHeld.current=true;
   const w=new Worker(new URL('./runtime.worker.ts',import.meta.url),{type:'module'});worker.current=w;
   const recovery=new ProjectionRecovery(presentationStore,()=>w.postMessage({type:'snapshot'}));recoveryRef.current=recovery;let lastNotification=0;
   let loading=true,lastEvents=-1,watchdog:ReturnType<typeof setTimeout>|undefined;
   const clearWatchdog=()=>{clearTimeout(watchdog);watchdog=undefined;};
   const stop=(message:string)=>{
    if(worker.current!==w)return;
    clearWatchdog();recovery.dispose();w.terminate();worker.current=null;release?.();loading=false;rejectIntel();rejectSaves(new Error(message));requests.current.clear();commands.current.clear();displayClock.stop();setBusy(false);blocking.current.clear();setInputBusy(false);setError(message);changeStatus('error');
   };
   const arm=()=>{clearWatchdog();watchdog=setTimeout(()=>stop('載入階段「'+loadStage+'」超過 30 秒沒有回應。已停止本次載入，原有存檔與回復點保留，可重新讀取、開始全新戰役或管理本機存檔。'),30000);};
   let loadStage='啟動世界引擎';
   stopCurrentLoad.current=()=>stop('已停止載入，原有存檔與回復點保留，可重新讀取、開始全新戰役或管理本機存檔。');
   setLoadPhase(loadStage);setLoadProgress(null);setLoadEvents(0);arm();
   w.onmessage=e=>{
    if(disposed||worker.current!==w)return;
    const msg=e.data;
    if(Number.isSafeInteger(msg.notificationSequence)){if(msg.notificationSequence<=lastNotification&&!['requestDone','synced'].includes(msg.type))return;lastNotification=Math.max(lastNotification,msg.notificationSequence);}
    if(typeof msg.commandEpoch==='string'&&msg.commandEpoch!==intakeIdentity.current?.epoch)intakeIdentity.current={epoch:msg.commandEpoch,sequence:0};
    if(msg.type==='phase'){
     loading=true;loadStage=msg.text;setLoadPhase(loadStage);
     // Every load/resume has its own monotonically increasing event count.
     // A smaller second replay must still refresh the watchdog.
     if(loadStage==='讀取與驗證本機存檔'){lastEvents=-1;setLoadProgress(null);setLoadEvents(0);}
     changeStatus('loading');arm();return;
    }
    if(msg.type==='progress'){
     if(loading&&Number.isFinite(msg.progress))setLoadProgress(Math.max(0,Math.min(1,msg.progress)));
     if(loading&&Number.isFinite(msg.events)&&msg.events>lastEvents){lastEvents=msg.events;setLoadEvents(lastEvents);arm();}
     return;
    }
    const r=e.data;if(typeof r.legacyAvailable==='boolean')setLegacyAvailable(r.legacyAvailable);
    if(r.type==='saveStatus'){const prior=saveStatusRef.current;let next=r.status as SaveStatus;if(next.state==='healthy'||next.state==='recovered'){if(!r.committed)return;if(prior.state==='blocked'||prior.state==='retrying')next={...next,state:'recovered'};}saveStatusRef.current=next;setSaveStatus(next);return;}
    if(r.type==='saveRequestFailed'||r.type==='error'&&r.saveFailure){if(r.requestId)finishSave(r.requestId,new Error('保存尚未完成，原始進度保留。'));if(r.operation==='load'||r.operation==='resume'){loading=false;clearWatchdog();displayClock.stop();changeStatus('error');setError('接續保存尚未完成，原始進度保留；請重新讀取。');}return;}
    if(r.type==='notice'&&r.saveFailure)return;
    if(r.type==='cityIntel'){const q=intelQueries.current.get(r.queryId);if(q){intelQueries.current.delete(r.queryId);if(r.error)q.reject(new Error(playerMessage(r.error,'暫時無法取得情報，請重試。')));else q.resolve(r.data);}return;}
    if(r.type==='requestDone'){finishSave(r.requestId,new Error('保存未完成，請稍後再試。'));requests.current.finish(r.requestId);blocking.current.delete(r.requestId);setInputBusy(blocking.current.size>0);setBusy(requests.current.busy);return;}
    if(r.type==='state'||r.type==='switched'||r.type==='switchFailed'){
     if(!r.projection||!recovery.receive(r.projection).accepted)return;
     loading=false;clearWatchdog();
     const next=presentationStore.getWorld(),prior=current.current;
     if(next)branch.current=next.projection.branch;
     if(r.type==='switched'||prior?.campaignId!==next?.campaignId||prior?.projection.branch!==next?.projection.branch||(prior?.sequences.report??0)>(next?.sequences.report??0)){setReports([]);setReportData(null);setReportStatus({unread:0,alerts:0,counts:{all:0,battle:0,diplomacy:0,chronicle:0}});setReportEpoch(n=>n+1);}current.current=next;
     if(next){const anchor=r.clock??{campaignId:next.campaignId,time:next.time,speed:effectiveSpeed(next),running:true};displayClock.adopt({...anchor,running:anchor.running&&!document.hidden&&!worldPaused(next)});}
     else displayClock.stop();
     if(r.type==='switched'||r.type==='switchFailed'){clearTimeout(commandTimer.current);commands.current.clear();setFeedback({kind:'idle',text:''});}
     if(r.type==='switched'){setIncompatibleStart(undefined);setNotice('');setOffline(null);setBackups([]);setLoadPhase('');setLoadProgress(null);setLoadEvents(0);}
     if(r.type==='switchFailed'){setError(r.text);changeStatus(next?'ready':'error');}else{setError('');changeStatus('ready');}
    }
    if(r.type==='projectionUnavailable'){recovery.recover();return;}
    if(r.type==='error'){setIncompatibleStart(r.incompatibleStartToken);const displayText=r.requestId&&saves.current.has(r.requestId)?'正式保存失敗，尚未取得寫入完成確認；本機戰役與回復點保留。':r.text;clearTimeout(commandTimer.current);commands.current.clear();setFeedback({kind:'error',text:displayText});loading=false;clearWatchdog();if(r.requestId)finishSave(r.requestId,new Error(r.text));displayClock.stop();setError(displayText);changeStatus('error');}
    if(r.type==='notice'&&(!commands.current.busy||r.error)){setNotice(r.text);setFeedback(r.error?{kind:'error',text:r.text}:{kind:'idle',text:''});}
    if(r.type==='loaded'&&r.offline&&r.offline.elapsedRealMs>30000)setOffline(r.offline);
    if(r.type==='loaded'&&r.recovered)setNotice('已原子回復最近的有效正式回復點。');
    if(r.type==='backups')setBackups(r.items);
    if(r.type==='reportStatus'){setReportStatus(r.data);setReportEpoch(n=>n+1);}
    if(r.type==='reportPage'){setReports(r.data.rows);setReportCount(r.data.count);setReportData(r.data);if(r.data.counts)setReportStatus(r.data);}
    if(r.type==='switched')setTransition(r.transitionId??'');
    if(r.type==='synced'){finishSave(r.requestId);setSynced(n=>n+1);if(!commands.current.busy&&['healthy','recovered'].includes(saveStatusRef.current.state))setNotice('進度已保存。');}
    if(r.type==='commandReceived'&&(!r.campaignId||r.campaignId===latestCommandCampaign.current)&&commands.current.matches(r.commandId)){setNotice('指令已受理，尚未持久保存。');setFeedback({kind:'sending',text:'指令已受理，尚未持久保存。'});}
    if(r.type==='commandDurable'||r.type==='commandStatus'){
     if(r.row){const row=r.row as InboxCommand;if(row.ack){recovery.observeAuthorityRevision(row.campaignId,row.ack.revision);finishBatchOrder(row.campaignId,row.commandId,row.ack);}forgetDraft(row.commandId,row.order.campaignId);updateCommand(row.commandId,{order:row.order,state:row.state,sequence:row.sequence,...(isWaiting(row.state)?{announceTerminalFailure:true as const}:{}),text:row.ack?.reason??(row.state==='pending'?'已持久接收，等待正式提交。':row.lastError)});
      if(row.ack&&row.order.campaignId===latestCommandCampaign.current&&commands.current.acknowledge(row.ack)){const feedback=feedbackForAck(row.ack);setNotice(feedback.text);setFeedback(feedback);}
      else if(row.order.campaignId===latestCommandCampaign.current&&commands.current.matches(row.commandId)&&!row.ack&&!waitExpired.current.has(waitKey(row.order.campaignId,row.commandId))){setNotice('指令已持久接收，等待正式提交。');setFeedback({kind:'pending',text:'指令已持久接收，等待正式提交。'});}}
    }
    // Historical terminal rows are queryable, not fresh notifications. Pending work
    // is actually resumed by the Worker and may still surface its new failure.
    if(r.type==='commandList'){for(const row of r.rows as InboxCommand[]){forgetDraft(row.commandId,row.order.campaignId);updateCommand(row.commandId,{order:row.order,state:row.state,sequence:row.sequence,...(isWaiting(row.state)?{announceTerminalFailure:true as const}:{}),text:row.ack?.reason??row.lastError});}}
    if(r.type==='commandUnavailable'){
     finishBatchOrder(r.campaignId,r.commandId);
     const retired=r.availability!=='unreceived',request=commandRequests.current.get(waitKey(r.campaignId,r.commandId));if(retired&&request){request.retired=true;preserveDrafts();}
     updateCommand(r.commandId,{state:retired?'retired':'receive-failed',text:retired?'此舊身份已無可查詢的近期結果，且不能重新執行。請核對目前世界與原始操作後，再明確建立新命令。':'未找到此原命令的持久接收紀錄。原始操作保留，可重送同一命令。'},r.campaignId);
     if(r.campaignId===latestCommandCampaign.current&&commands.current.matches(r.commandId)){commands.current.finish(r.commandId);setFeedback({kind:'uncertain',text:retired?'舊身份已關閉，請查看目前世界後重新確認。':'原命令尚未持久接收，可重送同一命令。'});}return;
    }
    if(r.type==='commandReceiveFailed'||r.type==='commandBlocked'){
     finishBatchOrder(r.campaignId??current.current?.campaignId??'',r.commandId);
     if(r.retired){const request=commandRequests.current.get(waitKey(r.campaignId,r.commandId));if(request){request.retired=true;preserveDrafts();}}
     const latest=(!r.campaignId||r.campaignId===latestCommandCampaign.current)&&commands.current.matches(r.commandId);if(latest)commands.current.finish(r.commandId);updateCommand(r.commandId,{...(r.row?{order:r.row.order}:{}),state:r.row?.state??(r.retired?'retired':r.type==='commandBlocked'?'blocked':'receive-failed'),text:r.text},r.campaignId);if(latest){setFeedback({kind:'error',text:r.text});setNotice(r.text);}
    }
    if(r.type==='commandAck'){const a=r.ack as CommandAck,campaign=r.campaignId??current.current?.campaignId;if(campaign){recovery.observeAuthorityRevision(campaign,a.revision);finishBatchOrder(campaign,a.commandId,a);}forgetDraft(a.commandId,campaign);updateCommand(a.commandId,{state:resultState(a),text:feedbackForAck(a).text},campaign);if((!campaign||campaign===latestCommandCampaign.current)&&commands.current.acknowledge(a)){clearTimeout(commandTimer.current);const feedback=feedbackForAck(a);setNotice(feedback.text);setFeedback(feedback);}}
    if(r.type==='export'){
     const url=URL.createObjectURL(new Blob([r.text],{type:'application/json'})),a=document.createElement('a');
     a.href=url;a.download='列國征途-formal-'+r.mode+'.realm-save';a.click();URL.revokeObjectURL(url);
    }
   };
   w.onerror=e=>stop(e.message||'Worker 啟動失敗；原始資料保留，請重試或管理本機存檔。');w.postMessage({type:'load',stateMode:'projection-v2',...(restartMode.current==='recovery'?{startupRecovery:true}:{})});
   await new Promise<void>(r=>{release=r;});clearWatchdog();recovery.dispose();w.terminate();if(!worker.current||worker.current===w){writerHeld.current=false;if(worker.current===w)worker.current=null;}
  },()=>{changeStatus('locked');setError('另一分頁持有正式存檔，請先關閉它。');}).catch(e=>{writerHeld.current=false;if(!disposed){worker.current?.terminate();worker.current=null;setBusy(false);blocking.current.clear();setInputBusy(false);setError(String(e));changeStatus('error');}});
  return()=>{for(const finish of batchWait.current.values())finish();clearTimeout(commandTimer.current);disposed=true;writerHeld.current=false;stopCurrentLoad.current=null;abort.abort();release?.();rejectIntel();rejectSaves(new Error('保存已中斷。'));requests.current.clear();commands.current.clear();displayClock.stop();};
 },[engineGeneration]);
 useEffect(()=>{const change=()=>{if(document.hidden)displayClock.stop();worker.current?.postMessage({type:document.hidden?'away':'resume',...(document.hidden?{visibilityAt:performance.timeOrigin+performance.now()}:{})});};const hide=()=>{displayClock.stop();worker.current?.postMessage({type:'away',visibilityAt:performance.timeOrigin+performance.now()});};document.addEventListener('visibilitychange',change);window.addEventListener('pagehide',hide);return()=>{document.removeEventListener('visibilitychange',change);window.removeEventListener('pagehide',hide);};},[]);
 useEffect(()=>{
  for(const row of commandRows){const key=waitKey(row.order.campaignId,row.commandId);
   if(isWaiting(row.state)&&!waitExpired.current.has(key)&&!waitTimers.current.has(key)){
    waitTimers.current.set(key,setTimeout(()=>{
     if(!waitTimers.current.has(key))return;
     waitTimers.current.delete(key);waitExpired.current.add(key);
     updateCommand(row.commandId,{order:row.order,state:'blocked',text:waitWarning});
     worker.current?.postMessage({type:'commandQuery',campaignId:row.order.campaignId,commandId:row.commandId});
     if(row.order.campaignId===latestCommandCampaign.current&&commands.current.matches(row.commandId)){setFeedback(uncertainFeedback);setNotice(waitWarning);}
    },30000));
   }else if(!isWaiting(row.state)&&row.state!=='blocked'){
    clearTimeout(waitTimers.current.get(key));waitTimers.current.delete(key);waitExpired.current.delete(key);
   }
  }
 },[commandRows]);
 useEffect(()=>()=>{for(const timer of waitTimers.current.values())clearTimeout(timer);waitTimers.current.clear();waitExpired.current.clear();},[]);
 // Capture the rendered world: a Worker message may update current.current
 // before React commits the new target level shown by a construction button.
 const createIssue=useCallback((payload:FormalCommand,base?:GovernanceBase)=>{const g=renderedWorld.current;if(!g||!worker.current||!intakeIdentity.current||statusRef.current!=='ready'||blocking.current.size){setFeedback({kind:'error',text:'戰役尚未就緒或正在切換，操作未受理；請稍後確認。'});return;}const order:FormalOrder={commandId:playerCommandId(intakeIdentity.current!.epoch,++intakeIdentity.current!.sequence),campaignId:g.campaignId,issuerId:g.playerFactionId,issuedWorldTime:g.time,expectedRevision:payload.type==='governance.set'&&base?base.revision:g.revision,payload};send({type:'command',order,branch:g.projection.branch,projection:g.projection,...captureIntent(g,order),...(payload.type==='governance.set'?{governanceBase:base??governanceBase(g,payload.cityId)}:{playerBase:playerOrderBase(g,payload)})});return order;},[send]);
 const applyGovernanceTemplate=async(ids:CityId[],template:GovernanceTemplate)=>{
  const shown=renderedWorld.current;if(!shown||governorBatch.current)throw Error('已有治理批次進行中或戰役尚未就緒。');
  const plan=batchGovernancePlan(shown,ids,template);
  governorBatch.current=true;setGovernorBatchBusy(true);
  try{return await runGovernanceBatch(plan,{
   world:()=>presentationStore.getHealth().state==='ready'?renderedWorld.current:null,
   send:(p,base)=>{
    const order=createIssue(p,base);
    if(!order)return Promise.resolve(undefined);
    return new Promise<CommandAck|undefined>(resolve=>{
     const key=waitKey(order.campaignId,order.commandId);
     const finish=(ack?:CommandAck)=>{clearTimeout(timer);batchWait.current.delete(key);resolve(ack);};
     const timer=setTimeout(finish,30000);batchWait.current.set(key,finish);
    });
   },
   waitProjection:revision=>new Promise<boolean>(resolve=>{
    const finish=(ok:boolean)=>{clearTimeout(timer);clearInterval(poll);resolve(ok);};
    const check=()=>{const w=presentationStore.getWorld();
     if(!w||w.campaignId!==shown.campaignId||w.projection.sessionId!==shown.projection.sessionId||w.projection.branch!==shown.projection.branch){finish(false);return;}
     if(presentationStore.getHealth().state==='ready'&&w.revision>=revision&&renderedWorld.current?.revision===w.revision)finish(true);
    };
    const timer=setTimeout(()=>finish(false),10000),poll=setInterval(check,20);check();
   })
  });}finally{governorBatch.current=false;setGovernorBatchBusy(false);}
 };
 const issue=useCallback((payload:FormalCommand,base?:GovernanceBase)=>{createIssue(payload,base);},[createIssue]);
 const restartEngine=(mode:'load'|'recovery')=>{stopCurrentLoad.current?.();restartMode.current=mode;setIncompatibleStart(undefined);setError('');setNotice('');setFeedback({kind:'idle',text:''});intakeIdentity.current=undefined;branch.current=undefined;current.current=null;presentationStore.reset();setReports([]);setBackups([]);setOffline(null);setLoadPhase('啟動世界引擎');setLoadProgress(null);setLoadEvents(0);changeStatus('loading');setEngineGeneration(n=>n+1);};
 const importFile=async(file:File)=>{if(file.size>100*1024*1024){setError('存檔超過 100 MiB。');return;}send({type:'import',text:await file.text(),transitionId:crypto.randomUUID()});};
 return{applyGovernanceTemplate,governorBatchBusy,confirmCommand:(row:CommandView)=>{if(row.order.campaignId!==renderedWorld.current?.campaignId){setFeedback({kind:'error',text:'原始操作屬於另一戰役，請返回原戰役核對，或在目前戰役重新選擇目標。'});return;}const created=createIssue(row.order.payload);if(created)forgetDraft(row.commandId,row.order.campaignId);},saveStatus,noticeEvent,presentationStore,recoverProjection:()=>recoveryRef.current?.retry(),previewBranch:world?`${world.projection.campaignId}:${world.projection.branch}:${world.projection.writerEpoch}`:undefined,commandRows:commandRows.map(r=>world&&r.order.campaignId===world.campaignId&&r.order.issuerId===world.playerFactionId?r:{...r,outsideActiveCampaign:true as const}),inputBusy:inputBusy||status!=='ready',queryCommand:(row:CommandView)=>send({type:'commandQuery',campaignId:row.order.campaignId,commandId:row.order.commandId}),retryReceive:(row:CommandView)=>{const request=commandRequests.current.get(waitKey(row.order.campaignId,row.commandId));if(request&&!request.retired)send(request);else setFeedback({kind:'error',text:'請依原始操作內容重新確認。'});},legacyAvailable,campaignStatus,incompatibleStart,prepareUpdate,exportRawBackup,feedback,reportEpoch,reportStatus,reportData,readCityIntel,offline,clearOffline:()=>setOffline(null),world,status,error,notice,busy,backups,reports,reportCount,transition,synced,sync,send,issue,importFile,loadPhase,loadProgress,loadEvents,cancelLoad:()=>stopCurrentLoad.current?.(),suspendForStorage:()=>suspendRuntime.current(),restartForNew:()=>restartEngine('recovery'),retryLoad:()=>restartEngine('load')};
}
