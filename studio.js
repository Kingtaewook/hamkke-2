// Source preparation stays local. Only an explicit source selection changes the room program.
(() => {
  const panel = document.createElement('dialog');
  panel.className = 'hallDialog studioControls';
  panel.innerHTML = `<div class="dialogHead"><h2></h2><button data-close>닫기</button></div>
    <div data-setup><button data-mode="screen">내 PC 화면 공유</button>
    <button data-mode="gallery">이미지·PPT 설정</button><button data-mode="video">영상 설정</button></div>
    <section data-pc><label><input type="checkbox" data-sound> PC 소리도 공유</label>
    <button data-capture>공유할 창 선택</button><button data-disconnect>연결 끊기</button><output data-pc-status></output></section>
    <section data-file><label>내 PC에서 영상 열기 <input type="file" accept="video/*"></label>
    <video controls playsinline preload="auto" style="width:100%;max-height:42vh"></video>
    <button data-play>스크린에 송출</button><button data-stop>영상 종료</button></section>
    <section data-next><button data-camera-ready>카메라 준비</button><button data-mode="screen">PC 화면 준비</button><details data-background><summary>카메라 배경 선택</summary><div data-effects></div></details><video autoplay playsinline muted style="width:100%;max-height:42vh"></video>
    <img alt="다음 이미지" style="max-width:100%;max-height:42vh"><p>자료를 먼저 선택하세요.</p><button data-take>준비한 화면 송출</button></section>
    <section data-program><video autoplay muted playsinline style="width:100%;max-height:52vh"></video></section>
    <section data-live><h3>송출</h3></section>`;
  document.body.append(panel);
  const find = selector => panel.querySelector(selector);
  const preview = find('[data-file] video');
  const main = find('[data-live]');
  const sourceNames = {camera:'카메라', slides:'PC 화면', image:'이미지창', video:'영상화면', combo:'공유화면 + 카메라'};
  Object.assign(labels, {presenterVideo:'강연 영상', adVideo:'광고 영상', adminSlides:'이미지 슬라이드', adminPc:'관리자 PC 화면', adminCamera:'관리자 카메라'});
  const mediaSources = new Set(['presenterVideo','adVideo']);
  const owner = () => !tour && !ended && (role === 'presenter' || (isAdmin && role === 'admin'));
  const fileKey = () => isAdmin ? 'adVideo' : 'presenterVideo';
  const sourceKey = key => key === 'image' ? 'adminSlides' : key === 'video' ? fileKey() : isAdmin&&key==='slides'?'adminPc':isAdmin&&key==='camera'?'adminCamera':key;
  const previousSource = new Map();
  let previewKind = '', fileURL = '', liveFile = null, connecting = false, activeCapture = null;
  let mediaCall = null, incomingVideo = null, generation = 0, deskPreview = null, mode = 'studio';
  let deckImage = new Image(), assetElement=null, assetKind='';
  let adminCamera=null;
  const backgroundControls=$('backgroundMode').parentElement;
  const effectsHome=backgroundControls.parentElement;
  function placeEffects(inStudio){
    (inStudio?find('[data-effects]'):effectsHome).append(backgroundControls);
  }
  panel.addEventListener('close',()=>placeEffects(false));
  function setAsset(element,kind){assetElement=element;assetKind=kind;mark()}
  const rear=document.getElementById('presenterRearControls');
  function setPreview(element, kind) {
    deskPreview = element;
    previewKind = kind;
    mark();
  }
  function mark(){
    const selected = Object.keys(sourceNames).find(key=>sourceKey(key)===chosen) || '';
    for(const button of document.querySelectorAll('[data-select-source]')){
      const active=button.dataset.selectSource===selected;
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('selected',active);
    }
    const current = isAdmin ? activeCapture : ownShares.slides?.display;
    find('[data-pc-status]').textContent=current
      ? current.getAudioTracks().some(t=>t.readyState==='live')?'화면 + PC 소리 공유 중':'화면만 공유 중'
      :'연결된 화면 없음';
    find('[data-disconnect]').disabled=!current;
    find('[data-play]').disabled=!fileURL;
    find('[data-stop]').disabled=!liveFile;find('[data-take]').disabled=!deskPreview;
    window.dispatchEvent(new CustomEvent('hall-desk-state',{detail:{selected,previewElement:deskPreview,assetElement}}));
  }
  function screenPreview(){
    const element=find('[data-next] video');
    const stream=isAdmin?activeCapture:ownShares.slides?.display;
    element.srcObject=stream||null;
    if(stream)element.play().catch(()=>{});
    return element;
  }
  function open(next='studio', anchor){
    if(!owner())return;
    if(next==='gallery'){if(deckImage.naturalWidth)setAsset(deckImage,'image');window.hallDeck.open();return}
    if(next==='video'&&fileURL)setAsset(preview,'video');

    mode=next;placeEffects(mode==='preview');
    panel.querySelector('h2').textContent=({studio:'강연 송출',assets:'강연 자료',screen:'내 PC 화면 공유',video:isAdmin?'광고 영상':'영상 설정',preview:'송출 대기',program:'현재 송출'})[mode]||'강연 송출';
    find('[data-setup]').hidden=!['studio','assets'].includes(mode);
    find('[data-mode=screen]').hidden=mode==='assets';
    find('[data-pc]').hidden=mode!=='screen';
    find('[data-file]').hidden=mode!=='video';
    find('[data-next]').hidden=mode!=='preview';
    main.hidden=mode!=='studio';
    find('[data-program]').hidden=mode!=='program';
    find('[data-program] video').srcObject=mode==='program'?$('video').srcObject:null;
    if(mode==='preview'){
      const img=find('[data-next] img'),screen=find('[data-next] video');
      if(previewKind==='camera') screen.srcObject=isAdmin?adminCamera:$('local-camera').srcObject; else if(previewKind==='slides')screenPreview();
      img.hidden=previewKind!=='image';if(!img.hidden)img.src=deckImage.src;
      screen.hidden=!deskPreview;
      find('[data-next] p').hidden=!!deskPreview;
    }
    if(!panel.open)panel.showModal();
    panel.style.margin='';
    panel.style.left='';panel.style.top='';
    if(anchor?.getBoundingClientRect){
      const r=anchor.getBoundingClientRect(),box=panel.getBoundingClientRect();
      panel.style.margin='0';
      panel.style.left=Math.max(8,Math.min(innerWidth-box.width-8,r.left+r.width/2-box.width/2))+'px';
      panel.style.top=Math.max(8,r.top-box.height-8)+'px';
    }
    mark();
  }
  find('[data-close]').onclick=()=>panel.close();
  for(const b of panel.querySelectorAll('[data-mode]'))b.onclick=()=>open(b.dataset.mode);
  for(const [key,label] of Object.entries(sourceNames)){
    const button=document.createElement('button');
    button.textContent=label+' 송출';button.dataset.selectSource=key;
    button.onclick=()=>select(key);
    main.append(button);
    const copy=button.cloneNode(true);copy.onclick=button.onclick;rear.append(copy);
  }
  for(const [text,step] of [['◀ 이전',-1],['다음 ▶',1]]){
    const button=document.createElement('button');button.textContent=text;
    button.onclick=()=>window.turnPresenterSlide(step);rear.append(button);
  }
  window.addEventListener('hall-deck-preview',e=>{
    if(!e.detail.preview)return;
    if(deckImage.src===e.detail.preview)return;
    const img=new Image();deckImage=img;img.onload=()=>{if(img===deckImage)setAsset(img,'image')};
    deckImage.src=e.detail.preview;
  });

  // Capture a single display and fan its audio out separately from the microphone.
  let computerSoundCall = null, incomingPcSound = null;
  function disconnectDisplay(){
    computerSoundCall?.close();computerSoundCall=null;
    if(isAdmin){
      activeCapture?.getTracks().forEach(t=>t.stop());
      if(sources.adminPc?.stream===activeCapture){sources.adminPc=null;if(chosen==='adminPc')chosen='notice'}
      if(audioContext)syncComputerAudio();updateOutput();
    }else if(ownShares.slides)stopShare('slides');
    activeCapture=null;
    if(previewKind==='slides')setPreview(null,'');
    mark();
  }
  async function connectDisplay(){
    if(!owner()||connecting)return;
    if(!navigator.mediaDevices?.getDisplayMedia){toast('이 기기는 화면 공유를 지원하지 않아요. PC에서 연결해 주세요.');return}
    connecting=true;
    let display;
    try{
      const sound=find('[data-sound]').checked&&(isAdmin||presenterPcAllowed);
      display=await captureDisplayForHelp({video:{width:{ideal:1920,max:1920},frameRate:{ideal:20,max:30}},audio:sound,systemAudio:sound?'include':'exclude',selfBrowserSurface:'exclude'});
      if(!owner()){display.getTracks().forEach(t=>t.stop());return}
      if(isAdmin){
        if(activeCapture!==sources.adminPc?.stream)activeCapture?.getTracks().forEach(t=>t.stop());
      }else if(activeCapture||ownShares.slides)disconnectDisplay();
      activeCapture=display;
      if(!isAdmin){
        const stream=new MediaStream(display.getVideoTracks());
        const call=peer.call(PREFIX+code,stream,{metadata:{kind:'slides'}});
        ownShares.slides={call,display,stream};
        $('local-slides').srcObject=stream;$('local-slides').play().catch(()=>{});
        if(display.getAudioTracks().length){
          computerSoundCall=peer.call(PREFIX+code,new MediaStream(display.getAudioTracks()),{metadata:{kind:'studioPcSound'}});
        }
        renderPresenterSelection();
      }
      display.getVideoTracks()[0].addEventListener('ended',()=>{if(activeCapture===display)disconnectDisplay();
        else if(isAdmin&&sources.adminPc?.stream===display){sources.adminPc=null;if(chosen==='adminPc')chosen='notice';updateOutput()}},{once:true});
      setPreview(screenPreview(),'slides');open('preview');
      if(sound&&!display.getAudioTracks().length)toast('선택한 창에서는 소리가 연결되지 않았어요. 화면만 공유합니다.');
    }catch{display?.getTracks().forEach(t=>t.stop());toast('화면 연결을 시작하지 못했어요. 브라우저의 공유할 창과 권한을 확인해 주세요.')}
    finally{connecting=false;mark()}
  }
  find('[data-capture]').onclick=connectDisplay;
  find('[data-disconnect]').onclick=disconnectDisplay;
  const fileInput=find('[type=file]');
  fileInput.onchange=()=>{
    const file=fileInput.files[0];
    if(!file)return;
    const old=fileURL;
    fileURL=URL.createObjectURL(file);preview.src=fileURL;preview.load();
    if(old&&old!==liveFile?.url)URL.revokeObjectURL(old);
    const thumbnail=()=>{
      if(assetKind!=='video'||preview.readyState<2||!preview.videoWidth)return;
      const canvas=document.createElement('canvas');canvas.width=Math.min(640,preview.videoWidth);
      canvas.height=Math.max(1,Math.round(canvas.width*preview.videoHeight/preview.videoWidth));
      canvas.getContext('2d').drawImage(preview,0,0,canvas.width,canvas.height);setAsset(canvas,'video');
    };
    preview.onloadeddata=()=>{thumbnail();if(preview.currentTime===0&&preview.duration>.1)preview.currentTime=.05};
    preview.onseeked=preview.onpause=thumbnail;
    preview.onplay=()=>setAsset(preview,'video');
    preview.onerror=()=>toast('이 기기에서 재생할 수 없는 영상 형식이에요.');
    setAsset(preview,'video');
  };
  function releaseLive(){
    const live=liveFile;liveFile=null;
    mediaCall?.close();mediaCall=null;
    if(!live)return;
    live.player.pause();clearInterval(live.timer);
    live.source?.disconnect();live.speaker?.disconnect();live.destination?.disconnect();
    live.stream.getTracks().forEach(t=>t.stop());live.player.removeAttribute('src');live.player.load();
    if(live.url!==fileURL)URL.revokeObjectURL(live.url);
    mark();
  }
  function restore(key){
    const prior=previousSource.get(key) || 'notice';
    sources[key]=null;
    if(key==='presenterVideo')presenterFilmPreview.srcObject=null;
    if(chosen==='combo'&&comboSource==='presenterLive'&&!selectedSlides())updateOutput();
    if(chosen===key){chosen=prior;updateOutput()}
    for(const [other,back] of previousSource)if(back===key)previousSource.set(other,prior);
  }
  function takeVideo(key,stream,id){
    if(chosen!==key)previousSource.set(key,chosen);
    sources[key]={id,stream};
    if(key==='presenterVideo'){
      presenterFilmPreview.srcObject=stream;presenterFilmPreview.play().catch(()=>{});
      rememberPresenterTake(id,key);
    }
    chosen=key;updateOutput();
  }
  function stopVideo(){
    if(!owner())return;
    generation++;
    if(isAdmin)restore('adVideo');
    else send({type:'studio-stop-video'});
    releaseLive();
  }
  async function airVideo(){
    if(!owner()||!fileURL||preview.readyState<2){toast('재생할 영상 파일을 먼저 선택해 주세요.');return}
    const ticket=++generation, url=fileURL;
    const start=preview.currentTime;
    preview.pause();
    const player=document.createElement('video');
    player.playsInline=true;player.preload='auto';player.loop=true;
    const context=ensureListening();
    const destination=context.createMediaStreamDestination();
    const source=context.createMediaElementSource(player);
    const speaker=context.createGain();
    source.connect(destination);source.connect(speaker).connect(context.destination);
    speaker.gain.value=0;
    let stream,timer;
    try{
      await context.resume();
      await new Promise((resolve,reject)=>{
        player.onloadeddata=resolve;player.onerror=reject;player.src=url;
      });
      if(start>0.02)await new Promise(resolve=>{player.onseeked=resolve;player.currentTime=Math.min(start,player.duration||start)});
      if(ticket!==generation||!owner())throw Error();
      const canvas=document.createElement('canvas'),scale=Math.min(1,1280/player.videoWidth,720/player.videoHeight);
      canvas.width=Math.max(2,Math.round(player.videoWidth*scale));canvas.height=Math.max(2,Math.round(player.videoHeight*scale));
      const paint=canvas.getContext('2d',{alpha:false});
      paint.drawImage(player,0,0,canvas.width,canvas.height);
      stream=new MediaStream([...canvas.captureStream(24).getVideoTracks(),...destination.stream.getAudioTracks()]);
      timer=setInterval(()=>{if(!player.paused&&player.readyState>=2)paint.drawImage(player,0,0,canvas.width,canvas.height)},1000/24);
      await player.play();
      if(ticket!==generation||!owner())throw Error();
      releaseLive();
      liveFile={player,source,speaker,destination,stream,timer,url,shown:false};
      if(isAdmin)takeVideo('adVideo',stream,peer.id);
      else{
        player.pause();
        mediaCall=peer.call(PREFIX+code,stream,{metadata:{kind:'presenterVideo'}});
        const sent=mediaCall;
        sent.on('error',()=>{if(mediaCall===sent){releaseLive();toast('강연 영상 연결이 끊겼어요. 다시 송출해 주세요.')}});
      }
      mark();
    }catch{
      clearInterval(timer);player.pause();player.removeAttribute('src');player.load();
      source.disconnect();speaker.disconnect();destination.disconnect();stream?.getTracks().forEach(t=>t.stop());
      if(ticket===generation)toast('영상을 송출하지 못했어요. 파일의 재생 상태를 확인해 주세요.');
    }
  }
  find('[data-play]').onclick=airVideo;find('[data-stop]').onclick=stopVideo;
  async function prepareCamera(){
    if(!owner())return false;
    if(isAdmin){
      try{
        if(!adminCamera?.getVideoTracks().some(t=>t.readyState==='live')){
          const stream=await captureLocalDevices({audio:false,video:true});
          if(!owner()){stream.getTracks().forEach(t=>t.stop());return false}
          adminCamera?.getTracks().forEach(t=>t.stop());adminCamera=stream;
        }
        const video=find('[data-next] video');video.srcObject=adminCamera;video.play().catch(()=>{});
        setPreview(video,'camera');return true;
      }catch{toast('카메라 연결과 브라우저 권한을 확인해 주세요.');return false}
    }
    if(!presenterSourceReady('camera')){
      let camera;
      try{
        const id=$('cameraChoice').value;
        camera=await captureLocalDevices({audio:false,video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:15},...(id&&id!=='default'?{deviceId:{exact:id}}:{})}});
        if(!owner()){camera.getTracks().forEach(track=>track.stop());return}
        await sendDevice('camera',camera);
        $('local-camera').srcObject=camera;$('local-camera').play().catch(()=>{});
        renderPresenterSelection();event('hall-device-report');
      }catch{
        camera?.getTracks().forEach(track=>track.stop());
        toast('카메라 연결과 브라우저 권한을 확인해 주세요.');return;
      }
      // The camera call reaches the host asynchronously; it will complete the pending selection.
    }
    setPreview($('local-camera'),'camera');return true;
  }
  find('[data-camera-ready]').onclick=async()=>{
    find('[data-background]').open=true;
    if(await prepareCamera())open('preview');
  };
  find('[data-take]').onclick=()=>{if(previewKind)select(previewKind)};
  async function select(key){
    if(!owner()||!(key in sourceNames))return;
    if(key==='video'){if(fileURL)await airVideo();else open('video');return}
    if(key==='image'){if(window.hallDeck.count)window.hallDeck.air();else open('gallery');return}
    if(isAdmin&&(key==='slides'||key==='camera')){
      const pc=key==='slides',stream=pc?activeCapture:adminCamera;
      if(!stream?.getVideoTracks().some(t=>t.readyState==='live')){open(pc?'screen':'preview');return}
      const target=pc?'adminPc':'adminCamera',old=sources[target]?.stream;
      sources[target]={id:peer.id,stream};chosen=target;await updateOutput();
      if(old&&old!==stream)old.getTracks().forEach(t=>t.stop());
      toast(labels[target]+'을 송출합니다.');return;
    }
    if(role!=='presenter')return;
    if((key==='camera'||key==='combo')&&!await prepareCamera())return;
    if((key==='slides'||key==='combo')&&!presenterSourceReady('slides')){open('screen');return}
    send({type:'studio-select',key});
  }
  const oldCall=onCall;
  onCall=function(call){
    if(call.metadata?.kind==='studioPcSound'){
      if(!isAdmin || ended || call.peer!==presenterId || members.get(call.peer)?.role!=='presenter' || !presenterPcAllowed){call.close();return}
      const old=incomingPcSound;incomingPcSound=call;old?.close();
      sources.studioPcSound=null;rawCalls.set('studioPcSound',call);call.answer();
      call.on('stream',stream=>{
        if(incomingPcSound!==call||presenterId!==call.peer)return;
        sources.studioPcSound={id:call.peer,stream};updateOutput();
      });
      const clear=()=>{
        if(incomingPcSound!==call)return;
        incomingPcSound=null;sources.studioPcSound=null;rawCalls.delete('studioPcSound');updateOutput();
      };
      call.on('close',clear);call.on('error',clear);return;
    }
    if(call.metadata?.kind!=='presenterVideo')return oldCall(call);
    if(!isAdmin||ended||call.peer!==presenterId||members.get(call.peer)?.role!=='presenter'){call.close();return}
    const old=incomingVideo;incomingVideo=call;old?.close();
    rawCalls.set('presenterVideo',call);
    call.answer();
    call.on('stream',stream=>{if(incomingVideo===call&&presenterId===call.peer&&stream.getVideoTracks().length)takeVideo('presenterVideo',stream,call.peer)});
    const finish=()=>{if(incomingVideo===call){incomingVideo=null;rawCalls.delete('presenterVideo');restore('presenterVideo')}};
    call.on('close',finish);call.on('error',finish);
  };
  let selection=0;
  const oldHandle=handlePublic;
  handlePublic=function(id,d){
    if(d?.type!=='studio-stop-video'&&d?.type!=='studio-select')return oldHandle(id,d);
    if(!isAdmin||ended||id!==presenterId||members.get(id)?.role!=='presenter')return;
    const ticket=++selection;
    if(d.type==='studio-stop-video'){
      const call=incomingVideo;incomingVideo=null;rawCalls.delete('presenterVideo');call?.close();
      restore('presenterVideo');return;
    }
    if(!['camera','slides','combo'].includes(d.key))return;
    const keys=d.key==='combo'?['camera','slides']:[d.key];
    const switchWhenReady=attempt=>{
      if(ticket!==selection||ended||presenterId!==id)return;
      if(!keys.every(k=>sources[k]?.id===id&&available(k))){
        if(attempt<30)setTimeout(()=>switchWhenReady(attempt+1),100);
        else members.get(id)?.conn.send({type:'source-switch-result',ok:false});
        return;
      }
      if(d.key==='combo')comboSource='slides';
      rememberPresenterTake(id,d.key);chosen=d.key;updateOutput();
    };
    switchWhenReady(0);
  };
  const oldUpdate=updateOutput;
  updateOutput=function(){
    if(isAdmin&&mediaSources.has(chosen)&&!sources[chosen]){
      // A gallery can outlive the film it temporarily covered.
      const seen=new Set();
      while(mediaSources.has(chosen)&&!sources[chosen]&&!seen.has(chosen)){
        seen.add(chosen);chosen=previousSource.get(chosen)||'notice';
      }
      if(seen.has(chosen))chosen='notice';
    }
    if(isAdmin&&audioContext&&programAudioDestination){
      const showLocalPc=chosen==='adminPc'&&sources.adminPc?.stream;
      const showPresenterPc=(chosen==='slides'||(chosen==='combo'&&selectedSlides()==='slides'))&&presenterPcAllowed;
      const pcTrack=showLocalPc?sources.adminPc.stream.getAudioTracks()[0]:showPresenterPc?sources.studioPcSound?.stream.getAudioTracks()[0]:null;
      wirePcMixer('studio-pc',pcTrack||null,true,!!showLocalPc);
      setRemoteAudio('studio-pc-monitor',pcTrack&&showPresenterPc?new MediaStream([pcTrack]):null);
      const current=chosen==='combo'?selectedSlides():chosen;
      const key=mediaSources.has(current)?current:null;
      const track=sources[key]?.stream?.getAudioTracks()[0]||null;
      wirePcMixer('studio-film',track,true,key==='adVideo');
      setRemoteAudio('studio-film-monitor',key==='presenterVideo'&&track?new MediaStream([track]):null);
    }
    return oldUpdate();
  };
  window.addEventListener('hall-program',d=>{
    if(liveFile){
      const shown=chosen===fileKey()||(chosen==='combo'&&d.detail.comboSource===fileKey());
      if(shown){
        liveFile.shown=true;liveFile.speaker.gain.value=soundEnabled?1:0;
        if(liveFile.player.paused)liveFile.player.play().catch(()=>{});
      }else if(liveFile.shown){
        liveFile.speaker.gain.value=0;liveFile.player.pause();
      }
    }
    mark();
  });
  window.addEventListener('hall-deck-preview',mark);
  window.openHallMedia=()=>open('video');
  window.hallStudio={open,select,stopVideo,get preview(){return deskPreview}};
  $('presenterOpen').onclick=()=>open('studio');
  $('share-slides').onclick=()=>open('screen');
  $('adminOwnShare').onclick=()=>open('screen');
  $('presenterComputerAudio').onclick=$('adminComputerAudio').onclick=$('computerAudioBtn').onclick=()=>open('screen');
  window.addEventListener('hall-desk-action',e=>{
    const action=typeof e.detail==='string'?e.detail:e.detail?.action;
    if(action==='admin-preview'||action==='admin-take'){if(!window.hallStandby){if(action==='admin-preview'||!previewKind)open('preview');else select(previewKind)}}
    else if(action in sourceNames)select(action);
    else if(action==='take-preview'){if(previewKind)select(previewKind);else open('preview')}
    else if(action==='take-asset'){if(assetKind)select(assetKind);else open('assets')}
    else if(['assets','preview','program'].includes(action))open(action);
  });
  const oldReceive=receive;
  receive=function(d){
    if(d?.type==='session-role'&&role==='presenter'&&d.role!=='presenter'){
      generation++;releaseLive();if(activeCapture)disconnectDisplay();if(panel.open)panel.close();
    }
    oldReceive(d);
  };
  const oldCleanup=cleanup;
  cleanup=function(){
    generation++;selection++;releaseLive();incomingVideo?.close();computerSoundCall?.close();incomingPcSound?.close();
    preview.pause();preview.removeAttribute('src');preview.load();
    if(fileURL)URL.revokeObjectURL(fileURL);
    if(isAdmin){for(const stream of new Set([activeCapture,adminCamera,sources.adminPc?.stream]))stream?.getTracks().forEach(t=>t.stop());sources.adminPc=sources.adminCamera=null;activeCapture=adminCamera=null}
    fileURL='';deskPreview=null;assetElement=null;assetKind='';previewKind='';deckImage=new Image();previousSource.clear();
    oldCleanup();
  };
  mark();
})();
