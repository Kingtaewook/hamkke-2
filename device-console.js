// Personal device checks and the in-room toolbar share the same controls.
(() => {
  const hub=hallSession;
  const details=document.createElement('details');
  details.innerHTML='<summary>장치 미리 확인 (선택)</summary>';
  $('deviceCheckSlot').append(details);
  const kit=document.createElement('div');kit.className='deviceTools';details.append(kit);
  const tabs=document.createElement('div');tabs.className='checkTabs';
  const soundTab=document.createElement('button'),cameraTab=document.createElement('button');
  soundTab.type=cameraTab.type='button';soundTab.textContent='오디오 확인';cameraTab.textContent='비디오 확인';tabs.append(soundTab,cameraTab);details.insertBefore(tabs,kit);
  function preTab(sound){$('soundTools').hidden=!sound;$('cameraTools').hidden=sound;soundTab.setAttribute('aria-pressed',String(sound));cameraTab.setAttribute('aria-pressed',String(!sound));}
  soundTab.onclick=()=>preTab(true);cameraTab.onclick=()=>preTab(false);
  kit.innerHTML=`
    <section id="soundTools"><label for="inputDevice">마이크</label><select id="inputDevice"><option value="">기본 마이크</option></select>
    <button id="testInput">입력 테스트</button><button id="stopInput" hidden>테스트 종료</button>
    <meter id="inputMeter" min="0" max="1" value="0" aria-label="마이크 입력"></meter>
    <label for="outputDevice">스피커</label><select id="outputDevice"><option value="">시스템 기본 스피커</option></select>
    <button id="testOutput">테스트 소리 듣기</button><output id="inputReport" aria-live="polite"></output>
    <button id="confirmInput" hidden>입력을 확인했어요</button><button id="listenOnly">마이크 없이 참여</button>
    <div id="personalAudio"></div><button id="sendAudio" hidden>내 마이크</button></section>
    <section id="cameraTools"><label for="inputCamera">카메라</label><select id="inputCamera"><option value="">기본 카메라</option></select>
    <button id="testCamera">카메라 미리보기</button><button id="stopCamera" hidden>카메라 끄기</button>
    <video id="selfPreview" autoplay muted playsinline hidden></video><div id="effects"></div>
    <output id="cameraReport" aria-live="polite">카메라를 끈 상태로도 참여할 수 있어요.</output>
    <button id="sendCamera" hidden>비디오 사용 요청</button></section>`;
  preTab(true);
  const inRoom=()=>!$('room').classList.contains('hidden');
  let input=null, camera=null, analyser=null, analyserSource=null, confirmed='', active='', checking=0, cameraSeq=0;
  const stopTracks=s=>s?.getTracks().forEach(t=>t.stop());
  const live=s=>!!s?.getTracks().some(t=>t.readyState==='live');
  const selected=(id)=>$(id).value?{deviceId:{exact:$(id).value}}:{};
  const previousCapture=captureLocalDevices;
  captureLocalDevices=opts=>previousCapture({...opts,
    audio:opts.audio?{...selected('inputDevice'),...(typeof opts.audio==='object'?opts.audio:{})}:false,
    video:opts.video?{...selected('inputCamera'),...(typeof opts.video==='object'?opts.video:{})}:false});
  const effects=$('backgroundMode').parentElement;
  $('effects').append(effects);
  for(const id of ['inputLevel','masterLevel','programLevel','personalSoundList'])$('personalAudio').append($(id));
  async function devices(){
    if(!navigator.mediaDevices?.enumerateDevices)return;
    try{const list=await navigator.mediaDevices.enumerateDevices();
      for(const [kind,id,label] of [['audioinput','inputDevice','마이크'],['videoinput','inputCamera','카메라'],['audiooutput','outputDevice','스피커']]){
        const el=$(id),saved=el.value;el.length=1;
        for(const d of list.filter(d=>d.kind===kind&&d.deviceId))el.add(new Option(d.label||label+' '+el.length,d.deviceId));
        if([...el.options].some(o=>o.value===saved))el.value=saved;
      }
    }catch{}
  }
  function report(){if(peer?.open && (isAdmin||conn?.open))send({type:'device-status',audio:confirmed==='mic'||!!myMicTrack(),video:live(camera)||!!ownShares.camera});}
  function stopInput(){
    checking++;analyserSource?.disconnect();analyserSource=null;analyser=null;stopTracks(input);input=null;
    $('inputMeter').value=0;$('stopInput').hidden=true;$('confirmInput').hidden=true;
  }
  $('testInput').onclick=async()=>{
    stopInput();confirmed='';const seq=checking;
    try{const stream=await navigator.mediaDevices.getUserMedia({audio:{...selected('inputDevice'),echoCancellation:true}});
      if(seq!==checking){stopTracks(stream);return}input=stream;
      const context=ensureListening();await context.resume();if(seq!==checking)return;
      analyser=context.createAnalyser();analyser.fftSize=512;analyserSource=context.createMediaStreamSource(input);analyserSource.connect(analyser);
      $('inputReport').textContent='말하면서 입력 막대가 움직이는지 확인하세요.';$('stopInput').hidden=false;$('confirmInput').hidden=false;devices();
    }catch{if(seq===checking){stopInput();$('inputReport').textContent='마이크를 연결할 수 없어요. 장치와 브라우저 권한을 확인하세요.'}}
  };
  $('confirmInput').onclick=()=>{if(!live(input))return;confirmed='mic';
    if(!inRoom()&&role==='viewer'){
      const track=input.getAudioTracks()[0];
      if(track){track.enabled=false;localMedia?.getAudioTracks().forEach(t=>{localMedia.removeTrack(t);t.stop()});localMedia=localMedia||new MediaStream();localMedia.addTrack(track);input.removeTrack(track)}
    }
    stopInput();$('inputReport').textContent='마이크 입력 확인 완료 · 입장 후 직접 켜세요.';report()};
  $('stopInput').onclick=()=>{stopInput();$('inputReport').textContent='입력 테스트를 종료했어요.'};
  $('listenOnly').onclick=()=>{stopInput();confirmed='listen';if(!inRoom()){localMedia?.getAudioTracks().forEach(t=>{localMedia.removeTrack(t);t.stop()})}$('inputReport').textContent='마이크 없이 듣기로 참여해요.';report()};
  $('inputDevice').onchange=()=>{stopInput();confirmed='';$('inputReport').textContent='선택한 마이크로 다시 테스트하세요.';
    if(role!=='presenter' && localMedia){for(const track of localMedia.getAudioTracks()){track.enabled=false;localMedia.removeTrack(track);track.stop()}syncAdminMicrophone()}
    else if(myMicTrack())myMicTrack().enabled=false;
    if($('microphoneChoice'))$('microphoneChoice').value=$('inputDevice').value||'default';
    report();syncControls()};
  const bytes=new Uint8Array(512);
  const meterTimer=setInterval(()=>{if(analyser){analyser.getByteTimeDomainData(bytes);let sum=0;for(const b of bytes)sum+=(b-128)**2;$('inputMeter').value=Math.min(1,Math.sqrt(sum/bytes.length)/26);}},80);
  async function routeSpeaker(){
    const sink=$('outputDevice').value;
    const context=ensureListening();
    if(context.setSinkId)await context.setSinkId(sink);
    if(audioContext && audioContext!==context && audioContext.setSinkId)await audioContext.setSinkId(sink);
    await Promise.all([...document.querySelectorAll('audio,video')].filter(e=>e.setSinkId&&!e.muted).map(e=>e.setSinkId(sink)));
  }
  $('outputDevice').disabled=!('setSinkId' in HTMLMediaElement.prototype || 'setSinkId' in (window.AudioContext?.prototype||{}));
  $('outputDevice').onchange=()=>routeSpeaker().catch(()=>{$('inputReport').textContent='출력 장치를 바꿀 수 없어요. 시스템 소리 설정을 확인하세요.'});
  $('testOutput').onclick=async()=>{try{const ac=ensureListening();await ac.resume();await routeSpeaker();const osc=ac.createOscillator(),g=ac.createGain();
    osc.frequency.value=523;g.gain.setValueAtTime(.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.45);osc.connect(g).connect(ac.destination);osc.start();osc.stop(ac.currentTime+.46);osc.onended=()=>{osc.disconnect();g.disconnect()};$('inputReport').textContent='선택한 출력에서 테스트 소리가 들리는지 확인하세요.'}catch{$('inputReport').textContent='테스트 소리를 재생할 수 없어요.'}};
  function stopCamera(){
    cameraSeq++;hub.stop('video');stopTracks(camera);camera=null;$('selfPreview').srcObject=null;$('selfPreview').hidden=true;$('stopCamera').hidden=true;report();syncControls();
  }
  async function preview(){
    if(live(camera))return true;
    const seq=++cameraSeq;
    try{const s=await captureLocalDevices({video:{width:{ideal:640},height:{ideal:360}},audio:false});
      if(seq!==cameraSeq){stopTracks(s);return false}
      camera=s;$('selfPreview').srcObject=s;$('selfPreview').hidden=false;$('stopCamera').hidden=false;
      $('selfPreview').play().catch(()=>{});$('cameraReport').textContent='내 미리보기 · 다른 참가자에게 보내려면 비디오 송출을 켜세요.';devices();report();return true;
    }catch{$('cameraReport').textContent='카메라를 연결할 수 없어요. 장치와 권한을 확인하세요.';return false}
  }
  $('testCamera').onclick=preview;$('stopCamera').onclick=()=>{stopCamera();$('cameraReport').textContent='카메라를 껐어요.'};
  $('inputCamera').onchange=()=>{const was=live(camera);stopCamera();if(was)preview()};
  async function transmit(kind){
    if(tour||!peer?.open||(!isAdmin&&!conn?.open)){toast('관리자와 연결된 뒤 사용할 수 있어요.');return}
    if(hub.outgoing.has(kind)){hub.stop(kind);return}
    if(!hub.allowed(hub.self(),kind)){hub.request(kind);toast('승인을 요청했어요.');return}
    if(kind==='video'){if(await preview())hub.transmit(kind,camera);}
    else try{const s=await captureDisplayForHelp({video:{width:{ideal:1280,max:1280},height:{ideal:720,max:720},frameRate:{ideal:20,max:20}},audio:false});hub.transmit(kind,s,true)}catch{toast('공유할 화면을 선택하지 않았어요.')}
    syncControls();
  }
  $('sendCamera').onclick=()=>transmit('video');
  $('guestCamBtn').onclick=()=>transmit('video');
  $('sendAudio').onclick=async()=>{
    if(role==='presenter'){if(!micStream)await configureDevices(false);else $('presenterMic').click();}
    else await toggleMedia('audio');
    report();syncControls();
  };
  function button(text,action){const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=action;return el}
  const broadcastButton=document.createElement('button');
  broadcastButton.type='button';broadcastButton.dataset.menu='broadcast';
  broadcastButton.append(clayIcon('screen'),document.createTextNode('송출'));
  $('adminRail').append(broadcastButton);
  const menus={broadcast:'adminRailPane',sound:'devicePane',camera:'devicePane',people:'peoplePane',movement:'movementPane',more:'morePane',view:'viewPane',invite:'adminRailPane',operate:'adminRailPane'};
  const menuButtons=[...document.querySelectorAll('#meetingBar [data-menu],#adminRail [data-menu]')];
  function clayIcon(name){
    const image=document.createElement('img');image.src='./icons/'+name+'.png';
    image.className='clayControlIcon';image.alt='';image.draggable=false;return image;
  }
  const menuIcons={sound:'mic',camera:'camera',people:'hand',movement:'motion',more:'tiles'};
  function decorate(control,icon){
    const caption=document.createElement('span');caption.textContent=control.textContent;
    control.replaceChildren(clayIcon(icon),caption);
  }
  for(const b of $('meetingBar').querySelectorAll(':scope > button')){
    decorate(b,menuIcons[b.dataset.menu]||(b.id==='roleAction'?'screen':'chat'));
  }
  decorate($('roomCamera'),'camera');
  decorate($('roomSound'),'mic');
  function openMenu(key){
    active=key===active?'':key;
    for(const id of new Set(Object.values(menus)))$(id).hidden=menus[active]!==id;
    for(const b of menuButtons)b.setAttribute('aria-expanded',String(b.dataset.menu===active||(b.dataset.menu==='sound'&&active==='camera')));
    if(active)setChatCollapsed(true,false);
    if(active==='sound'||active==='camera'){
      $('roomSound').setAttribute('aria-pressed',String(active==='sound'));$('roomCamera').setAttribute('aria-pressed',String(active==='camera'));
      $('devicePane').append(kit);$('soundTools').hidden=active!=='sound';$('cameraTools').hidden=active!=='camera';devices();renderPersonalSound();
    }
    if(active==='broadcast')renderSourceRail();
    if(active==='view')renderView();
    if(active==='people')renderPeople();if(['more','invite','operate'].includes(active))renderMore();syncControls();positionMenu();
  }
  function renderView(){
    const grid=$('viewPane').querySelector('.compactTools');
    grid.replaceChildren();
    for(const [label,action] of [
      [$('cameraPerspective').getAttribute('aria-label'),()=>$('cameraPerspective').click()],
      ['스크린 가까이',()=>event('hall-go',{kind:'screen'})],
      ['뒤에서 보기',()=>$('frontBtn').click()],['뒤쪽 보기',()=>$('rearBtn').click()]
    ])grid.append(button(label,()=>{openMenu('');action()}));
    grid.append(button('송출 화면 크게 보기',()=>{openMenu('');viewProgram()}));
  }
  $('cameraPerspective').onclick=()=>{if(active)openMenu('');event('hall-toggle-perspective')};
  for(const [id,key] of [['roomSound','sound'],['roomCamera','camera']])$(id).onclick=()=>{if(active!==key)openMenu(key)};
  for(const b of menuButtons){b.setAttribute('aria-controls',menus[b.dataset.menu]);b.onclick=()=>openMenu(b.dataset.menu==='sound'&&active==='camera'?'':b.dataset.menu)}
  for(const b of document.querySelectorAll('[data-dismiss]'))b.onclick=()=>openMenu('');
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&active)openMenu('')});
  window.addEventListener('prayer-open',()=>openMenu(''));
  $('barChat').onclick=()=>{
    openMenu('');$('toggleChat').click();
    const chat=document.querySelector('aside');
    if(!chat.classList.contains('collapsed'))anchorPane(chat,$('barChat'));
  };
  $('mediaSettingsBtn').onclick=$('presenterEffects').onclick=()=>{if($('presenterPanel').open)$('presenterPanel').close();openMenu('camera')};
  const oldEnter=enter;enter=function(){oldEnter();report();stopInput();setChatCollapsed(true,false);$('devicePane').append(kit);syncControls();};
  function syncControls(){
    const inside=inRoom()&&!tour;$('sendAudio').hidden=!inside;$('sendCamera').hidden=!inside;$('listenOnly').hidden=inRoom();
    $('sendAudio').textContent=role==='viewer'&&!myMicAllowed()?(raisedHands.has(peer?.id)?'발언 승인 대기':'마이크 사용 요청'):myMicTrack()?.enabled?'내 마이크 끄기':'내 마이크 켜기';
    $('sendCamera').textContent=streamLabel('video');$('sendCamera').disabled=hub.rights.get(hub.self()+'/video')==='pending';
  }
  function streamLabel(kind){const label=kind==='video'?'비디오':'화면 공유';return hub.outgoing.has(kind)?label+' 중지':hub.allowed(hub.self(),kind)?label+' 송출 시작':hub.rights.get(hub.self()+'/'+kind)==='pending'?label+' 승인 대기':label+' 사용 요청'}
  function laptopControls(){
    $('lapShare').textContent='내 PC · '+streamLabel('screen');
    $('lapCamera').textContent=streamLabel('video');
    $('lapMic').setAttribute('aria-checked',String(!!myMicTrack()?.enabled));
    $('lapMic').textContent='오디오 송출 · '+$('sendAudio').textContent;
  }
  const laptop=$('laptopPanel');
  function openLaptop(){if(role!=='viewer'||tour||ended||$('seatLaptop').hidden)return;syncControls();laptopControls();showPanel('laptopPanel');clearInterval(laptop.refreshTimer);laptop.refreshTimer=setInterval(()=>{syncControls();laptopControls()},500)}
  window.addEventListener('open-laptop',openLaptop);$('seatLaptop').onclick=openLaptop;
  window.addEventListener('seat-laptop',e=>{$('seatLaptop').hidden=!e.detail;if(!e.detail&&laptop.open)laptop.close()});
  $('lapWatch').onclick=()=>{if(!$('video').srcObject){toast('송출 화면이 아직 연결되지 않았어요.');return}laptop.close();openLarge();if(!$('largePanel').classList.contains('viewportFull'))$('largeFull').click()};
  $('lapShare').onclick=async()=>{await transmit('screen');laptopControls()};
  $('lapCamera').onclick=async()=>{await transmit('video');laptopControls()};
  $('lapMic').onclick=async()=>{await $('sendAudio').onclick();laptopControls()};
  laptop.addEventListener('close',()=>clearInterval(laptop.refreshTimer));

  function renderPeople(){
    const list=$('memberList');list.replaceChildren();
    const people=hallBridge.state().people;$('roomCount').textContent='· '+people.length+'명';
    const maySeat=!tour&&['admin','presenter'].includes(role);
    if(maySeat && people.some(p=>p.role==='viewer'))list.append(button('참가자 모두 제자리로',()=>send({type:'return-viewers'})));
    for(const p of people){
      const row=document.createElement('div');row.className='memberRow';const dot=document.createElement('span');dot.className='nameCircle';dot.style.backgroundColor=hub.color(p.id);dot.textContent=p.name.slice(0,2);
      const n=document.createElement('strong');n.textContent=p.name+(p.id===hub.self()?' (나)':'');
      const tag=document.createElement('small'),d=hub.status(p.id);tag.textContent=({admin:'관리자',presenter:'강연',viewer:'참가자'}[p.role])+(d.audio?' · 오디오 확인':'')+(d.video?' · 카메라 연결':'');
      row.append(dot,n,tag);
      if(maySeat&&p.role==='viewer')row.append(button('제자리로',()=>send({type:'return-viewers',target:p.id})));
      if(maySeat&&p.id!==hub.self()&&p.role!=='admin')row.append(button(p.role==='presenter'?'강연 해제':'강연',()=>hub.changeRole(p.id)));
      const mic=window.hallMic?.status(p.id);
      if(mic)tag.textContent+=' · '+({live:'마이크 켜짐',muted:'음소거',off:'미연결'}[mic]||'');
      if(raisedHands.has(p.id))tag.textContent+=' · ✋';
      if(maySeat&&p.id!==hub.self()&&mic==='live')row.append(button('음소거',()=>window.hallMic.mute(p.id)));
      list.append(row);
    }
  }
  function viewProgram(){if(!['adminPc','adminCamera','audienceCombo','gallery','memberScreen','readyGallery','camera','slides','broadcast','combo','adminSlides'].includes(chosen)||!$('video').srcObject?.getVideoTracks().some(t=>t.readyState==='live')){toast('아직 송출 중인 화면이 없어요.');return}openLarge()}
  function refreshRole(){
    const participant=tour||role==='viewer',admin=!tour&&role==='admin';
    $('room').classList.toggle('participantLayout',participant);
    $('adminRail').hidden=!admin;
    if(!admin&&['invite','operate','broadcast'].includes(active))openMenu('');
    const caption=tour?'뒤에서 보기':({admin:'방송 관리',presenter:'강연 송출',viewer:'내 자리'})[role]||'내 자리';
    $('roleAction').querySelector('span').textContent=caption;
    $('morePane').querySelector('h3').textContent=tour?'둘러보기':({admin:'관리자 메뉴',presenter:'강연자 메뉴',viewer:'참여자 메뉴'})[role]||'회의 메뉴';
  }
  $('roleAction').onclick=()=>{
    openMenu('');
    if(tour)$('frontBtn').click();
    else if(role==='admin')$('adminOpen').click();
    else if(role==='presenter')$('presenterOpen').click();
    else send({type:'return-viewers',target:peer?.id});
  };
  const rolePane=document.createElement('section');
  rolePane.className='meetingPane';rolePane.id='rolePane';rolePane.hidden=true;
  $('meetingBar').after(rolePane);menus.role='rolePane';
  const roleButton=$('roleAction');
  function anchorPane(panel,trigger){
    if(!panel||panel.hidden||!panel.offsetParent||!trigger)return;
    const box=panel.offsetParent.getBoundingClientRect(),icon=trigger.getBoundingClientRect();
    panel.style.left=Math.max(8,Math.min(box.width-panel.offsetWidth-8,icon.left-box.left+icon.width/2-panel.offsetWidth/2))+'px';
    panel.style.bottom=(box.bottom-icon.top+8)+'px';
  }
  function positionMenu(){
    const trigger=active==='role'?roleButton:menuButtons.find(b=>b.dataset.menu===(active==='camera'?'sound':active));
    if(active==='movement'&&$('room').classList.contains('participantLayout')){
      const bar=$('meetingBar'),pane=$('movementPane');
      pane.style.setProperty('--tray-bottom',(bar.offsetParent.clientHeight-bar.offsetTop+6)+'px');
    }
    if(!['movement','invite','operate','broadcast'].includes(active)&&menus[active])anchorPane($(menus[active]),trigger);
  }
  function renderSourceRail(){
    const wrap=$('railActions');
    $('adminRailPane').querySelector('h3').textContent='송출';
    wrap.replaceChildren();
    function group(title,items){
      const heading=document.createElement('h4'),grid=document.createElement('div');
      heading.className='sourceGroupHeading';heading.textContent=title;grid.className='compactTools';
      for(const [label,action] of items)grid.append(button(label,()=>{openMenu('');action()}));
      wrap.append(heading,grid);
    }
    group('비디오', [['관리자','admin'],['강연자','presenter'],['참가자','viewer']].map(
      ([label,r])=>[label,()=>window.openHallGallery('video',r)]));
    group('강연자 송출 화면',[
      ['송출 화면',()=>routePresenterTake(false)],['송출 화면 + 비디오',()=>routePresenterTake(true)]
    ]);
    group('관리자 PC',[['PC 화면 준비',()=>window.hallStudio.open('screen')],['송출 대기',()=>window.hallStandby?window.hallStandby.open():window.hallStudio.open('preview')],['PC 화면 송출',()=>window.hallStudio.select('slides')]]);
    group('노트북',[['노트북 선택',()=>window.openHallGallery('screen')]]);
    const status=document.createElement('small');
    status.id='sourceRailStatus';status.setAttribute('role','status');wrap.append(status);
    syncSourceStatus();
  }
  function syncSourceStatus(){
    const status=$('sourceRailStatus');
    if(active!=='broadcast'||!status)return;
    const next='현재 스크린 · '+(labels[chosen]||'안내 화면');
    if(status.textContent!==next)status.textContent=next;
  }
  window.addEventListener('hall-program',syncSourceStatus);
  function renderBroadcast(){
    rolePane.replaceChildren();
    for(const [label,action] of [
      ['스크린 안내문 설정',()=>{showPanel('screenNoticePanel');$('noticeInput').focus()}],
      ['이미지 슬라이드',()=>window.hallStudio.open('gallery')],
      ['광고 영상',()=>window.hallStudio.open('video')],
      ['배경음 · CD 플레이어',()=>$('openMusic').click()],
      ['녹화',openRecording],
      ['비디오 화면 (참가자 전체)',()=>window.openHallGallery('video')],
      ['노트북 화면 (참가자 전체)',()=>window.openHallGallery('screen')]
    ])rolePane.append(button(label,()=>{openMenu('');action()}));
  }
  roleButton.onclick=()=>{
    if(tour){openMenu('');$('frontBtn').click();return}
    if(role==='viewer'){openMenu('');send({type:'return-viewers',target:peer?.id});return}
    if(role==='presenter'){openMenu('');window.hallStudio.open('studio',roleButton);return}
    renderBroadcast();openMenu('role');
  };
  const rear=button('뒤에서 보기',()=>{openMenu('');$('frontBtn').click()});
  const desk=button('강연대로 가기',()=>{openMenu('');event('hall-go',{kind:'presenter'})});
  decorate(rear,'camera');decorate(desk,'screen');
  roleButton.after(rear,desk);
  const baseRefreshRole=refreshRole;
  refreshRole=function(){baseRefreshRole();rear.hidden=desk.hidden=tour||role!=='presenter'};
  window.addEventListener('resize',positionMenu);
  const previousRoleUI=updateRoleUI;
  updateRoleUI=function(){previousRoleUI();refreshRole();if(active==='more')renderMore()};
  window.addEventListener('hall-enter',refreshRole);
  refreshRole();

  function renderMore(){
    const side=['invite','operate'].includes(active);
    const participant=tour||role==='viewer';
    const wrap=side?$('railActions'):$('extraActions');
    if(side)$('adminRailPane').querySelector('h3').textContent=active==='invite'?'초대':'강당 운영';
    else if(participant)$('morePane').querySelector('h3').textContent='모임 · 화면';
    const opened=wrap.querySelector('details[open] summary')?.textContent;
    const focused=wrap.contains(document.activeElement)?document.activeElement.textContent:null;
    wrap.replaceChildren();
    function group(title,items){
      if(side && title!==(active==='invite'?'채널 · 초대':'강당 운영'))return;
      if(!side && ['채널 · 초대','강당 운영'].includes(title))return;
      if(participant&&title==='자리 · 시야')return;
      const direct=side||(participant&&title==='모임 · 화면');
      const section=document.createElement('details'),summary=document.createElement('summary'),grid=document.createElement('div');
      summary.textContent=title;section.name='room-tool-group';section.open=title===opened;
      for(const [label,action] of items){
        const control=button(label,()=>{openMenu('');action()});
        const icon=label.includes('손들')?'hand':label.includes('나가기')?'exit':label.includes('화면 공유')?'screen':null;
        if(icon)decorate(control,icon);grid.append(control);
      }
      if(direct){grid.className='compactTools';wrap.prepend(grid)}else{section.append(summary,grid);wrap.append(section)}
    }
    const click=id=>()=>$(id).click();
    if(!tour&&role==='admin'){
      group('채널 · 초대',[
        ['강연자 초대',click('copyPresenterBtn')],['참석자 초대',click('copyBtn')],
        ['채널 관리',()=>roomPlan.manage()],['방송실 초대',()=>copyLink(false,true)]
      ]);
      group('강당 운영',[
        ['스크린 안내문 설정',()=>showPanel('screenNoticePanel')],['배경음 설정',()=>$('openMusic').click()],
        ['강당 분위기',()=>hallAtmosphere.open()],['벽 공지 관리',()=>wallNotices.edit()],
        [window.hallCourt?.enabled===false?'게시판 게임 켜기':'게시판 게임 끄기',()=>window.hallCourt.toggle()],
        ['모든 채널 여기로 모으기',()=>window.hallChannelOps.gather()],['연결·화면 복구',()=>window.hallChannelOps.repair()],
        ...(roomLimit===300?[['원래 채널로 복구',()=>window.hallChannelOps.restoreChannels()]]:[]),
        ['모두 제자리로',()=>send({type:'return-viewers'})],['운영진 대화',click('backstageBtn')]
      ]);
    }else if(!tour&&role==='presenter'){
      group('강연 진행',[
        ['내 화면 공유',()=>window.openHallShare()],['참가자 송출 선택',()=>openMenu('people')],['참가자 비디오 전체',()=>window.openHallGallery('video')],
        ['참가자 노트북 전체',()=>window.openHallGallery('screen')],
        ['운영진 대화',click('backstageBtn')],['참여자 초대',click('copyBtn')]
      ]);
    }else if(!tour){
      group('참여 도구',[
        [ $('raiseHandBtn').textContent,click('raiseHandBtn')],['내 화면 공유',()=>window.openHallShare()],
        ['내 노트북',()=>{if($('seatLaptop').hidden)toast('먼저 자리에 앉아 주세요.');else openLaptop()}],
        ['참여자 초대',click('copyBtn')]
      ]);
    }
    group('자리 · 시야',[
      ['동작 · 자리 선택',()=>openMenu('movement')],['일어서기',click('standBtn')],
      [tour||role==='viewer'?'스크린 가까이':role==='admin'?'방송실 자리':'강연 자리',click('watchPlace')],
      ['뒤에서 보기',click('frontBtn')],['뒤쪽 보기',click('rearBtn')],['시점 전환',click('viewBtn')],
      ['송출 화면 크게 보기',viewProgram]
    ]);
    group('모임 · 화면',[
      ...(window.hallBoothOperator?[[window.hallCourt?.enabled===false?'운동장 게임 다시 켜기':'운동장 게임 잠시 끄기',()=>window.hallCourt.toggle()]]:[]),
      ['자유게시판',()=>window.hallGuestbook.open()],...(!tour&&isAdmin? [['모임 전체 종료',()=>window.hallGuestbook.endMeeting()]]:[]),['벽 공지 보기',()=>wallNotices.read('front')],['개발자에게 한마디',()=>showPanel('feedbackDialog')],
      ['재생 소리 켜기 / 끄기',click('soundEnable')],['전체 화면',click('fullBtn')],
      ...(!tour?[[isAdmin?'현재 채널 종료':'나가기',click(isAdmin?'endBtn':'leaveBtn')]]:[])
    ]);
    if(focused)Array.from(wrap.querySelectorAll('summary,button')).find(el=>el.textContent===focused)?.focus({preventScroll:true});
  }
  window.addEventListener('hall-court-availability',()=>{if(['more','operate'].includes(active))renderMore()});
  function refresh(){
    refreshRole();
    if(active==='people')renderPeople();if(active==='more')renderMore();syncControls();
    const pending=[...hub.rights.values()].filter(v=>v==='pending').length;
    const peopleButton=menuButtons.find(b=>b.dataset.menu==='people');
    peopleButton.querySelector('span').textContent='참가자'+(pending&&role!=='viewer'?' · 요청 '+pending:'');
  }
  for(const e of ['hall-session','hall-roster','hall-program','hall-mic-status'])window.addEventListener(e,refresh);
  window.addEventListener('hall-device-report',report);
  const adminAudio=renderAudioManagement;renderAudioManagement=function(){
    adminAudio();
    const rows=[...$('adminMicList').children];
    roster.filter(p=>p.role!=='admin').forEach((p,i)=>{const b=rows[i]?.querySelector('button');if(b)toggleStyle(b,micAllowed(p.id))});
    toggleStyle($('presenterPcPermission'),presenterPcAllowed);
    const viewers=roster.filter(p=>p.role==='viewer');const on=viewers.length?viewers.every(p=>micAllowed(p.id)):!viewersMuted;
    const master=$('audioMasterSwitch');toggleStyle(master,on);master.textContent=on?'전체 발언 허용 중':'전체 발언 허용';master.onclick=()=>$(on?'muteAllViewers':'allowAllViewers').click();
  };
  function toggleStyle(el,on){el.classList.add('audioSwitch');el.setAttribute('role','switch');el.setAttribute('aria-checked',String(on))}
  const management=$('audioManagePanel');
  const fullAudio=button('전체 화면',async()=>{
    try{if(document.fullscreenElement===management)await document.exitFullscreen();else if(management.requestFullscreen)await management.requestFullscreen();else management.classList.toggle('expandedAudio')}catch{management.classList.toggle('expandedAudio')}
  });
  management.querySelector('.dialogHead').append(fullAudio);
  document.addEventListener('fullscreenchange',()=>{fullAudio.textContent=document.fullscreenElement===management?'전체 화면 종료':'전체 화면'});
  management.addEventListener('close',()=>{management.classList.remove('expandedAudio');if(document.fullscreenElement===management)document.exitFullscreen().catch(()=>{})});
  const master=button('전체 발언 허용',()=>{});master.id='audioMasterSwitch';$('muteAllViewers').parentElement.prepend(master);$('muteAllViewers').hidden=$('allowAllViewers').hidden=true;
  const cleanupPrevious=cleanup;cleanup=function(){clearInterval(meterTimer);stopInput();stopCamera();cleanupPrevious()};
  window.addEventListener('beforeunload',()=>{stopInput();stopTracks(camera)});
  details.addEventListener('toggle',()=>{if(details.open)devices()});
  navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(details.open||active==='sound'||active==='camera')devices()});
})();
