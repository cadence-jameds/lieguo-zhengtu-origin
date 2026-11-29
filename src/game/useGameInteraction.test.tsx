// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {useGame} from './useGame';
import {createFormalFixture,fixtureIds} from './formal/fixture';
import {fixtureStream} from './formal/projectionFixtureSupport';
import {fixtureProjection} from './formal/projectionTestSupport';
import type {FormalWorld} from './formal/model';
import {governanceBase} from './governanceAdmission';
import {order} from './formal/testSupport';
import {playerOrderBase} from './orderAdmission';
vi.mock('./saveLock',()=>({withSaveLock:async(_locks:unknown,_signal:unknown,run:()=>Promise<void>)=>run()}));
let root:Root,container:HTMLDivElement,engine:ReturnType<typeof useGame>,port:FakeWorker,w:FormalWorld;
class FakeWorker {
 onmessage:((event:{data:unknown})=>void)|null=null;onerror:((event:{message:string})=>void)|null=null;sent:any[]=[];
 readonly stream=fixtureStream();terminated=false;
 constructor(){port=this;}
 postMessage(data:unknown){this.sent.push(structuredClone(data));}
 terminate(){this.terminated=true;}
 emit(data:unknown){this.onmessage?.({data});}
}
const state=(world:FormalWorld,base=0)=>({type:'state',commandEpoch:'1234567890abcdef1234567890abcdef.1.0',projection:port.stream.publish(world,{branch:0,writerEpoch:0},true),passiveRevisionBase:base,clock:{campaignId:world.campaignId,time:world.time,speed:world.speed,running:true}});
function expectDisplayed(source:FormalWorld){expect(engine.world).toEqual(fixtureProjection(source,engine.world!.projection));expect(engine.world).not.toHaveProperty('commandReceipts');expect(engine.world).not.toHaveProperty('ledger');}
function Surface(){engine=useGame();return <button disabled={engine.inputBusy} onClick={()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'改名'})}>確認</button>;}
beforeEach(async()=>{
 sessionStorage.removeItem('formal-command-drafts-v1');
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('Worker',FakeWorker);Object.defineProperty(navigator,'locks',{configurable:true,value:{}});w=createFormalFixture();container=document.createElement('div');document.body.append(container);root=createRoot(container);await act(async()=>root.render(<Surface/>));await act(async()=>port.emit(state(w)));port.sent=[];
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();delete (navigator as any).locks;vi.unstubAllGlobals();});
it('stalled startup releases its session and retry creates a new Worker; old messages cannot complete it',async()=>{
 vi.useFakeTimers();try{await act(async()=>engine.retryLoad());const stopped=port;await act(async()=>vi.advanceTimersByTimeAsync(30000));expect(stopped.terminated).toBe(true);expect(engine.status).toBe('error');
 await act(async()=>engine.restartForNew());const restarted=port;expect(restarted).not.toBe(stopped);expect(restarted.sent[0]).toMatchObject({type:'load',startupRecovery:true});expect(engine.status).toBe('loading');
 await act(async()=>stopped.emit(state(w)));expect(engine.status).toBe('loading');await act(async()=>restarted.emit(state(w)));expect(engine.status).toBe('ready');expect(engine.error).toBe('');
 }finally{vi.useRealTimers();}
});
it('storage management shuts down the Worker and rejects sends before a real restart',async()=>{
 const stopped=port;await act(async()=>engine.suspendForStorage());expect(stopped.terminated).toBe(true);expect(engine.busy).toBe(false);const count=stopped.sent.length;await act(async()=>engine.send({type:'sync'}));expect(stopped.sent).toHaveLength(count);
 await act(async()=>engine.retryLoad());expect(port).not.toBe(stopped);expect(port.sent[0]).toMatchObject({type:'load'});
});
it('restart fences the previous Worker synchronously, before React effect cleanup',async()=>{
 const old=port;await act(async()=>{engine.retryLoad();expect(old.terminated).toBe(true);old.emit(state(w));});expect(engine.status).toBe('loading');expect(engine.world).toBe(null);
});
it('terminal Ack with the final world frame lost recovers without another tick or command; stale snapshots do not fake display convergence',async()=>{
 vi.useFakeTimers();try{
  await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'最後畫面'}));const sent=port.sent[0],initial=engine.world;
  await act(async()=>port.emit({type:'commandAck',campaignId:w.campaignId,ack:{commandId:sent.order.commandId,status:'committed',revision:1}}));expect(engine.commandRows[0].state).toBe('committed');await act(async()=>vi.advanceTimersByTime(249));expect(port.sent.filter(r=>r.type==='snapshot')).toHaveLength(0);await act(async()=>vi.advanceTimersByTime(1));expect(port.sent.filter(r=>r.type==='snapshot')).toHaveLength(1);expect(engine.presentationStore.getHealth().state).toBe('recovering');expect(engine.world).toBe(initial);
  await act(async()=>port.emit(state(w)));expect(engine.world).toBe(initial);expect(engine.presentationStore.getHealth().state).toBe('recovering');
  const latest={...w,revision:1,cities:w.cities.map((c,i)=>i?c:{...c,name:'最後畫面'})};await act(async()=>port.emit(state(latest)));expect(engine.world!.cities[0].name).toBe('最後畫面');expect(engine.presentationStore.getHealth().state).toBe('ready');await act(async()=>vi.advanceTimersByTime(10000));expect(port.sent.filter(r=>r.type==='command')).toHaveLength(1);expect(port.sent.filter(r=>r.type==='commandQuery')).toHaveLength(0);expect(port.sent.filter(r=>r.type==='snapshot')).toHaveLength(1);
 }finally{vi.useRealTimers();}
});
it('an old campaign Ack with the same command ID cannot replace the new campaign operation feedback',async()=>{
 const uuid=vi.spyOn(crypto,'randomUUID').mockReturnValue('11111111-1111-4111-8111-111111111111');
 try{
  await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'舊戰役'}));const old=port.sent[0];
  const next={...w,campaignId:'campaign:replacement' as FormalWorld['campaignId']};await act(async()=>port.emit(state(next)));
  await act(async()=>engine.send({type:'command',order:{...old.order,campaignId:next.campaignId,payload:{type:'city.rename',cityId:fixtureIds.home,name:'新戰役'}}}));const latest=port.sent.at(-1);expect(latest.order.commandId).toBe(old.order.commandId);
  await act(async()=>port.emit({type:'commandAck',campaignId:w.campaignId,ack:{commandId:old.order.commandId,status:'committed',revision:1}}));expect(engine.notice).toContain('受理中');expect(engine.commandRows.find(r=>r.order.campaignId===next.campaignId)!.state).toBe('created');
  await act(async()=>port.emit({type:'commandAck',campaignId:next.campaignId,ack:{commandId:latest.order.commandId,status:'rejected',requiresConfirmation:true,revision:0,reason:'原始意圖已失效'}}));expect(engine.notice).toBe('原始意圖已失效');expect(engine.commandRows.find(r=>r.order.campaignId===next.campaignId)!.state).toBe('needs-confirmation');
 }finally{uuid.mockRestore();}
});
it('background state and unrelated completions preserve pending tracking while command input remains available',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'甲'}));const first=port.sent[0];expect(engine.busy).toBe(true);expect(container.querySelector('button')!.disabled).toBe(false);
 await act(async()=>{port.emit(state({...w,time:1000,revision:1}));port.emit({type:'requestDone',requestId:'unrelated'});});expect(engine.busy).toBe(true);
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.support,name:'乙'}));const second=port.sent[1];expect(port.sent).toHaveLength(2);expect(first.order.commandId).not.toBe(second.order.commandId);expect(engine.commandRows).toHaveLength(2);
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'committed',revision:2}});port.emit({type:'requestDone',requestId:first.requestId});});expect(engine.busy).toBe(true);
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:second.order.commandId,status:'committed',revision:3}});port.emit({type:'requestDone',requestId:second.requestId});});expect(engine.busy).toBe(false);expect(engine.commandRows.every(r=>r.state==='committed')).toBe(true);
});
it('revision rejection is terminal and later snapshots never resubmit the failed intention',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'甲'}));const first=port.sent[0],next={...w,time:10000,revision:1};
 await act(async()=>{port.emit(state(next));port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'rejected',revision:1,reason:'世界版本已更新，請重新確認狀態。'}});port.emit(state(next));port.emit({type:'requestDone',requestId:first.requestId});});
 expect(port.sent).toHaveLength(1);expect(engine.busy).toBe(false);expect(engine.notice).toContain('重新確認');
 await act(async()=>port.emit(state({...next,time:20000,revision:2})));expect(port.sent).toHaveLength(1);expect(engine.notice).toContain('重新確認');
});
it('rapid distinct clicks each get Created and T1 Durable feedback without claiming committed success',async()=>{
 await act(async()=>{engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'甲'});engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'乙'});});
 expect(port.sent).toHaveLength(2);expect(engine.commandRows.map(r=>r.state)).toEqual(['created','created']);expect(engine.notice).toContain('尚未持久保存');
 const [first,second]=port.sent;
 await act(async()=>port.emit({type:'commandReceived',commandId:second.order.commandId,requestId:second.requestId}));expect(engine.notice).toContain('尚未持久保存');
 await act(async()=>port.emit({type:'commandDurable',row:{order:second.order,commandId:second.order.commandId,state:'pending',sequence:2}}));expect(engine.notice).toContain('已持久接收');expect(engine.notice).not.toContain('已提交');
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'committed',revision:1}});port.emit({type:'requestDone',requestId:first.requestId});port.emit({type:'commandAck',ack:{commandId:second.order.commandId,status:'rejected',revision:1,reason:'城市實際庫存不足。'}});port.emit({type:'requestDone',requestId:second.requestId});});
 expect(engine.notice).toBe('城市實際庫存不足。');expect(engine.busy).toBe(false);expect(port.sent).toHaveLength(2);expect(engine.commandRows.map(r=>r.state)).toEqual(['committed','rejected']);
});
it('old receipts, terminal acknowledgements and background notices cannot overwrite the current click',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'甲'}));const first=port.sent[0];
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'rejected',revision:0,reason:'第一次失敗'}});port.emit({type:'requestDone',requestId:first.requestId});});
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'乙'}));const second=port.sent[1];
 await act(async()=>{port.emit({type:'commandReceived',commandId:first.order.commandId});port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'committed',revision:1}});port.emit({type:'notice',text:'背景訊息'});port.emit({type:'requestDone',requestId:first.requestId});});
 expect(engine.notice).toContain('受理中');expect(engine.busy).toBe(true);
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:second.order.commandId,status:'committed',revision:1}});port.emit({type:'requestDone',requestId:second.requestId});});expect(engine.notice).toBe('命令已提交。');expect(engine.busy).toBe(false);
});
it('construction stamps the rendered target even if a Worker snapshot changes the ref before React commits',async()=>{
 const payload={type:'building.upgrade' as const,cityId:fixtureIds.home,key:'center'},renderedIssue=engine.issue;
 const next=structuredClone(w);next.revision=1;next.cities[0].buildings.center=2;
 await act(async()=>{port.emit(state(next,1));renderedIssue(payload);});
 const request=port.sent[0];expect(engine.world!.cities[0].buildings.center).toBe(2);expect(request.order.expectedRevision).toBe(w.revision);expect(request.playerBase).toEqual(playerOrderBase(w,payload));
});
it('actual event/command revision changes reject the pending intention without automatic resubmission',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'甲'}));const first=port.sent[0];
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'rejected',revision:1,reason:'世界版本已更新，請重新確認狀態。'}});port.emit(state({...w,time:10000,revision:1},1));port.emit({type:'requestDone',requestId:first.requestId});});expect(port.sent).toHaveLength(1);expect(engine.busy).toBe(false);expect(engine.notice).toContain('重新確認');
});
it('governance uses the rendered configuration precondition even when a newer snapshot arrives before submission',async()=>{
 const base=governanceBase(w,fixtureIds.home);await act(async()=>port.emit(state({...w,revision:1,time:1000},1)));
 await act(async()=>engine.issue({type:'governance.set',cityId:fixtureIds.home,enabled:true,policy:'reserve',budget:2400,reserve:180},base));const r=port.sent[0];expect(r.order.expectedRevision).toBe(w.revision);expect(r.governanceBase).toEqual(base);
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:r.order.commandId,status:'rejected',revision:1,reason:'治理狀態已更新，已刷新城市資料；請確認方針、預算及保留量後再次套用。'}});port.emit(state({...w,revision:1,time:1000},1));port.emit({type:'requestDone',requestId:r.requestId});});expect(port.sent).toHaveLength(1);expect(engine.busy).toBe(false);expect(engine.notice).toContain('再次套用');
});

it('v2 entity patches keep static identity and a mismatched stream requests one new projection snapshot',async()=>{
 const prior=engine.world!,next={...w,time:10000,revision:1},patch=port.stream.publish(next,{branch:0,writerEpoch:0});await act(async()=>port.emit({type:'state',projection:patch,passiveRevisionBase:0,clock:{campaignId:w.campaignId,time:10000,speed:1,running:true}}));expectDisplayed(next);expect(engine.world!.cities).toBe(prior.cities);expect(port.sent).toHaveLength(0);
 const bad=structuredClone(port.stream.publish({...next,time:20000,revision:2},{branch:0,writerEpoch:0}));bad.baseSequence=0;await act(async()=>port.emit({type:'state',projection:bad}));expectDisplayed(next);expect(port.sent).toEqual([{type:'snapshot'}]);expect(engine.busy).toBe(false);
});
it('historical intel query correlates Worker responses without holding the command button; lookup failure leaves the world ready',async()=>{
 const promise=engine.readCityIntel(w,fixtureIds.home),query=port.sent[0];expect(query.type).toBe('cityIntel');expect(query.reportCursor).toBe(w.sequences.report);expect(engine.busy).toBe(false);
 await act(async()=>port.emit({type:'cityIntel',queryId:query.queryId,data:{}}));await expect(promise).resolves.toEqual({});
 const failed=engine.readCityIntel(w,'wild:test',4);expect(port.sent[1].generation).toBe(4);const observed=failed.catch(e=>e.message);
 await act(async()=>port.emit({type:'cityIntel',queryId:port.sent[1].queryId,error:'查詢失敗'}));expect(await observed).toBe('查詢失敗');expect(engine.status).toBe('ready');expectDisplayed(w);expect(engine.error).toBe('');
});
it('update save waits for its own durable acknowledgement, not an unrelated sync or request completion',async()=>{
 let saved=false,promise!:Promise<void>;await act(async()=>{promise=engine.sync().then(()=>{saved=true;});});const request=port.sent[0];expect(request.type).toBe('sync');expect(engine.busy).toBe(true);
 await act(async()=>{port.emit({type:'synced',requestId:'other'});port.emit({type:'requestDone',requestId:'other'});});expect(saved).toBe(false);
 await act(async()=>{port.emit({type:'synced',requestId:request.requestId});port.emit({type:'requestDone',requestId:request.requestId});await promise;});expect(saved).toBe(true);expect(engine.busy).toBe(false);
});
it('update save rejects storage failure and rejects a completed request that never acknowledged saving',async()=>{
 let observed!:Promise<string|void>;await act(async()=>{observed=engine.sync().catch(e=>e.message);});const first=port.sent[0];await act(async()=>{port.emit({type:'error',requestId:first.requestId,text:'IDB failure'});port.emit({type:'requestDone',requestId:first.requestId});});expect(await observed).toBe('IDB failure');expect(engine.error).toContain('本機戰役與回復點保留');expect(engine.error).not.toContain('IDB failure');expect(engine.busy).toBe(false);
 await act(async()=>{observed=engine.sync().catch(e=>e.message);});await act(async()=>port.emit({type:'requestDone',requestId:port.sent[1].requestId}));expect(await observed).toContain('保存未完成');expect(engine.busy).toBe(false);
});
it('fresh lower progress after a completed replay keeps a responsive resume alive for more than thirty seconds',async()=>{
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
 try{
  await act(async()=>{port.emit({type:'phase',text:'讀取與驗證本機存檔'});port.emit({type:'phase',text:'推進離線期間的世界'});port.emit({type:'progress',progress:1,events:19569});port.emit(state(w));});
  expect(engine.status).toBe('ready');expect(engine.loadEvents).toBe(19569);
  await act(async()=>port.emit({type:'phase',text:'讀取與驗證本機存檔'}));expect(engine.loadEvents).toBe(0);expect(engine.loadProgress).toBeNull();
  await act(async()=>port.emit({type:'phase',text:'推進離線期間的世界'}));
  for(const events of [1,16,32]){
   await act(async()=>{await vi.advanceTimersByTimeAsync(20000);port.emit({type:'progress',progress:events/64,events});});
   expect(port.terminated).toBe(false);expect(engine.status).toBe('loading');expect(engine.loadEvents).toBe(events);
  }
  await act(async()=>port.emit(state(w)));await act(async()=>vi.advanceTimersByTimeAsync(30000));
  expect(engine.status).toBe('ready');expect(port.terminated).toBe(false);expect(engine.error).toBe('');
 }finally{vi.clearAllTimers();vi.useRealTimers();}
});
it('repeated same-cycle event counts do not conceal a genuinely stalled replay from the watchdog',async()=>{
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
 try{
  await act(async()=>{port.emit({type:'phase',text:'讀取與驗證本機存檔'});port.emit({type:'phase',text:'推進離線期間的世界'});port.emit({type:'progress',progress:.1,events:16});});
  await act(async()=>{await vi.advanceTimersByTimeAsync(20000);port.emit({type:'progress',progress:.5,events:16});});
  await act(async()=>vi.advanceTimersByTimeAsync(9999));expect(port.terminated).toBe(false);expect(engine.status).toBe('loading');
  await act(async()=>vi.advanceTimersByTimeAsync(1));expect(port.terminated).toBe(true);expect(engine.status).toBe('error');expect(engine.error).toContain('超過 30 秒沒有回應');expectDisplayed(w);
 }finally{vi.clearAllTimers();vi.useRealTimers();}
});
it('T1 failure retains the exact recoverable operation and retry uses the original identity; Durable removes the draft',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'保留原始內容'}));const first=port.sent[0];
 await act(async()=>port.emit({type:'commandReceiveFailed',commandId:first.order.commandId,text:'命令未持久接收：QuotaExceededError'}));expect(engine.commandRows.find(r=>r.commandId===first.order.commandId)!.state).toBe('receive-failed');
 const drafts=JSON.parse(sessionStorage.getItem('formal-command-drafts-v1')!);expect(drafts.find((r:any)=>r.order.commandId===first.order.commandId).order).toEqual(first.order);
 await act(async()=>engine.retryReceive(engine.commandRows.find(r=>r.commandId===first.order.commandId)!));expect(port.sent.at(-1).order).toEqual(first.order);
 await act(async()=>port.emit({type:'commandDurable',row:{commandId:first.order.commandId,order:first.order,state:'pending',sequence:1}}));expect(JSON.parse(sessionStorage.getItem('formal-command-drafts-v1')!).some((r:any)=>r.order.commandId===first.order.commandId)).toBe(false);expect(engine.commandRows.find(r=>r.commandId===first.order.commandId)!.state).toBe('pending');
});
it('branch transition blocks new intake with explicit feedback and no command is silently accepted',async()=>{
 await act(async()=>engine.send({type:'import',text:'synthetic',transitionId:'branch'}));expect(engine.inputBusy).toBe(true);
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'不能跨分支'}));expect(port.sent.filter(r=>r.type==='command')).toHaveLength(0);expect(engine.feedback.text).toContain('操作未受理');
});
it('a terminal T1 result is shown immediately and an older delayed Ack cannot overwrite the newer outcome',async()=>{
 await act(async()=>{engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'較早'});engine.issue({type:'city.rename',cityId:fixtureIds.support,name:'最新'});});const [first,second]=port.sent;
 const terminal={commandId:second.order.commandId,status:'rejected',revision:1,reason:'最新操作需要重新確認。'};
 await act(async()=>port.emit({type:'commandDurable',row:{order:second.order,commandId:second.order.commandId,state:'needs-confirmation',sequence:2,ack:terminal}}));expect(engine.feedback.kind).toBe('error');expect(engine.notice).toBe(terminal.reason);
 await act(async()=>{port.emit({type:'commandAck',ack:{commandId:first.order.commandId,status:'committed',revision:1}});port.emit({type:'requestDone',requestId:first.requestId});});expect(engine.notice).toBe(terminal.reason);expect(engine.commandRows.find(r=>r.commandId===first.order.commandId)!.state).toBe('committed');
 await act(async()=>port.emit({type:'requestDone',requestId:second.requestId}));expect(engine.busy).toBe(false);
});
it('each command keeps its own deadline while B/C rows continue updating; pending queries retain recovery until terminal authority',async()=>{
 vi.useFakeTimers();
 try{
  await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'A'}));const a=port.sent.at(-1);
  const pending=(request:any)=>({type:'commandStatus',row:{order:request.order,commandId:request.order.commandId,state:'pending',sequence:1}});
  for(const name of ['B','C']){await act(async()=>vi.advanceTimersByTime(10000));await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.support,name}));await act(async()=>port.emit(pending(port.sent.at(-1))));}
  await act(async()=>vi.advanceTimersByTime(10000));
  expect(engine.commandRows.find(r=>r.commandId===a.order.commandId)!.state).toBe('blocked');expect(port.sent.filter(r=>r.type==='commandQuery'&&r.commandId===a.order.commandId)).toHaveLength(1);
  await act(async()=>port.emit(pending(a)));expect(engine.commandRows.find(r=>r.commandId===a.order.commandId)!.state).toBe('blocked');expect(engine.commandRows.find(r=>r.commandId===a.order.commandId)!.text).toContain('重新載入');
  await act(async()=>port.emit({type:'commandAck',ack:{commandId:a.order.commandId,status:'committed',revision:1}}));expect(engine.commandRows.find(r=>r.commandId===a.order.commandId)!.state).toBe('committed');expect(engine.feedback.text).not.toBe('命令已提交。');
 }finally{vi.useRealTimers();}
});
it.each(['committed','rejected'] as const)('timed out pending stays visibly blocked until authoritative %s arrives',async status=>{
 vi.useFakeTimers();try{
  await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'timeout'}));const request=port.sent.at(-1),row={order:request.order,commandId:request.order.commandId,state:'pending',sequence:1};
  await act(async()=>vi.advanceTimersByTime(30000));await act(async()=>port.emit({type:'commandStatus',row}));expect(engine.commandRows.at(-1)!.state).toBe('blocked');expect(engine.feedback.kind).toBe('uncertain');
  await act(async()=>port.emit({type:'commandAck',ack:{commandId:request.order.commandId,status,revision:1,reason:status==='rejected'?'規則拒絕':undefined}}));expect(engine.commandRows.at(-1)!.state).toBe(status);expect(engine.commandRows.at(-1)!.text).not.toContain('等待結果逾時');expect(engine.feedback.kind).toBe(status==='committed'?'success':'error');
 }finally{vi.useRealTimers();}
});
it('after Worker interruption and remount a durable command remains queryable by its original identity',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'restart'}));const original=port.sent.at(-1).order;
 await act(async()=>port.onerror?.({message:'Worker terminated'}));await act(async()=>root.unmount());root=createRoot(container);await act(async()=>root.render(<Surface/>));await act(async()=>{port.emit(state(w));port.emit({type:'commandList',rows:[{order:original,commandId:original.commandId,state:'pending',sequence:1}]});});
 await act(async()=>engine.queryCommand(engine.commandRows.find(r=>r.commandId===original.commandId)!));expect(port.sent.at(-1)).toMatchObject({type:'commandQuery',campaignId:original.campaignId,commandId:original.commandId});
});
it('a terminal Ack cancels its deadline synchronously before React effects flush',async()=>{
 vi.useFakeTimers();try{
  await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'deadline-race'}));const request=port.sent.at(-1);
  await act(async()=>{port.emit({type:'commandAck',ack:{commandId:request.order.commandId,status:'committed',revision:1}});vi.advanceTimersByTime(30000);});
  expect(engine.commandRows.at(-1)!.state).toBe('committed');expect(port.sent.filter(r=>r.type==='commandQuery'&&r.commandId===request.order.commandId)).toHaveLength(0);
 }finally{vi.useRealTimers();}
});
it('retired query preserves the original recoverable draft until explicit confirmation creates a fresh identity',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'保存原始意圖'}));const request=port.sent.at(-1),original=structuredClone(request.order);
 await act(async()=>port.emit({type:'commandUnavailable',availability:'retired',campaignId:original.campaignId,commandId:original.commandId}));expect(engine.commandRows.at(-1)!.state).toBe('retired');expect(JSON.parse(sessionStorage.getItem('formal-command-drafts-v1')!).some((r:any)=>r.order.commandId===original.commandId&&r.retired)).toBe(true);
 const sent=port.sent.length;await act(async()=>engine.retryReceive(engine.commandRows.at(-1)!));expect(port.sent).toHaveLength(sent);
 await act(async()=>engine.confirmCommand(engine.commandRows.at(-1)!));const confirmed=port.sent.at(-1);expect(confirmed.type).toBe('command');expect(confirmed.order.commandId).not.toBe(original.commandId);expect(confirmed.order.payload).toEqual(original.payload);expect(engine.commandRows[0].order).toEqual(original);const drafts=JSON.parse(sessionStorage.getItem('formal-command-drafts-v1')!);expect(drafts.some((r:any)=>r.order.commandId===original.commandId)).toBe(false);expect(drafts.some((r:any)=>r.order.commandId===confirmed.order.commandId)).toBe(true);
});
it('an unused current identity can safely resend its exact original envelope after a missing-row query',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'尚未持久接收'}));const request=port.sent.at(-1);await act(async()=>port.emit({type:'commandUnavailable',availability:'unreceived',campaignId:request.order.campaignId,commandId:request.order.commandId}));expect(engine.commandRows.at(-1)!.state).toBe('receive-failed');await act(async()=>engine.retryReceive(engine.commandRows.at(-1)!));expect(port.sent.at(-1).order).toEqual(request.order);
});
it('never confirms an old campaign draft against another campaign with matching city IDs',async()=>{
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'原戰役目標'}));const original=port.sent.at(-1).order;
 await act(async()=>port.emit({type:'commandUnavailable',availability:'retired',campaignId:original.campaignId,commandId:original.commandId}));const row=engine.commandRows.at(-1)!;
 const other=structuredClone(w);other.campaignId='campaign:other' as typeof other.campaignId;await act(async()=>port.emit(state(other)));const sent=port.sent.length;
 await act(async()=>engine.confirmCommand(row));expect(port.sent).toHaveLength(sent);expect(engine.feedback.text).toContain('另一戰役');expect(sessionStorage.getItem('formal-command-drafts-v1')).toContain(original.commandId);
});

it('keeps old outcomes queryable without announcing them, but flags new or resumed conflicts',async()=>{
 const old=order(w,'historical',{type:'city.rename',cityId:fixtureIds.home,name:'舊指令'});
 const resumed=order(w,'resume',{type:'city.rename',cityId:fixtureIds.support,name:'補做'});
 const ack=(order:typeof old)=>({commandId:order.commandId,status:'rejected',requiresConfirmation:true,revision:0,reason:'世界狀態已變更'});
 const historical={commandId:old.commandId,order:old,state:'needs-confirmation',sequence:1,ack:ack(old)};
 const foreign={...historical,order:{...old,campaignId:'campaign:other'}};
 await act(async()=>port.emit({type:'commandList',rows:[foreign]}));
 expect(engine.commandRows.find(r=>r.order.campaignId===foreign.order.campaignId)?.outsideActiveCampaign).toBe(true);
 const pending={commandId:resumed.commandId,order:resumed,state:'pending',sequence:2};
 await act(async()=>port.emit({type:'commandList',rows:[historical,pending]}));
 const get=(id:string)=>engine.commandRows.find(r=>r.commandId===id&&r.order.campaignId===w.campaignId)!;
 expect(get(old.commandId)).toMatchObject({order:old,state:'needs-confirmation'});
 expect(get(old.commandId).announceTerminalFailure).toBeUndefined();
 await act(async()=>engine.queryCommand(get(old.commandId)));
 await act(async()=>{port.emit({type:'commandStatus',row:historical});port.emit({type:'commandAck',campaignId:w.campaignId,ack:ack(old)});});
 expect(get(old.commandId).announceTerminalFailure).toBeUndefined();
 await act(async()=>port.emit({type:'commandAck',campaignId:w.campaignId,ack:ack(resumed)}));
 expect(get(resumed.commandId)).toMatchObject({order:resumed,state:'needs-confirmation',announceTerminalFailure:true});
 await act(async()=>engine.issue({type:'city.rename',cityId:fixtureIds.home,name:'新指令'}));
 const fresh=port.sent.at(-1)!.order;
 await act(async()=>port.emit({type:'commandAck',campaignId:w.campaignId,ack:ack(fresh)}));
 expect(get(fresh.commandId)).toMatchObject({order:fresh,state:'needs-confirmation',announceTerminalFailure:true});
});

it('batch serializes one normal durable order per city; waits for authority and rendered revision before next',async()=>{
 const {battlefield}=await import('./formal/combatTestSupport'),{build}=await import('./formal/developmentTestSupport');
 const {ADMIN_COORDINATION}=await import('./administration');
 const scenario=battlefield(),[a,b]=scenario.cities;
 scenario.factions.find(f=>f.id===scenario.playerFactionId)!.techIds.push(ADMIN_COORDINATION);
 b.ownerFactionId=scenario.playerFactionId;build(a,'townhall',1);build(b,'townhall',1);
 await act(async()=>port.emit(state(scenario)));port.sent=[];
 let result:ReturnType<typeof engine.applyGovernanceTemplate>|undefined;
 await act(async()=>{result=engine.applyGovernanceTemplate([a.id,b.id],{name:'測試',policy:'reserve',budget:0,reserve:900});});
 const sent=()=>port.sent.filter(r=>r.type==='command');
 expect(sent()).toHaveLength(1);expect(sent()[0].order.payload).toMatchObject({type:'governance.set',cityId:a.id,enabled:false,budget:0});
 const first=sent()[0].order;
 await act(async()=>port.emit({type:'commandDurable',row:{campaignId:first.campaignId,commandId:first.commandId,order:first,state:'pending'}}));
 expect(sent()).toHaveLength(1);
 const ok=(o:typeof first,revision:number)=>({type:'commandAck',campaignId:o.campaignId,ack:{commandId:o.commandId,status:'committed',revision}});
 await act(async()=>port.emit(ok(first,1)));
 expect(sent()).toHaveLength(1);
 const committed=structuredClone(scenario);committed.revision=1;
 await act(async()=>port.emit(state(committed)));
 await act(async()=>vi.waitFor(()=>expect(sent()).toHaveLength(2)));
 const second=sent()[1].order;expect(second.expectedRevision).toBe(1);
 expect(second.commandId).not.toBe(first.commandId);expect(second.payload).toMatchObject({type:'governance.set',cityId:b.id,reserve:900});
 await act(async()=>{port.emit(ok(second,2));port.emit(state({...committed,revision:2}));});
 await act(async()=>expect(await result).toEqual([{cityId:a.id,status:'applied'},{cityId:b.id,status:'applied'}]));
});
