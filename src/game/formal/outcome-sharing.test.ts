import {expect,it} from 'vitest';
import {advanceFormal,advanceFormalCooperative} from './reducer';
import {createFormalFixture} from './fixture';
import {order} from './developmentTestSupport';
import {adoptReplayPendingMembership,beginReplayPendingMembership,bindLedger,commandHistory,copyHistory,emptyVerifiedLedger,recordOriginalRejection} from './commandLedger';
import {eventId,sequenceKey} from './ids';

async function withRejected(){
 const w=createFormalFixture();
 const owner=bindLedger(w,await emptyVerifiedLedger(w.campaignId));
 const reject=order(w,{type:'city.rename',cityId:w.cities[0].id,name:'first'},'outcome-fixture');
 recordOriginalRejection(owner,reject,{commandId:reject.commandId,status:'rejected',revision:owner.revision,reason:'test'});
 expect(owner.ledger!.outcomes).toHaveLength(1);
 return {owner,reject};
}
it('public and non-leased copies retain deep isolation of rejected outcomes',async()=>{
 for(const share of [false,true]){
  const {owner}=await withRejected(),draft=copyHistory(owner,{...owner},share);
  expect(draft.ledger!.outcomes).toEqual(owner.ledger!.outcomes);
  expect(draft.ledger!.outcomes![0]).not.toBe(owner.ledger!.outcomes![0]);
  draft.ledger!.outcomes![0].ack.reason='modified';
  expect(owner.ledger!.outcomes![0].ack.reason).toBe('test');
 }
});
it('attached draft arrays can filter and append without altering the parent or discarded siblings',async()=>{
 const {owner,reject}=await withRejected();beginReplayPendingMembership(owner);
 const x=copyHistory(owner,{...owner},true),y=copyHistory(owner,{...owner},true);
 commandHistory(x).push({commandId:reject.commandId,issuerId:reject.issuerId,fingerprint:'test',committedRevision:100,disposition:'applied'});
 const discarded=order(owner,{type:'city.rename',cityId:owner.cities[0].id,name:'second'},'outcome-discarded');
 recordOriginalRejection(y,discarded,{commandId:discarded.commandId,status:'rejected',revision:owner.revision,reason:'discarded'});
 expect(owner.ledger!.outcomes).toHaveLength(1);expect(y.ledger!.outcomes).toHaveLength(2);
 adoptReplayPendingMembership(owner,x);Object.assign(owner,x);
 expect(owner.ledger!.outcomes).toHaveLength(0);expect(y.ledger!.outcomes).toHaveLength(2);
});
it('sync and cooperative replay normalize rejection revisions without touching the caller',async()=>{
 const {owner}=await withRejected();
 owner.clockMode='offline';
 const id=eventId(sequenceKey(owner.sequences.event++));
 owner.events.push({type:'fixture.marker',id,at:owner.time+1,marker:'outcome fixture'});
 const fromRevision=owner.ledger!.outcomes![0].ack.revision;
 const a=advanceFormal(owner,owner.time+1),b=await advanceFormalCooperative(owner,owner.time+1);
 expect(a.world).toEqual(b.world);
 expect(a.world.ledger!.outcomes![0].ack.revision).toBe(a.world.revision);
 expect(owner.ledger!.outcomes![0].ack.revision).toBe(fromRevision);
});
