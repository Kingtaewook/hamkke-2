// Channel hosts retain the signalling connections for their own rooms during a gathering.
(() => {
  let lastOrder='',polling=false,repairing=false,gathering=false;
  const context=()=>roomPlan.guestbookContext();
  const operating=()=>isAdmin&&!tour&&!ended&&peer?.open&&roomPlan.hasDirectory;
  function moveTo(order,rooms){
    if(isAdmin||ended||order.target===code||order.until<Date.now()||!rooms.includes(order.target))return;
    try{
      sessionStorage.setItem('hall-gather-origin',JSON.stringify({target:order.target,href:location.href,source:code}));
      sessionStorage.setItem('hall-transfer',JSON.stringify({id:order.target,name,until:Date.now()+45000}));
    }catch{}
    const next=new URL(location.pathname,location.origin);
    next.search=new URLSearchParams({channels:rooms.join(','),room:order.target});
    location.assign(next);
  }
  function accept(order){
    if(!order?.id||order.until<=Date.now()||lastOrder===order.id)return;
    const {rooms}=context();
    if(!rooms.includes(order.target))return;
    lastOrder=order.id;
    if(order.restore)return;
    if(code===order.target){
      roomLimit=300;count();sendAll({type:'gather-capacity'});
    }else{
      sendAll({type:'gather-move',order,rooms});
      toast((rooms.indexOf(order.target)+1)+'채널로 참가자들을 이동시켰어요.');
    }
  }
  async function poll(){
    if(!operating()||polling||members.size===0)return;
    polling=true;
    try{
      const response=await fetch('/api/channel-gather?rooms='+context().rooms.join(','),{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(response.ok)accept(await response.json());
    }catch{}finally{polling=false}
  }
  async function gather(){
    if(!operating()||gathering)return;
    const {rooms,token}=context();
    if(!token||rooms.length!==6){toast('채널을 개설한 관리자 기기에서 사용할 수 있어요.');return}
    if(!confirm((rooms.indexOf(code)+1)+'채널로 다른 채널의 참가자와 강연자를 모을까요? 방송과 화면 공유는 이동 후 다시 연결합니다.'))return;
    gathering=true;const oldLimit=roomLimit;roomLimit=300;
    try{
      const response=await fetch('/api/channel-gather',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rooms,token,target:code}),signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error();
      accept(await response.json());toast('다른 채널에 이동을 요청했어요.');
    }catch{roomLimit=oldLimit;toast('채널 이동을 요청하지 못했어요. 잠시 후 다시 시도해 주세요.')}
    finally{gathering=false}
  }
  function returnHome(){
    try{
      const saved=JSON.parse(sessionStorage.getItem('hall-gather-origin'));
      if(!saved||saved.target!==code)return;
      const link=new URL(saved.href);
      if(link.origin!==location.origin||link.pathname!==location.pathname||link.searchParams.get('room')!==saved.source)return;
      sessionStorage.removeItem('hall-gather-origin');
      sessionStorage.setItem('hall-transfer',JSON.stringify({id:saved.source,name,until:Date.now()+45000}));
      location.assign(link.href);
    }catch{}
  }
  function restoreChannels(){
    if(!operating()||!confirm('모으기로 이동한 사람들을 각자의 원래 채널로 돌려보낼까요?'))return;
    publishRestore();
  }
  async function publishRestore(){
    const {rooms,token}=context();
    try{
      const res=await fetch('/api/channel-gather',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rooms,token,target:code,restore:true}),signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw Error();
      // Replace the outstanding gathering order before anyone travels back.
      const order=await res.json();lastOrder=order.id;sendAll({type:'gather-restore'});
      roomLimit=50;count();sendAll({type:'gather-capacity',limit:50});
      toast('원래 채널로 돌아갈 수 있도록 복구 요청을 보냈어요.');
    }catch{toast('채널 복구를 요청하지 못했어요. 다시 시도해 주세요.')}
  }
  function refreshDevice(){
    window.dispatchEvent(new Event('hall-render-repair'));
    if(soundEnabled)activateAudio(false);
    refreshPlayback();
  }
  async function repair(){
    if(!isAdmin||ended||tour||repairing)return;
    repairing=true;let retries=0;
    try{
      if(!peer||peer.destroyed){toast('운영 연결이 종료됐어요. 운영 링크에서 이 채널을 다시 열어 주세요.');return}
      if(peer.disconnected)peer.reconnect();
      refreshDevice();sendAll({type:'gather-repair'});
      await updateOutput();
      for(const id of [...members.keys()]){
        if(ended)break;
        if(members.get(id)?.conn.open){
          try{sendProgram(id)}catch{retries++}
          await new Promise(resolve=>setTimeout(resolve,100));
        }
      }
      if(!ended){rosterUpdate();toast(retries?'일부 송출 연결을 다시 시도해 주세요.':'화면을 가볍게 조정하고 현재 채널의 송출을 다시 연결했어요.')}
    }catch{toast('연결 상태를 확인한 뒤 복구를 다시 눌러 주세요.')}
    finally{repairing=false}
  }
  const receiveBefore=receive;
  receive=function(d){
    if(!isAdmin&&!ended){
      if(d?.type==='gather-move'){if(Array.isArray(d.rooms)&&d.rooms.length===6&&d.rooms.includes(code)&&d.rooms.every(id=>/^g[a-f0-9]{24}$/.test(id)))moveTo(d.order,d.rooms);return}
      if(d?.type==='gather-restore'){returnHome();return}
      if(d?.type==='gather-capacity'){roomLimit=d.limit===50?50:300;count();return}
      if(d?.type==='gather-repair'){refreshDevice();return}
    }
    return receiveBefore(d);
  };
  setInterval(poll,4500);
  window.hallChannelOps={gather,repair,restoreChannels};
})();
