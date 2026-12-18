// Report actual sender state. An operator mute switches off the track once.
(()=>{
  const states=new Map();
  let reported='',online=false;
  const current=()=>{const track=myMicTrack();return track?(track.enabled?'live':'muted'):'off'};
  const timer=setInterval(()=>{
    const connected=peer?.open&&!ended&&!tour&&(isAdmin||conn?.open);
    if(!connected){reported='';online=false;return}
    const state=current();
    if(!online||state!==reported){reported=state;online=true;send({type:'mic-state',state})}
  },400);
  const handle=handlePublic;
  handlePublic=function(id,data){
    if(data?.type==='mic-state'){
      if(!isAdmin||ended||!(id===peer.id||members.has(id))||!['live','muted','off'].includes(data.state))return;
      emitPublic({type:'mic-state-update',id,state:data.state});return;
    }
    if(data?.type==='mute-person'){
      if(!isAdmin||ended||(id!==peer.id&&id!==presenterId)||!members.has(data.id))return;
      members.get(data.id).conn.send({type:'mute-my-track'});return;
    }
    return handle(id,data);
  };
  const prior=receive;
  receive=function(data){
    if(data?.type==='mute-my-track'){
      const track=myMicTrack();if(track)track.enabled=false;pollMic();toast('운영자가 마이크를 음소거했어요.');return
    }
    if(data?.type==='mic-state-update'){states.set(data.id,data.state);event('hall-mic-status');return}
    prior(data);
  };
  const known=new Set();
  window.addEventListener('hall-roster',()=>{
    for(const id of states.keys())if(!roster.some(p=>p.id===id))states.delete(id);
    if(!isAdmin)return;
    for(const id of known)if(!members.has(id))known.delete(id);
    for(const [id,member] of members){
      if(known.has(id)||!member.conn.open)continue;
      known.add(id);
      for(const [person,state] of states)member.conn.send({type:'mic-state-update',id:person,state});
    }
  });
  window.hallMic={status:id=>id===peer?.id?current():states.get(id),mute:id=>send({type:'mute-person',id})};
  const previous=cleanup;cleanup=function(){clearInterval(timer);states.clear();previous()};
})();
