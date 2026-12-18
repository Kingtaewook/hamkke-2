// Private operator previews use their own WebRTC calls. Only consented sources enter the public canvas.
const openAudienceMonitor = (() => {
  const panel=$('audienceMonitor'),tiles=$('audienceTiles'),tab=$('audienceChoice');
  tab.hidden=true;
  const stage=document.createElement('button');
  $('audienceStatus').before(stage);
  const roleNames={admin:'관리자',presenter:'강연자',viewer:'참가자'};
  let roleFilter=null,mode='video',subscription=null,token='';
  const incoming=new Map(),outgoing=new Map(),tileNodes=new Map();
  function drop(map,key) {
    const entry=map.get(key);
    if(entry){map.delete(key);entry.call?.close()}
  }
  function media(id){return isAdmin?hallSession.inputFor(id,mode)?.stream:incoming.get(id)?.stream}
  function render() {
    if(!panel.open)return;
    const leaders=['admin','presenter'].map(r=>roster.find(p=>p.role===r));
    const people=roleFilter?roster.filter(p=>p.role===roleFilter):[...leaders,...roster.filter(p=>p.role==='viewer')];
    const ids=people.map((p,i)=>p?.id||'empty-'+i);
    for(const [id,node] of tileNodes)if(!ids.includes(id)){node.remove();tileNodes.delete(id)}
    people.forEach((p,i)=>{
      const id=ids[i];let node=tileNodes.get(id);
      if(!node){
        node=document.createElement('button');node.type='button';node.className='operatorTile';
        const video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;
        node.append(video,document.createElement('span'));tileNodes.set(id,node);
        let pendingClick;
        node.onclick=e=>{
          if(!p||e.detail>1)return;
          const select=()=>send({type:'session-decision',id,kind:mode,allow:true});
          if(!hallSession.isOnAir(id,mode))select();
          else if(chosen==='gallery')pendingClick=setTimeout(select,430);
        };
        node.ondblclick=e=>{e.preventDefault();clearTimeout(pendingClick);if(p&&hallSession.isOnAir(id,mode))send({type:'session-drop',id,kind:mode})};
      }
      const key=id+'/'+mode,state=hallSession.isOnAir(id,mode)?'air':hallSession.rights.get(key)==='pending'?'pending':'idle';
      node.dataset.state=state;node.classList.toggle('operatorLead',p?p.role!=='viewer':i<2);node.disabled=!p;
      node.lastChild.textContent=(p?.name||(i===0?'관리자':'강연자'))+(p?' · '+roleNames[p.role]:'')+
        (state==='pending'?' · 공유 요청':state==='air'?' · 송출 중':hallSession.invitations.has(key)?' · 응답 대기':'');
      const video=node.firstChild,s=p?media(id):null;
      if(video.srcObject!==(s||null)){video.srcObject=s||null;if(s)video.play().catch(()=>{})}
      video.hidden=!s;
      if(tiles.children[i]!==node)tiles.insertBefore(node,tiles.children[i]||null);
    });
    stage.hidden=!!roleFilter;
    stage.textContent=chosen==='gallery' && hallSession.allKind()===mode?'모두 같이보기 종료':'모두 같이보기';
    $('audienceStatus').textContent=!people.length?'현재 접속한 '+roleNames[roleFilter]+'가 없어요.':'클릭하여 스크린에 공유 · 송출 중인 화면을 두 번 클릭하여 종료';
  }
  function synchronize() {
    if(!isAdmin)return;
    if(!subscription || subscription.owner!==presenterId || !members.has(presenterId))subscription=null;
    const people=subscription?roster:[];
    for(const [id,entry] of outgoing)if(!people.some(p=>p.id===id) || entry.stream!==hallSession.inputFor(id,subscription?.mode)?.stream)drop(outgoing,id);
    if(!subscription)return;
    for(const p of people){
      const stream=hallSession.inputFor(p.id,subscription.mode)?.stream;
      if(!stream?.getVideoTracks().length||outgoing.has(p.id))continue;
      const call=peer.call(presenterId,new MediaStream(stream.getVideoTracks()),{metadata:{kind:'operator-preview',id:p.id,token:subscription.token}});
      if(!call)continue;outgoing.set(p.id,{stream,call});
      const done=()=>{if(outgoing.get(p.id)?.call===call)outgoing.delete(p.id)};
      call.on('close',done);call.on('error',done);
    }
  }
  const oldHandle=handlePublic;
  handlePublic=function(id,d){
    if(d?.type==='audience-combo')return;
    if(d?.type!=='operator-monitor')return oldHandle(id,d);
    if(ended||!isAdmin||id!==presenterId||members.get(id)?.role!=='presenter')return;
    if(d.mode!==null&&!['screen','video'].includes(d.mode))return;
    for(const id of [...outgoing.keys()])drop(outgoing,id);
    subscription=d.mode?{owner:id,mode:d.mode,token:d.token}:null;synchronize();
  };
  const oldCall=onCall;
  onCall=function(call){
    if(call.metadata?.kind!=='operator-preview')return oldCall(call);
    if(role!=='presenter'||call.peer!==PREFIX+code||!panel.open||token!==call.metadata.token){call.close();return}
    const id=call.metadata.id;drop(incoming,id);const entry={call};incoming.set(id,entry);
    call.on('stream',s=>{if(incoming.get(id)===entry){entry.stream=s;render()}});
    const done=()=>{if(incoming.get(id)===entry){incoming.delete(id);render()}};
    call.on('close',done);call.on('error',done);call.answer();
  };
  function open(kind,filter=null){
    if(tour||ended||!['admin','presenter'].includes(role))return;
    mode=kind==='screen'?'screen':'video';roleFilter=Object.hasOwn(roleNames,filter)?filter:null;
    $('audienceTitle').textContent=mode==='screen'?'노트북 선택':(roleNames[roleFilter]||'전체')+' 비디오';
    if(!panel.open)showPanel('audienceMonitor');
    if(role==='presenter'){for(const id of [...incoming.keys()])drop(incoming,id);token=crypto.randomUUID();send({type:'operator-monitor',mode,token})}
    render();
  }
  stage.onclick=()=>send({type:'session-all',kind:mode});
  panel.addEventListener('close',()=>{
    for(const id of [...incoming.keys()])drop(incoming,id);
    tiles.replaceChildren();tileNodes.clear();token='';
    if(role==='presenter'&&conn?.open)send({type:'operator-monitor',mode:null});
  });
  const timer=setInterval(()=>{synchronize();render()},500);
  const oldCleanup=cleanup;cleanup=function(){clearInterval(timer);if(panel.open)panel.close();for(const map of [outgoing,incoming])for(const id of [...map.keys()])drop(map,id);oldCleanup()};
  $('audienceCombo').onclick=()=>open('video');
  window.openHallGallery=open;
  window.addEventListener('hall-session',render);
  return ()=>open('video');
})();
