// Private inputs terminate at the host. Public consent is tracked separately for each person and media kind.
const hallSession = (() => {
  const kinds = ['video', 'screen'];
  const rights = new Map(), incoming = new Map(), outgoing = new Map(), portraits = new Map();
  let autoGallery=false;
  let allKind=null;
  const selected=new Map(), invitations=new Map();
  const keyFor=(id,kind)=>grantKey(id,kind);
  const isOperator=id=>id===self() || (id===presenterId && members.get(id)?.role==='presenter');
  function isOnAir(id,kind) {
    const key=keyFor(id,kind);
    return (chosen==='gallery' && allKind===kind && rights.get(key)==='allowed') ||
      (chosen==='readyGallery' && selected.get(id)===kind && rights.get(key)==='allowed');
  }
  function setOutput(mode) {
    if(!['gallery','readyGallery'].includes(chosen))previousView=chosen;
    chosen=mode;updateOutput();
  }
  function restore(){
    if(['gallery','readyGallery'].includes(chosen)){chosen=previousView;updateOutput()}
  }
  function selectInput(id,kind,actor,individual=false) {
    if(!kinds.includes(kind)||(!members.has(id)&&id!==self()))return;
    const key=keyFor(id,kind);
    if(selected.has(id)&&selected.get(id)===kind&&isOnAir(id,kind))return;
    const status=rights.get(key), yours=id===actor;
    if(!yours&&status!=='pending'&&status!=='allowed'){
      invitations.set(key,actor);publish();return;
    }
    if(!inputFor(id,kind)){
      if(yours)toast('장치 연결을 기다리는 중이에요.');
      return;
    }
    if(!(allKind===kind&&chosen==='gallery')&&!selected.has(id)&&selected.size>=4){
      rights.set(key,'pending');publish();return;
    }
    invitations.delete(key);rights.set(key,'allowed');
    if(individual||allKind!==kind||chosen!=='gallery'){
      if(chosen==='gallery'){for(const [other,value] of rights)if(other!==key&&value==='allowed')rights.delete(other)}
      allKind=null;selected.set(id,kind);setOutput('readyGallery');
    }
    publish();
  }
  function releaseInput(id,kind) {
    const key=keyFor(id,kind);rights.delete(key);invitations.delete(key);
    if(selected.get(id)===kind)selected.delete(id);
    if(chosen==='readyGallery'&&!selected.size)restore();
    if(chosen==='gallery' && allKind===kind && !Array.from(rights).some(([key,status])=>key.endsWith('/'+kind)&&status==='allowed')){
      allKind=null;restore();
    }
  }
  function requestInput(id,kind) {
    const key=keyFor(id,kind);
    if(rights.has(key)){releaseInput(id,kind);publish();return}
    rights.set(key,'pending');
    if(invitations.has(key)||(allKind===kind&&chosen==='gallery'))selectInput(id,kind,id);
    else publish();
  }
  function inputFor(id,kind) {
    const actual=incoming.get(keyFor(id,kind));
    if(actual)return actual;
    const name=kind==='video'?'camera':id===self()?'adminSlides':'slides';
    return sources[name]?.id===id?{...sources[name],video:$('preview-'+name)}:null;
  }
  let flags = Object.create(null), previousView = 'notice';
  const self = () => peer?.id || 'tour';
  const grantKey = (id, kind) => id + '/' + kind;
  function allowed(id, kind) {
    return kinds.includes(kind) && (id === self() || roster.some(person=>person.id===id) || (isAdmin && members.has(id)));
  }
  const notify = () => event('hall-session');
  function snapshot() {
    return {type:'session-state', grants:Array.from(rights), flags:flags, selected:[...selected],invitations:[...invitations],allKind};
  }
  function checkGallery() {
    const ready=roster.length>1 && roster.every(p=>flags[p.id]?.audio && (incoming.has(grantKey(p.id,'video')) || (p.id===presenterId && available('camera'))));
    if(autoGallery && ready){autoGallery=false;gallery(true);}
  }
  function publish() { sendAll(snapshot()); notify(); }
  function stop(kind) {
    const item = outgoing.get(kind);
    if (!item) return;
    outgoing.delete(kind);
    item.call?.close();
    if (item.owned) item.stream.getTracks().forEach(t=>t.stop());
    event('hall-input-stopped',{kind,stream:item.stream});
    if (isAdmin) removeInput(self(),kind);
    notify();
  }
  function removeInput(id,kind) {
    const key = grantKey(id,kind), entry = incoming.get(key);
    incoming.delete(key);
    if (entry?.video) entry.video.srcObject = null;
    if (sources.memberScreen?.stream===entry?.stream && sources.memberScreen?.id===id) {
      sources.memberScreen=null;
      if(chosen==='memberScreen') { chosen='notice'; updateOutput(); }
    }
  }
  function attach(id,kind,stream,call) {
    const key=grantKey(id,kind), prev=incoming.get(key);
    const video=document.createElement('video');
    video.muted=true;video.autoplay=true;video.playsInline=true;video.srcObject=stream;
    incoming.set(key,{video,call,stream});
    if(prev?.video)prev.video.srcObject=null;
    if(prev?.call!==call)prev?.call?.close();
    video.play().catch(()=>{});
    if(rights.get(key)==='pending'&&(invitations.has(key)||allKind===kind&&chosen==='gallery'))selectInput(id,kind,id);
    if(prev && prev.stream!==stream && rights.get(key)==='allowed')releaseInput(id,kind);
    publish();
    if(sources.memberScreen?.stream===prev?.stream && sources.memberScreen?.id===id){sources.memberScreen={id,stream};if(chosen==='memberScreen')updateOutput();}
    notify();
  }
  function transmit(kind,stream,owned=false) {
    if (!peer?.open || !allowed(self(),kind)) {if(owned)stream.getTracks().forEach(t=>t.stop());return false;}
    stop(kind);
    const call=isAdmin?null:peer.call(PREFIX+code,stream,{metadata:{kind:'session-'+kind}});
    const item={stream,call,owned};outgoing.set(kind,item);
    if(isAdmin)attach(self(),kind,stream,null);
    const finish=()=>{if(outgoing.get(kind)===item)stop(kind)};
    call?.on('close',finish);call?.on('error',finish);
    stream.getVideoTracks()[0]?.addEventListener('ended',finish,{once:true});
    notify();return true;
  }
  function changeRole(id) {
    if(!isAdmin){if(role==='presenter')send({type:'session-promote',id});return}
    if(!members.has(id))return;
    const swapSeat=positions.get(id);
    const old=presenterId, next=old===id?null:id;
    if(old && members.has(old)){
      members.get(old).role='viewer';
      for(const [key,call] of rawCalls)if(call.peer===old){call.close();rawCalls.delete(key)}
      for(const kind of Object.keys(sources))if(sources[kind]?.id===old)sources[kind]=null;
      for(const kind of kinds){
        releaseInput(old,kind);const call=incoming.get(grantKey(old,kind))?.call;removeInput(old,kind);call?.close();
      }
      members.get(old).conn.send({type:'session-role',role:'viewer',presenterId:next});
    }
    if(old && old!==next && swapSeat?.sit){
      const move={...swapSeat,type:'move',id:old};
      positions.set(old,move);members.get(old)?.conn.send({type:'return-seat',move,token:randomHex(8),row:1,number:(window.hallSceneMotion?.seats.find(s=>Math.hypot(s.x-move.x,s.z-move.z)<.3)?.index??0)+1});
      emitPublic(move);
    }
    presenterId=next;
    if(next){members.get(next).role='presenter';members.get(next).conn.send({type:'session-role',role:'presenter',presenterId:next});}
    rosterUpdate();publishPermissions();updateOutput();publish();
  }
  const previousPublic=handlePublic;
  handlePublic=function(id,data){
    if(!data||ended)return;
    if(typeof data.type==='string'&&data.type.startsWith('session-')){
      if(!isAdmin||(!members.has(id)&&id!==self()))return;
      if(data.type==='session-promote'&&isOperator(id)){changeRole(data.id);return}
      if(data.type==='session-all'&&isOperator(id)&&kinds.includes(data.kind)){
        if(allKind===data.kind&&chosen==='gallery'){
          for(const [key,status] of rights)if(status==='allowed')rights.delete(key);
          invitations.clear();allKind=null;restore();
        }
        else {allKind=data.kind;selected.clear();for(const [key,status] of rights)if(key.endsWith('/'+allKind)&&status==='pending')rights.set(key,'allowed');setOutput('gallery')}
        publish();return;
      }
      if(!kinds.includes(data.kind))return;
      if(data.type==='session-request'){requestInput(id,data.kind);return}
      if(data.type==='session-drop'&&isOperator(id)){releaseInput(data.id,data.kind);publish();return}
      if(data.type==='session-decision'&&isOperator(id)){if(data.allow)selectInput(data.id,data.kind,id,true);else{releaseInput(data.id,data.kind);publish()}}return;
    }
    if(data.type==='device-status'){
      if(id!==peer?.id && !members.has(id))return;
      flags[id]={audio:!!data.audio,video:!!data.video};publish();return;
    }
    previousPublic(id,data);
  };
  const previousReceive=receive;
  receive=function(data){
    if(!data||ended)return;
    if(data.type==='session-state'){
      rights.clear();for(const [k,v] of data.grants||[])rights.set(k,v);
      selected.clear();for(const [id,kind] of data.selected||[])selected.set(id,kind);
      const oldInvitations=new Set(invitations.keys());
      invitations.clear();for(const [key,actor] of data.invitations||[]){
        invitations.set(key,actor);
        if(key.startsWith(self()+'/')&&!oldInvitations.has(key))event('hall-share-invitation',{kind:key.split('/')[1],actor});
      }
      allKind=data.allKind;flags=data.flags||{};
      notify();return;
    }
    if(data.type==='session-role'){
      if(role==='presenter' && data.role==='viewer'){
        for(const kind of Object.keys(ownShares))stopShare(kind);
        if(pcCapture)stopComputerAudio();
        for (const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
      }
      role=data.role;presenterId=data.presenterId;updateRoleUI();event('hall-go',{kind:role});notify();return;
    }
    previousReceive(data);
    if(data.type==='welcome')event('hall-device-report');
    if(data.type==='program')displayProgram();
  };
  const previousCall=onCall;
  onCall=function(call){
    const kind=call.metadata?.kind;
    if(!['session-video','session-screen'].includes(kind)){previousCall(call);return;}
    const media=kind.slice(8),id=call.peer;
    if(!isAdmin||!members.has(id)||!allowed(id,media)){call.close();return;}
    call.answer();
    call.on('stream',s=>{if(allowed(id,media))attach(id,media,s,call);else call.close()});
    const clear=()=>{if(incoming.get(grantKey(id,media))?.call===call){removeInput(id,media);releaseInput(id,media);publish()}};
    call.on('close',clear);call.on('error',clear);
  };
  const previousRoster=rosterUpdate;
  rosterUpdate=function(){
    previousRoster();
    for(const key of rights.keys())if(key.split('/')[0]!==self()&&!members.has(key.split('/')[0]))rights.delete(key);
    for(const id of selected.keys())if(id!==self()&&!members.has(id))releaseInput(id,selected.get(id));
    for(const key of invitations.keys())if(key.split('/')[0]!==self()&&!members.has(key.split('/')[0]))invitations.delete(key);
    for(const id of Object.keys(flags))if(id!==self()&&!members.has(id))delete flags[id];
    for(const key of Array.from(incoming.keys())){const [id,kind]=key.split('/');if(id!==self()&&!members.has(id))removeInput(id,kind);}
    publish();
  };
  function color(id){if(!portraits.has(id)){let hash=1;for(const c of id)hash=(hash*31+c.charCodeAt(0))|0;portraits.set(id,'hsl('+Math.abs(hash%360)+' 43% 36%)');}return portraits.get(id)}
  function readyInputs(){
    const items=[];
    function add(id,title,stream,video,kind){
      if(!video || video.readyState<2 || !video.videoWidth || !stream?.getVideoTracks().some(t=>t.readyState==='live' && t.enabled && !t.muted))return;
      items.push({id,title,stream,video,kind});
    }
    for(const p of roster)for(const kind of kinds){
      const entry=incoming.get(grantKey(p.id,kind));
      if(entry)add(p.id,p.name+' · '+(kind==='screen'?'공유 화면':'카메라'),entry.stream,entry.video,kind);
    }
    for(const kind of ['camera','slides','broadcast','adminSlides']){
      const source=sources[kind];if(source)add(source.id,labels[kind],source.stream,$('preview-'+kind),kind);
    }
    return items;
  }
  let listSignature='';
  function renderReady(){
    if(!isAdmin||!$('adminPanel').open)return;
    const items=readyInputs(),signature=JSON.stringify(items.map(i=>[i.id,i.title,i.stream.id]));
    if(signature===listSignature)return;listSignature=signature;
    const list=$('readySources');list.replaceChildren();
    if(!items.length){list.textContent='카메라 또는 공유 화면이 준비되면 여기에 표시돼요.';return}
    function addButton(text,run){const b=document.createElement('button');b.textContent=text;b.onclick=run;list.append(b)}
    addButton('참가자 화면 선택',()=>window.openHallGallery('screen'));
  }
  function tile(person,kind,x,y,w,h){
    const video=isOnAir(person.id,kind)?inputFor(person.id,kind)?.video:null;
    if(w>=1280&&h>=720){
      // 한 명만 송출할 때는 화면을 꽉 채우고 이름은 작게 모서리에
      ctx.fillStyle='#000';ctx.fillRect(0,0,1280,720);
      if(containVideo(video,0,0,1280,720)){
        ctx.save();ctx.font='bold 20px sans-serif';const tw=ctx.measureText(person.name).width;
        ctx.fillStyle='#10221acc';ctx.fillRect(14,14,tw+28,36);ctx.fillStyle='white';ctx.textAlign='left';ctx.fillText(person.name,28,39);ctx.restore();return;
      }
    }
    ctx.fillStyle='#24352d';ctx.fillRect(x+2,y+2,w-4,h-4);
    const hasPicture=containVideo(video,x+3,y+3,w-6,h-6);
    ctx.save();ctx.textAlign='center';ctx.font='bold '+Math.max(12,Math.min(h*.14,30))+'px sans-serif';
    if(hasPicture){ctx.fillStyle='#10221abf';ctx.fillRect(x+2,y+h-32,w-4,30)}
    ctx.fillStyle='white';ctx.fillText(person.name,x+w/2,hasPicture?y+h-10:y+h/2+8,w-12);ctx.restore();
  }
  function drawGallery(){
    ctx.fillStyle='#121d17';ctx.fillRect(0,0,1280,720);
    if(chosen==='readyGallery'){
      const n=selected.size,columns=n<2?1:2,rows=n<3?1:2;let index=0;
      for(const [id,kind] of selected){const p=roster.find(person=>person.id===id);if(p)tile(p,kind,index%columns*1280/columns,Math.floor(index/columns)*720/rows,1280/columns,720/rows);index++}
      return;
    }
    const viewers=roster.filter(p=>p.role==='viewer'),top=viewers.length?240:720;
    ['admin','presenter'].forEach((role,i)=>{const p=roster.find(person=>person.role===role);if(p)tile(p,allKind,i*640,0,640,top)});
    const cols=Math.max(1,Math.ceil(Math.sqrt(viewers.length*1.7))),rows=Math.max(1,Math.ceil(viewers.length/cols));
    viewers.forEach((p,i)=>tile(p,allKind,i%cols*1280/cols,top+Math.floor(i/cols)*(720-top)/rows,1280/cols,(720-top)/rows));
  }

  labels.readyGallery='선택한 화면';labels.gallery='모두 같이보기';labels.memberScreen='참가자 공유 화면';
  function displayProgram(){
    const video=$('sharedStage'),active=['audienceCombo','gallery','readyGallery','memberScreen'].includes(chosen);
    video.hidden=true;
    const s=active?$('video').srcObject:null;
    if(video.srcObject!==s){video.srcObject=s;if(s)video.play().catch(()=>{});}
  }
  const oldShow=showOutput;showOutput=function(s){oldShow(s);displayProgram()};
  const oldDraw=drawNotice;drawNotice=function(){if(chosen==='gallery'||chosen==='readyGallery')drawGallery();else oldDraw()};
  const timer=setInterval(()=>{if(isAdmin&&!ended){if(autoGallery)checkGallery();if(chosen==='gallery'||chosen==='readyGallery')drawGallery()}},100);
  function gallery(on){
    if(!isAdmin||tour||!output)return;
    if(on && chosen!=='gallery')send({type:'session-all',kind:'video'});
    else if(!on && chosen==='gallery')send({type:'session-all',kind:allKind||'video'});
  }
  const readyTimer=setInterval(()=>{renderReady();if(isAdmin && chosen==='memberScreen' && !readyInputs().some(i=>i.stream===sources.memberScreen?.stream)){chosen='notice';sources.memberScreen=null;updateOutput()}},650);
  const syncAudio=syncComputerAudio;
  const mixed=new Set();
  syncComputerAudio=function(){
    syncAudio();
    if(!isAdmin||!audioContext||!programAudioDestination)return;
    const wanted=new Set();
    for(const p of roster){
      if(!isOnAir(p.id,'screen'))continue;
      const track=incoming.get(grantKey(p.id,'screen'))?.stream.getAudioTracks().find(t=>t.readyState==='live');
      if(track){const key='laptop:'+p.id;wanted.add(key);wirePcMixer(key,track,true,true)}
    }
    for(const key of mixed)if(!wanted.has(key))wirePcMixer(key,null,false);
    mixed.clear();for(const key of wanted)mixed.add(key);
  };
  const oldCleanup=cleanup;cleanup=function(){clearInterval(readyTimer);clearInterval(timer);for(const k of kinds)stop(k);for(const e of incoming.values()){e.call?.close();e.video.srcObject=null}oldCleanup()};
  return {readyInputs,inputFor,selected,invitations,isOnAir,allKind:()=>allKind,armGallery:()=>{autoGallery=!autoGallery;checkGallery();notify()},isArmed:()=>autoGallery,allowed,rights,changeRole,transmit,stop,outgoing,color,gallery,self,status:id=>flags[id]||{},
    request:kind=>send({type:'session-request',kind}),
    decide:(id,kind,allow)=>send({type:'session-decision',id,kind,allow})};
})();
