import type {BuildingKind} from './formal/catalogB3';
import {GameNotices} from './presentation/GameNotices';
import {LocalCampaignManager} from './LocalCampaignManager';
import {Fragment} from 'react';
import {PreviewBranchContext} from './presentation/useConstructionPreviews';
import {CommandFailure} from './presentation/CommandFailure';
import {ArtLoading} from './presentation/ArtLoading';
import {artLoader} from './presentation/artLoader';
import {COMMON_ART,GAME_ART,civilizationAssets,firstScreenArt} from './presentation/artInventory';
import {JourneyGoals} from './presentation/JourneyGoals';
import {claimableGrowthCount} from './formal/growthTasks';
import {useMobileShortcuts} from './mobileNavigationPreferences';
import {MobileMoreMenu,MobileNavigationSettings} from './MobileNavigationSettings';
import type {NavigationReminders} from './NavigationReminder';
import {updateEligibility} from './updateEligibility';
import {feedbackDuration} from './commandFeedback';
import {PoliticalCommunityView} from './presentation/PoliticalCommunityView';
import {politicalCommunityLabel} from './presentation/politicalCommunity';
import {ReleaseLog} from './ReleaseLog';
import {GovernanceView} from './presentation/GovernanceView';
import {RebirthView} from './presentation/ExtinctionView';
import {PoliticsView} from './presentation/PoliticsView';
import {useAppUpdate} from './useAppUpdate';
import {TargetIntelContext} from './presentation/targetIntel';
import {FormalReportsView} from './presentation/FormalReportsView';
import {QuickSettings,useQuickPreference} from './presentation/QuickSettings';
import {CampaignSettings} from './presentation/CampaignSettings';
import {DeveloperControls} from './presentation/DeveloperControls';
import {effectiveSpeed} from './formal/playtest';
import type {ArmyTarget} from './formal/combatModel';
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {useGame} from './useGame';
import {Home} from './FormalHome';
import {Start} from './presentation/Start';
import {Shell,type View} from './presentation/Shell';
import {ArmyView,ResearchView} from './presentation/DevelopmentViews';
import {Dialog,Heading,clock,fmt,netProduction} from './presentation/UI';
import {ThemeSettings,useTheme} from './ThemeSettings';
import {RELEASE} from './release';
import {BrandMark} from './BrandMark';
import {ConnectedCityPanel} from './ConnectedCityPanel';
import {PresentationStoreContext,usePresentationSelector,usePresentationScopeReset} from './usePresentation';
import {cityScreenSelector} from './presentationSelectors';
import {ProjectionSyncNotice} from './ProjectionSyncNotice';
import FormalWorldMap from './FormalWorldMap';
import FormalDevelopmentPanel from './FormalDevelopmentPanel';
import type {CityId} from './formal/ids';
import {citySnapshot} from './formal/economy';
import {resourceKeys} from './formal/model';
import {spatial} from './formal/spatial';
import {storageCapacity,protection} from './formal/catalogB3';
import {CIV_NAMES,LABELS} from './presentation/artMap';
import './presentation/playable.css';
import './presentation/parity.css';
import './presentation/integrationV94.css';
const inactiveArtSubscribe=()=>()=>{};
const MOBILE_QUERY='(max-width: 760px), (max-width: 1100px) and (pointer: coarse)';
/** DEMO shell → Formal presentation → useGame → Worker → commands / persistence. */
export default function GameApp(){
 const engine=useGame(),{world,status,busy}=engine,{theme,setTheme}=useTheme();
 const [entered,setEntered]=useState(false),[fresh,setFresh]=useState(false),[view,setView]=useState<View>('city'),[selectedCity,setSelectedCity]=useState<CityId>(),[more,setMore]=useState(false),[resource,setResource]=useState<typeof resourceKeys[number]|null>(null),[pendingImport,setPendingImport]=useState<File|null>(null),[restoreId,setRestoreId]=useState<number|null>(null),[cityName,setCityName]=useState(''),[rename,setRename]=useState(false),[mapPoint,setMapPoint]=useState<{x:number;y:number}>(),[targetPoint,setTargetPoint]=useState<{x:number;y:number}>(),[armyTarget,setArmyTarget]=useState<ArmyTarget>(),[mobile,setMobile]=useState(()=>window.matchMedia(MOBILE_QUERY).matches),[toast,setToast]=useState('');
 const {shortcuts,save:saveShortcuts,storageError}=useMobileShortcuts();
 const [customizeNavigation,setCustomizeNavigation]=useState(false);
 const [manageStorage,setManageStorage]=useState(false),[awaitNew,setAwaitNew]=useState(false);
 const startNew=()=>{if(status==='ready'||engine.incompatibleStart){setFresh(true);return;}setAwaitNew(true);engine.restartForNew();};
 useEffect(()=>{if(!awaitNew)return;if(engine.incompatibleStart||status==='ready'&&!world){setAwaitNew(false);setFresh(true);}else if(status==='error'||status==='locked')setAwaitNew(false);},[awaitNew,status,engine.incompatibleStart,world]);
 const taskReadyCount=world?claimableGrowthCount(world):0;
 const navigationReminders:NavigationReminders<View>={tasks:{count:taskReadyCount,attention:taskReadyCount>0},reports:{count:engine.reportStatus?.unread??0,attention:(engine.reportStatus?.alerts??0)>0}};
 const [quickPreference,setQuickPreference]=useQuickPreference();
 const [centerRequest,setCenterRequest]=useState(0),[armyMarchRequest,setArmyMarchRequest]=useState(0);
 const [buildingRequest,setBuildingRequest]=useState<{cityId:CityId;kind:BuildingKind}>();
 const fileInput=useRef<HTMLInputElement>(null),waiting=useRef('');
 const clearPresentationDrafts=useCallback(()=>{setSelectedCity(undefined);setMapPoint(undefined);setTargetPoint(undefined);setArmyTarget(undefined);setArmyMarchRequest(0);setCenterRequest(0);setBuildingRequest(undefined);setRename(false);setCityName('');setRestoreId(null);setResource(null);setPendingImport(null);setMore(false);setCustomizeNavigation(false);setView('city');},[]);
 usePresentationScopeReset(engine.previewBranch,clearPresentationDrafts);
 const owned=useMemo(()=>world?spatial(world).owned(world.playerFactionId):[],[world]),homeId=owned.find(c=>c.id===selectedCity)?.id??owned[0]?.id,homeSelector=useMemo(()=>cityScreenSelector(homeId),[homeId]),homeWorld=usePresentationSelector(engine.presentationStore,homeSelector),home=useMemo(()=>homeWorld&&homeId?citySnapshot(homeWorld,homeId):undefined,[homeWorld,homeId]),f=world?.factions.find(f=>f.id===world.playerFactionId);
 const [entryAssets,setEntryAssets]=useState<string[]|null>(null);
 const artVersion=useSyncExternalStore(entryAssets?artLoader.subscribe:inactiveArtSubscribe,()=>entryAssets?artLoader.snapshot():0,()=>0);
 const entryGeneration=useRef(0);
 useEffect(()=>{artLoader.enqueue(COMMON_ART,80);artLoader.enqueue(GAME_ART,-10);},[]);
 useEffect(()=>{if(f)artLoader.enqueue(civilizationAssets(f.civilizationId),40);},[f?.civilizationId]);
 const enterWorld=async()=>{const generation=++entryGeneration.current,paths=world?firstScreenArt(homeWorld??world,home):[];const p=await artLoader.inspect(paths);if(generation!==entryGeneration.current)return;if(p.remaining===0){setEntered(true);setFresh(false);}else setEntryAssets(paths);};
 useEffect(()=>{if(entryAssets&&artLoader.progress(entryAssets).remaining===0){setEntryAssets(null);setFresh(false);setEntered(true);}},[entryAssets,artVersion]);
 const openRename=useCallback(()=>{if(home){setCityName(home.name);setRename(true);}},[home?.name]);
 const centerOpened=useCallback(()=>setCenterRequest(0),[]);
 const buildingOpened=useCallback(()=>setBuildingRequest(undefined),[]);
 const openRecruitBuilding=useCallback((kind:BuildingKind)=>{if(homeId){setBuildingRequest({cityId:homeId,kind});setMore(false);setView('city');}},[homeId]);
 const selectMapCity=useCallback((id:CityId)=>{setSelectedCity(id);setView('city');setMapPoint(undefined);setMore(false);setArmyMarchRequest(0);setTargetPoint(undefined);},[]);
 const selectMapLand=useCallback((p:{x:number;y:number})=>{setArmyTarget(undefined);setTargetPoint(p);setView('army');},[]);

 useEffect(()=>{const media=window.matchMedia(MOBILE_QUERY),change=()=>{setMobile(media.matches);setMore(false);setCustomizeNavigation(false);};media.addEventListener('change',change);return()=>media.removeEventListener('change',change);},[]);
 useEffect(()=>{if(engine.transition&&waiting.current===engine.transition){waiting.current='';setToast('');clearPresentationDrafts();void enterWorld();setView('city');setArmyMarchRequest(0);setSelectedCity(undefined);setTargetPoint(undefined);setArmyTarget(undefined);}},[engine.transition]);
 useEffect(()=>{setToast(engine.error||engine.feedback.text||engine.notice);const duration=engine.error?6000:engine.feedback.text?feedbackDuration(engine.feedback.kind):6000;if(!duration)return;const id=setTimeout(()=>setToast(''),duration);return()=>clearTimeout(id);},[engine.error,engine.notice,engine.noticeEvent,engine.feedback.text,engine.feedback.kind]);
 const navigate=(v:View,entry?:'march')=>{setMapPoint(undefined);setView(v);setMore(false);setArmyMarchRequest(n=>entry==='march'?n+1:0);if(entry==='march'){setArmyTarget(undefined);setTargetPoint(undefined);}else if(v!=='army')setTargetPoint(undefined);};
 const transition=(type:'start'|'import'|'restore',data:Record<string,unknown>)=>{const id=crypto.randomUUID();waiting.current=id;if(type==='start')engine.send({type,seed:data.seed as number,speed:data.speed as number,name:data.name as string,civilizationId:data.civilizationId as string,offlineHours:data.offlineHours as 0|1|4|8|12,replaceIncompatible:engine.incompatibleStart,transitionId:id});else if(type==='restore')engine.send({type,id:data.id as number,transitionId:id});else engine.send({type,text:data.text as string,transitionId:id});};
 const importFile=async()=>{const file=pendingImport;if(!file)return;if(file.size>100*1024*1024){setToast('存檔超過 100 MiB。');return;}try{const text=await file.text();transition('import',{text});setPendingImport(null);}catch{setToast('無法讀取檔案，原戰役保留。');}};
 const preserveHistory=useRef(false);
 const updates=useAppUpdate(()=>engine.prepareUpdate({preserveHistory:preserveHistory.current}),!!world);
 const checkUpdate=updates.check,updateText=updates.text;
 const updateGate=updateEligibility({status,hasWorld:!!world,busy,updating:updates.updating,campaignStatus:engine.campaignStatus});
 const updateDisabled=updateGate.disabled;
 const fileControl=<input ref={fileInput} hidden type="file" accept=".realm-save,.json" onChange={e=>{const file=e.target.files?.[0];if(file)setPendingImport(file);e.target.value='';}}/>;

 const importModal=pendingImport&&<Dialog title="匯入戰役存檔" onClose={()=>setPendingImport(null)}><p>{pendingImport.name} · {(pendingImport.size/1024).toFixed(1)} KB</p><p>只接受正式戰役存檔。確認後驗證檢查碼、建立回復點並替換目前戰役；驗證失敗時保留原進度。</p><div className="dialog-actions"><button onClick={()=>setPendingImport(null)}>取消</button><button className="primary" disabled={busy||status==='locked'} onClick={()=>void importFile()}>確認匯入</button></div></Dialog>;
 const toastUI=<><CommandFailure rows={engine.commandRows} onQuery={engine.queryCommand} onRetry={engine.retryReceive} onReload={engine.retryLoad}/><GameNotices text={toast} error={!!engine.error||engine.feedback.kind==='error'} onDismiss={()=>setToast('')} saveStatus={engine.saveStatus} onSave={()=>{void engine.sync().catch(()=>{});}} onReload={engine.retryLoad} onBackup={()=>void engine.exportRawBackup()} fatal={entered&&world&&status==='error'?engine.error:undefined}><ProjectionSyncNotice store={engine.presentationStore} onRetry={engine.recoverProjection}/></GameNotices></>;
 if(manageStorage)return <LocalCampaignManager suspend={engine.suspendForStorage} onClose={()=>{setManageStorage(false);setEntered(false);setFresh(false);engine.retryLoad();}} onComplete={()=>{setManageStorage(false);setEntered(false);setFresh(false);setToast('');clearPresentationDrafts();engine.retryLoad();}}/>;
 if(status==='locked')return <div className="loading-screen"><BrandMark/><h1>戰役已在另一個分頁開啟</h1><p>{engine.error}</p><button onClick={engine.retryLoad}>重新取得寫入權並重試</button><button onClick={()=>setManageStorage(true)}>管理本機戰役存檔</button></div>;
 if(entryAssets)return <><ArtLoading paths={entryAssets} onCancel={()=>{entryGeneration.current++;setEntryAssets(null);setFresh(false);setEntered(false);}}/>{toastUI}</>;
 if(fresh)return <><Start busy={busy||updates.updating} hasSave={!!world||!!engine.incompatibleStart||engine.campaignStatus==='historical'} incompatible={!!engine.incompatibleStart||engine.campaignStatus==='historical'} onClose={()=>setFresh(false)} onStart={(civilizationId,seed,speed,name,offlineHours)=>transition('start',{civilizationId,seed,speed,name,offlineHours})}/>{toastUI}</>;
 if(entered&&world&&!home&&f&&world.extinction?.extinct.includes(f.id))return <>{view==='reports'?<><button onClick={()=>setView('city')}>返回滅國畫面</button><FormalReportsView world={world} busy={busy||updates.updating} rows={engine.reports} data={engine.reportData} epoch={engine.reportEpoch} status={engine.reportStatus} send={engine.send} initialFilter="battle" onMap={()=>setView('city')}/></>:<RebirthView key={engine.previewBranch} world={world} issue={engine.issue} busy={engine.inputBusy||updates.updating} onHome={()=>setEntered(false)} onReports={()=>setView('reports')} onNew={()=>setFresh(true)} mobile={mobile} onLoad={()=>fileInput.current?.click()} onExport={()=>engine.send({type:'export',mode:'full'})}/>} {fileControl}{importModal}{toastUI}</>;
 if(!entered||!world||!home||!f)return <><Home onManageStorage={()=>setManageStorage(true)} canRecoverNew={status==='error'||status==='ready'} canReplaceIncompatible={!!engine.incompatibleStart} campaignStatus={engine.campaignStatus} onExportRaw={()=>void engine.exportRawBackup()} updateLabel={updateGate.label} updateReason={updateGate.reason} updateCode={updateGate.code} loadPhase={engine.loadPhase} loadProgress={engine.loadProgress} loadEvents={engine.loadEvents} onCancelLoad={engine.cancelLoad} updateStageLabel={updates.label} updatePhase={updates.phase} updateAvailable={updates.available} updating={updates.updating} updateDisabled={updateDisabled} onUpdate={confirmed=>{preserveHistory.current=confirmed===true;void updates.update().finally(()=>{preserveHistory.current=false;});}} onCheck={()=>void checkUpdate()} updateText={updateText} world={world} theme={theme} onThemeChange={setTheme} busy={busy||updates.updating} loading={status==='loading'} error={engine.error} onNew={startNew} onStart={()=>void enterWorld()} onRetry={engine.retryLoad} onExport={mode=>engine.send({type:'export',mode})} onExportLegacy={()=>engine.send({type:'exportLegacy'})} legacyAvailable={engine.legacyAvailable} onImport={()=>fileInput.current?.click()}/>{fileControl}{importModal}{toastUI}</>;
 const props={world,city:home,issue:engine.issue,busy:engine.inputBusy||updates.updating},p=netProduction(world,home);
 return <Fragment key={engine.previewBranch}><PresentationStoreContext.Provider value={engine.presentationStore}><PreviewBranchContext.Provider value={String(engine.previewBranch??'unknown')}><TargetIntelContext.Provider value={engine.readCityIntel}><Shell world={world} city={home} cities={owned} mobile={mobile} view={view} onEra={()=>{navigate('city');setCenterRequest(n=>n+1);}} onView={navigate} onCity={id=>{setSelectedCity(id);setCityName('');setTargetPoint(undefined);}} onHome={()=>setEntered(false)} onResource={setResource} onMore={()=>setMore(true)} moreOpen={more} mobileShortcuts={shortcuts} navigationReminders={navigationReminders} busy={busy||updates.updating} unread={engine.reportStatus?.unread??0} alerts={engine.reportStatus?.alerts??0}>
 {view==='map'&&<FormalWorldMap key={engine.previewBranch} mobile={mobile} world={world} focusPoint={mapPoint} focusCityId={homeId} onSelect={selectMapCity} issue={engine.issue} busy={engine.inputBusy||updates.updating} onSettle={selectMapLand}/>}
 {view==='city'&&<div className="view-scroll city-view"><ConnectedCityPanel store={engine.presentationStore} cityId={home.id} onNavigate={setView} centerRequest={centerRequest} onCenterOpened={centerOpened} buildingRequest={buildingRequest?.cityId===home.id?buildingRequest.kind:undefined} onBuildingOpened={buildingOpened} issue={engine.issue} busy={engine.inputBusy||updates.updating} mobile={mobile} onRename={openRename}/></div>}
 {view==='research'&&<ResearchView {...props} mobile={mobile}/>}{view==='army'&&<ArmyView key={home.id+':'+JSON.stringify(armyTarget)+':'+armyMarchRequest+':'+(targetPoint?targetPoint.x+','+targetPoint.y:'')} {...props} mobile={mobile} onPrerequisite={openRecruitBuilding} initialMarch={armyMarchRequest>0} armyTarget={armyTarget} targetPoint={targetPoint} onMap={p=>{setMapPoint(p);setArmyTarget(undefined);setTargetPoint(undefined);setView('map');}}/>}
 {view==='diplomacy'&&<PoliticsView {...props} onLegion={()=>navigate('legion')}/>}
 {view==='legion'&&<PoliticalCommunityView {...props} onWorld={()=>navigate('diplomacy')} reports={engine.reports} reportFilter={engine.reportData?.filter} send={engine.send}/>}
 {view==='reports'&&<FormalReportsView world={world} busy={busy||updates.updating} rows={engine.reports} data={engine.reportData} epoch={engine.reportEpoch} status={engine.reportStatus} send={engine.send} onMap={p=>{setMapPoint(p);setView('map');}}/>}
 {view==='empire'&&<div className="view-scroll empire-view"><GovernanceView world={world} issue={engine.issue} applyTemplate={engine.applyGovernanceTemplate} batchBusy={engine.governorBatchBusy} busy={engine.inputBusy||updates.updating}/><section className="card v94-market"><h2>市場與物流</h2><p>目前城市：{home.name} · 商隊與治理設定分開處理。</p><FormalDevelopmentPanel key={home.id} {...props} mode="logistics"/></section></div>}
 {view==='tasks'&&<JourneyGoals {...props}/>}
 {view==='settings'&&<div className="view-scroll settings"><Heading title="存檔與戰役設定" subtitle="這是你的單機戰役"/><ThemeSettings theme={theme} onChange={setTheme}/><label className="card quick-settings-toggle"><input type="checkbox" checked={quickPreference.visible} onChange={e=>setQuickPreference(p=>({...p,visible:e.target.checked}))}/>顯示懸浮快速設定</label><CampaignSettings {...props} cityId={home.id}/><DeveloperControls {...props}/><section className="card"><h2>保存與搬移戰役</h2><p>快速存檔不含歷史紀事；完整備份包含紀事。本機進度不會自動同步。</p><div className="settings-actions"><button disabled={busy||updates.updating} onClick={()=>engine.send({type:'sync'})}>立即保存</button><button disabled={busy||updates.updating} onClick={()=>engine.send({type:'load'})}>重新讀取</button><button disabled={busy||updates.updating} onClick={()=>engine.send({type:'export',mode:'quick'})}>快速存檔</button><button disabled={busy||updates.updating} onClick={()=>engine.send({type:'export',mode:'full'})}>完整備份</button><button disabled={busy||updates.updating} onClick={()=>fileInput.current?.click()}>匯入存檔</button><button disabled={busy||updates.updating} onClick={()=>engine.send({type:'backups'})}>查看回復點</button></div><div className="backup-list">{engine.backups.map(b=><div key={b.id}><span><strong>{b.label}</strong><small>{new Date(b.at).toLocaleString('zh-TW')} · {clock(b.time)}</small></span><button disabled={busy||updates.updating} onClick={()=>setRestoreId(b.id)}>回復</button></div>)}</div></section><section className="card"><h2>戰役資料 · v{RELEASE.version}</h2><div className="settings-data"><span>世界種子<strong>{world.seed}</strong></span><span>世界時間<strong>{clock(world.time)}</strong></span><span>速度<strong>{effectiveSpeed(world)}X</strong></span><span>文明<strong>{CIV_NAMES[f.civilizationId]}</strong></span><span>世界<strong>{world.dimensions.width}×{world.dimensions.height}</strong></span><span>勢力／據點<strong>{world.factions.length}／{world.worldLayer?.wildSites.length}</strong></span></div><div className="settings-actions"><button onClick={()=>setEntered(false)}>返回首頁</button><button disabled={busy||updates.updating} onClick={()=>setFresh(true)}>開始另一場戰役</button><button onClick={()=>void checkUpdate()}>檢查更新</button></div><p role="status">{updateText}</p>{updates.available&&<button className="primary" disabled={updateDisabled} onClick={()=>void updates.update()}>{updates.updating?updates.label:'保存進度並載入新版'}</button>}<ReleaseLog/></section></div>}
 </Shell></TargetIntelContext.Provider></PreviewBranchContext.Provider></PresentationStoreContext.Provider>
 {updates.available&&<button className={"update-alert"+(mobile?" formal-mobile-update":"")} disabled={updateDisabled} onClick={()=>void updates.update()}>{updates.updating?updates.label:'新版可用 · 保存並更新'}</button>}
 {engine.offline&&<Dialog title="你離開後的河谷" onClose={engine.clearOffline}><p>離開 {clock(engine.offline.elapsedRealMs)}，世界前進了 {clock(engine.offline.advancedWorldMs)}。</p><p>本局離線上限 {engine.offline.capHours} 現實小時{engine.offline.elapsedRealMs>engine.offline.advancedRealMs?'；超出的時間不再補算。':'。'}</p><ul><li>完成工程 {engine.offline.buildingsCompleted} 項</li><li>訓練部隊 {engine.offline.unitsTrained} 名</li><li>完成科技 {engine.offline.technologiesCompleted} 項</li><li>建立城市 {engine.offline.citiesFounded} 座</li><li>人口變化 {Math.floor(engine.offline.populationChange)}</li></ul><button className="primary" onClick={engine.clearOffline}>回到城市</button></Dialog>}
 {resource&&<Dialog title={home.name+' · '+LABELS[resource]+'產量與倉儲'} onClose={()=>setResource(null)}><table className="hud-table"><tbody><tr><th>實際庫存</th><td>{fmt(home.stock[resource])}</td></tr><tr><th>淨產量／世界時</th><td>{p[resource]>=0?'+':''}{p[resource].toFixed(2)}</td></tr><tr><th>每種倉儲容量</th><td>{fmt(storageCapacity(home))}</td></tr><tr><th>地庫保護</th><td>{fmt(protection(home))}</td></tr><tr><th>入境預約</th><td>{fmt(home.economy?.reservedIncoming[resource]??0)}</td></tr></tbody></table><p>統治初定會降低產量；糧食淨產量已扣除城內、駐外與拓殖護衛軍糧。</p><button onClick={()=>{setResource(null);navigate('empire');}}>前往商隊運輸</button></Dialog>}
 {more&&<Dialog title="戰役總覽" onClose={()=>setMore(false)}><MobileMoreMenu politicalName={politicalCommunityLabel(world)} shortcuts={shortcuts} view={view} onNavigate={navigate} onHome={()=>{setMore(false);setEntered(false);}} onCustomize={()=>{setMore(false);setCustomizeNavigation(true);}} reminders={navigationReminders}><p className="mobile-campaign-time">{clock(world.time)} · {effectiveSpeed(world)}X · {f.name} · v{RELEASE.version}</p>{storageError&&<p role="status">本機儲存空間無法寫入；快捷列僅在這次開啟期間有效。</p>}</MobileMoreMenu></Dialog>}
 {mobile&&customizeNavigation&&<MobileNavigationSettings politicalName={politicalCommunityLabel(world)} shortcuts={shortcuts} onClose={()=>{setCustomizeNavigation(false);setMore(true);}} onSave={ids=>{saveShortcuts(ids);setCustomizeNavigation(false);setMore(true);}}/>}
 {rename&&<Dialog title="城市改名" onClose={()=>setRename(false)}><label>城市名稱<input value={cityName} maxLength={24} onChange={e=>setCityName(e.target.value)}/></label><div className="dialog-actions"><button disabled={engine.inputBusy||!cityName.trim()} onClick={()=>{engine.issue({type:'city.rename',cityId:home.id,name:cityName.trim()});setRename(false);}}>確認改名</button></div></Dialog>}
 <QuickSettings {...props} cityId={home.id} preference={quickPreference} onPreference={setQuickPreference}/>
 {restoreId!==null&&<Dialog title="回復先前戰役" onClose={()=>setRestoreId(null)}><p>目前進度先建立回復點，再載入選定戰役。世界從回復時間繼續。</p><div className="dialog-actions"><button onClick={()=>setRestoreId(null)}>取消</button><button className="primary" disabled={busy||updates.updating} onClick={()=>{transition('restore',{id:restoreId});setRestoreId(null);}}>確認回復</button></div></Dialog>}{fileControl}{importModal}{toastUI}</Fragment>;
}
