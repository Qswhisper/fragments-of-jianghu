// Match RunApi.MaxJourneyActions. A record at the limit is still readable,
// exportable and writable (including retries and updated reading progress).
const KGameJourneyLimit=Object.freeze({
  actions:12000,
  get label(){return this.actions.toLocaleString('en-US')+' 步';},
  exceeded(record){return Array.isArray(record?.actions)&&record.actions.length>this.actions;}
});

/* A replayable journey is the receipt for its unlock and continuity.
   Commit the receipt first, then its effects, and acknowledge them last.
   The same protocol works with the native bridge and with browser storage. */
window.KGameJourneyStore=options=>{
  'use strict';
  const {key,accept,acceptCarry,unlock,review}=options;
  const endKey=key+'-ended',carryKey=key+'-continuity',deliveryKey=key+'-delivery';
  let delivered=false;
  let raw=null,confirmed=null,ended=false,pending=null,notice='',changed=false,unreadable=false;
  try{raw=localStorage.getItem(key);}catch{unreadable=true;}
  if(!unreadable)try{
    const record=JSON.parse(raw||'null');
    if(KGameJourneyLimit.exceeded(record))notice='原行程超过 '+KGameJourneyLimit.label+'上限，无法续行。原记录仍在，未作删改。';
    else if(record&&!accept(record))notice='此行程记录不适用于当前版本，可以开始新行程。';
    else confirmed=record;
  }catch{notice='行程记录无法读取，可以开始新行程。';}

  // This is a cache key, never an authority to grant a win. A recovered result
  // always comes from the engine replaying the actual recorded moves.
  function fingerprint(text){
    let h=2166136261;
    for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
    return h>>>0;
  }
  function journeyMark(s){
    const moves=s.actions||[];
    return [s.rules,s.character,s.seed,s.ascension??0,moves.length,fingerprint(JSON.stringify(moves))].join('|');
  }
  function ensureCurrent(){
    if(unreadable)throw Error('暂时读不到行程，请重试。');
    changed=localStorage.getItem(key)!==raw;
    if(changed)throw Error('本机行程已改变。请先导出当前进度，再重新打开游戏。');
  }
  function readCarry(){
    let text;
    try{text=localStorage.getItem(carryKey);}catch{return {problem:'read'};}
    if(text===null)return {value:null};
    try{
      const value=JSON.parse(text);
      if(value===null||acceptCarry(value))return {value,text};
    }catch{/* A damaged entry must remain available for recovery. */}
    return {problem:'format',text};
  }
  // Keep the exact bytes of the individual entry, including malformed JSON.
  // A retry reuses its copy. Never replace an earlier, different original.
  function preserveEntry(source,text){
    const verify=()=>{
      ensureCurrent();
      if(source!==key&&localStorage.getItem(source)!==text)throw Error('上回旧事已有变动，请重新读取。');
    };
    verify();
    let copy=source+'-invalid';
    for(;;copy+='-copy'){
      const prior=localStorage.getItem(copy);
      if(prior===text)break;
      if(prior===null){localStorage.setItem(copy,text);break;}
    }
    verify();
  }
  function isolateCarry(text){
    preserveEntry(carryKey,text);
    localStorage.removeItem(carryKey);
  }
  function outcome(v){
    if(v.phase!=='Complete')return null;
    return {phase:v.phase,won:v.won,character:v.character,seed:v.seed,ascension:v.ascension??0,
      delivered:!!(review&&v.won&&v.hp>0&&v.continuity?.outcome==='victory'&&v.continuity.milestones?.includes(5)),
      carry:v.continuity?.resolved?JSON.stringify(v.continuityCarry):null};
  }
  function sameRunPrefix(s,t){
    return Array.isArray(s?.actions)&&Array.isArray(t?.actions)&&s.rules===t.rules&&s.character===t.character&&s.seed===t.seed&&
      (s.ascension??0)===(t.ascension??0)&&JSON.stringify(s.initialContinuity??null)===JSON.stringify(t.initialContinuity??null)&&
      s.actions.length<=t.actions.length&&s.actions.every((a,i)=>a.action===t.actions[i].action&&(a.target??-1)===(t.actions[i].target??-1));
  }
  // Keep one previous delivery. While the main receipt is still the latest
  // ending it doubles as the archive. Save a separate copy before replacing
  // it, or when the reader advances past the original interruption.
  function delivery(){
    if(!review||pending?.stage==='review')return null;
    let archive=null;
    const text=localStorage.getItem(deliveryKey);
    try{const value=JSON.parse(text);if(value&&accept(value))archive=value;}catch{}
    if(!delivered||!confirmed)return archive;
    if(!sameDelivery(confirmed,archive))return confirmed;
    return {...confirmed,storyReads:[...new Set([...(confirmed.storyReads||[]),...(archive.storyReads||[])])]};
  }
  function sameDelivery(a,b){return sameRunPrefix(a,b)&&a.actions.length===b.actions.length;}
  function retainDelivery(record){
    const text=JSON.stringify(record);
    if(localStorage.getItem(deliveryKey)!==text)localStorage.setItem(deliveryKey,text);
  }
  function markRead(record,id){
    if(!Number.isInteger(id)||id<1||id>5)return;
    ensureCurrent();
    const prior=delivery();
    if(!sameDelivery(record,prior)||prior.storyReads?.includes(id))return;
    retainDelivery({...prior,storyReads:[...(prior.storyReads||[]),id]});
  }
  function rememberEnding(record){
    // A refused main-key write may still allow the small side record. Only
    // save a completion of the very journey that is still on disk.
    if(!sameRunPrefix(confirmed,record))return;
    try{
      ensureCurrent();
      localStorage.setItem(endKey,JSON.stringify({schema:1,base:fingerprint(raw),recovery:record}));
    }catch{/* With no storage at all the in-memory export remains available. */}
  }
  function acknowledge(){
    // The mark only avoids replay on startup. If it fails, the complete main
    // record is enough to repair both effects at the next inspection.
    try{
      localStorage.setItem(endKey,JSON.stringify({schema:1,journey:journeyMark(confirmed),ended,settled:fingerprint(raw),
        ...(review&&ended?{delivered}:{})}));
    }catch{}
  }
  function commit(task,importing=false){
    try{
      ensureCurrent();
      if(task.stage==='save'){
        // A failed validation (including malformed embedded continuity) leaves
        // no resumable receipt. Keep the original before a new run or import.
        if(raw!==null&&!confirmed)preserveEntry(key,raw);
        if(delivered&&!task.result?.delivered)retainDelivery(delivery());
        try{localStorage.setItem(key,task.text);}
        catch(error){
          if(!importing&&task.result)rememberEnding(task.record);
          throw error;
        }
        raw=task.text;
        confirmed=task.record;
      }
    }catch(error){
      if(importing)throw error; // Import has not displaced the existing record.
      pending=task;
      return false;
    }
    ended=!!task.result;
    delivered=!!task.result?.delivered;
    if(ended){
      try{
        task.stage='unlock';
        unlock(task.result);
        task.stage='carry';
        const value=task.result.carry;
        if(value!=null){
          const prior=readCarry();
          if(prior.problem==='read')throw Error('暂时读不到上回旧事。');
          if(prior.problem==='format')preserveEntry(carryKey,prior.text);
          if(value!==prior.text)localStorage.setItem(carryKey,value);
        }
      }catch{
        // No settled marker. A cold start can reconstruct this task; retries
        // set absolute values, never pay out an action or increase a counter.
        pending=task;
        return false;
      }
    }
    acknowledge();
    pending=null;
    return true;
  }
  function save(record,view,importing=false){
    if(importing&&pending)throw Error('请先保存当前行程。');
    if(pending?.stage==='review'||pending?.stage==='verify')return false;
    const text=JSON.stringify(record),snapshot=JSON.parse(text);
    // Reject before commit can replace even a pending retry or ending marker.
    if(KGameJourneyLimit.exceeded(snapshot))throw Error('行程超过 '+KGameJourneyLimit.label+'上限，原记录未改。');
    return commit({text,record:snapshot,stage:'save',result:outcome(view)},importing);
  }
  // The old receipt is already settled. A lost response is not a defeat.
  // Retry only this lookup, even if re-reading its old marker would fail.
  async function reviewEnding(){
    const task=pending={stage:'review',record:confirmed};
    try{
      ensureCurrent();
      const result=await review(task.record);
      if(pending!==task||typeof result?.delivered!=='boolean')return false;
      ensureCurrent();
      delivered=result.delivered;
      acknowledge();
      pending=null;
      return true;
    }catch{return false;}
  }
  async function inspect(replay){
    if(!confirmed)return true;
    // A stale tab may be inspected while another tab finishes a different run.
    // Never consume that tab's marker or progress when retrying this snapshot.
    // A marker may contain the only committed copy of the last action.
    // An I/O failure must never fall through to acknowledging the prior move.
    let text,mark;
    try{ensureCurrent();text=localStorage.getItem(endKey);}
    catch{pending={stage:'verify',record:pending?.record||confirmed};return false;}
    try{mark=JSON.parse(text||'null');}catch{}
    const matched=mark?.schema===1&&mark.journey===journeyMark(confirmed);
    if(matched&&(mark.settled===fingerprint(raw)||(mark.settled==null&&mark.ended===false))){
      ended=!!mark.ended;
      delivered=ended&&!!review&&mark.delivered===true;
      if(review&&ended&&typeof mark.delivered!=='boolean')return reviewEnding();
      pending=null;
      return true;
    }
    // An old 'ended' marker predates reliable side writes. Verify it once.
    const recovery=mark?.schema===1&&mark.base===fingerprint(raw)&&accept(mark.recovery)
      &&sameRunPrefix(confirmed,mark.recovery)?mark.recovery:null;
    const record=recovery||confirmed;
    let view;
    try{
      view=await replay(record);
      if(recovery&&view.phase!=='Complete')throw Error('未确认行程结局。');
      ensureCurrent();
    }catch{
      ended=!!(matched&&mark.ended);
      // The prior marker can describe the penultimate move if the last
      // receipt landed but its unlock did not. Never infer "unfinished"
      // from a failed replay, even when the marker is missing entirely.
      pending={stage:'verify',record};
      return false;
    }
    if(!recovery)return commit({stage:'effects',record,result:outcome(view)});
    pending=null;
    return save(record,view);
  }
  return {
    save,inspect,readCarry,isolateCarry,unreadable,delivery,markRead,
    leaveUnverified(){
      if(!['verify','review'].includes(pending?.stage)||changed)return false;
      try{ensureCurrent();}catch{return false;}
      // Local opt-out for a permanently unreadable record. Do not mark it
      // settled, write side effects, delete the save or replace another tab.
      ended=pending.stage==='review';
      pending=null;
      return true;
    },
    retry:replay=>!pending|| (pending.stage==='review'?reviewEnding():pending.stage==='verify'?inspect(replay):commit(pending)),
    get current(){return pending?.record||confirmed;},
    get confirmed(){return confirmed;},
    get ended(){return pending?.stage==='save'?!!pending.result:ended;},
    get stage(){return pending?(changed?'changed':pending.stage):null;},
    get notice(){return notice;}
  };
};
