(() => {
  const hub=hallSession,panel=$('laptopPanel');
  const screen=document.createElement('video'),keyboard=document.createElement('div'),actions=document.createElement('div');
  screen.className='laptopView';screen.autoplay=true;screen.muted=true;screen.playsInline=true;
  keyboard.className='lapKeyboard';actions.className='lapActions';
  const prompt=document.createElement('p');prompt.setAttribute('role','status');
  panel.append(screen,keyboard,actions,prompt);
  const banner=document.createElement('button');banner.id='shareInvitation';banner.hidden=true;document.body.append(banner);
  banner.onclick=()=>{if(!panel.open)showPanel('laptopPanel')};
  const displays=[['program','스크린 화면'],['slides','내 공유화면'],['camera','내 비디오'],['image','공유 이미지'],['combo','공유화면 + 비디오']];
  let current='program',generation=0,display=null,camera=null,image=null,composite=null,drawing=0,selectedSource=null;
  const tabButtons=new Map();
  function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b}
  function live(s){return !!s?.getVideoTracks().some(t=>t.readyState==='live')}
  function senderKind(){return current==='camera'&&chosen==='gallery'&&hub.allKind()==='video'?'video':'screen'}
  function streamOf(element,stream){if(element.srcObject!==stream){element.srcObject=stream;if(stream)element.play().catch(()=>{})}}
  function halt(stream){stream?.getTracks().forEach(track=>track.stop())}
  const pcAudio=document.createElement('input');pcAudio.type='checkbox';
  for(const [id,label] of displays)tabButtons.set(id,button(keyboard,label,()=>choose(id)));
  const share=button(actions,'공유',shareOrRelease),mic=button(actions,'내 마이크',()=>$('sendAudio').click());
  const soundLabel=document.createElement('label');soundLabel.append(pcAudio,' PC 소리도 공유');actions.append(soundLabel);
  const pcReset=button(actions,'공유할 화면 선택',()=>choose('slides',true));
  const imageButton=button(actions,'이미지 선택',()=>imageInput.click());
  const imageInput=document.createElement('input');imageInput.type='file';imageInput.accept='image/*';imageInput.hidden=true;panel.append(imageInput);
  const audioResult=document.createElement('small');actions.append(audioResult);
  function state(){
    const id=hub.self();
    const invitation=['screen','video'].find(kind=>hub.invitations.has(id+'/'+kind));
    const kind=invitation||senderKind(),key=id+'/'+kind,ownKey=id+'/'+senderKind();
    const air=hub.isOnAir(id,'screen')||hub.isOnAir(id,'video');
    const waiting=hub.rights.get(ownKey)==='pending';
    share.dataset.state=air?'air':waiting?'pending':'idle';panel.dataset.shareState=share.dataset.state;
    share.disabled=!air&&!invitation&&(current==='program'||!live(selectedSource));share.textContent=air?'공유 종료':invitation?'공유 · 승인':waiting?'공유 요청 취소':'공유';
    const actor=hub.invitations.get(key),who=actor===presenterId?'강연자':'관리자';
    const hint=invitation?who+'가 '+(invitation==='video'?'내 비디오':'내 노트북 화면')+'를 공유하려 합니다. 승인하려면 공유 버튼을 눌러주세요.':'';
    prompt.textContent=hint|| (air?'강당 스크린에 송출 중입니다.':waiting?'운영자가 화면을 선택하면 송출됩니다.':'');
    banner.hidden=!invitation||role!=='viewer'||panel.open;banner.textContent=hint;
    const track=myMicTrack();mic.textContent=track?(track.enabled?'🎤 마이크 송출 중':'🔇 마이크 음소거'):'마이크 연결';mic.setAttribute('aria-pressed',String(!!track?.enabled));
    const element=current==='program'?$('video'):screen;
    if(current==='program')streamOf(screen,$('video').srcObject);
    window.dispatchEvent(new CustomEvent('hall-desk-state',{detail:{laptopElement:element,laptopOnAir:air}}));
    pcReset.hidden=!['slides','combo'].includes(current);
    imageButton.hidden=current!=='image';audioResult.textContent=display&&live(display)?(display.getAudioTracks().some(t=>t.enabled)?'PC 화면과 소리 연결됨':'PC 화면만 연결됨'):'';
    for(const [id,b] of tabButtons)b.setAttribute('aria-pressed',String(id===current));
  }
  async function setupCamera(){
    if(live(camera)&&hub.outgoing.get('video')?.stream===camera)return camera;
    const existing=hub.outgoing.get('video')?.stream;
    camera=live(existing)?existing:await captureLocalDevices({video:{width:{ideal:640},height:{ideal:360}},audio:false});
    if(!live(existing))hub.transmit('video',camera,true);
    return camera;
  }
  async function setupDisplay(force){
    if(live(display)&&!force)return display;
    const next=await captureDisplayForHelp({video:{width:{ideal:1280},frameRate:{ideal:15}},audio:pcAudio.checked,systemAudio:pcAudio.checked?'include':'exclude'});
    halt(display);display=next;
    next.getVideoTracks()[0].addEventListener('ended',()=>{if(display===next){display=null;halt(next);if(['slides','combo'].includes(current))choose('program')}},{once:true});
    return display;
  }
  function resetCanvas(){clearInterval(drawing);drawing=0;if(composite){halt(composite);composite=null}}
  function compose(mode,pc,cam){
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=540;
    const g=canvas.getContext('2d');
    const videos=[pc,cam].map(s=>{if(!s)return null;const v=document.createElement('video');v.muted=true;v.autoplay=true;v.playsInline=true;streamOf(v,s);return v});
    function draw(el,x,y,w,h){if(!el)return;const sw=el.videoWidth||el.width,sh=el.videoHeight||el.height;if(!sw||!sh)return;const f=Math.min(w/sw,h/sh);g.drawImage(el,x+(w-sw*f)/2,y+(h-sh*f)/2,sw*f,sh*f)}
    function paint(){g.fillStyle='#18251d';g.fillRect(0,0,960,540);draw(mode==='image'?image:videos[0],0,0,960,540);if(mode==='combo')draw(videos[1],692,380,256,144)}
    paint();composite=canvas.captureStream(mode==='image'?2:15);drawing=setInterval(paint,mode==='image'?600:66);
    return new MediaStream([...composite.getVideoTracks(),...(pc?.getAudioTracks()||[])]);
  }
  async function choose(mode,force=false){
    if(!displays.some(d=>d[0]===mode)||tour||ended||role!=='viewer')return;
    if(mode==='image'&&!image){imageInput.click();return}
    const seq=++generation;
    try{
      const pc=['slides','combo'].includes(mode)?await setupDisplay(force):null;
      const cam=['camera','combo'].includes(mode)?await setupCamera():null;
      if(seq!==generation)return;
      if(hub.rights.has(hub.self()+'/screen'))send({type:'session-request',kind:'screen'});
      hub.stop('screen');resetCanvas();current=mode;
      selectedSource=mode==='program'?null:mode==='slides'?pc:mode==='camera'?cam:compose(mode,pc,cam);
      streamOf(screen,selectedSource||$('video').srcObject);
      if(selectedSource)hub.transmit('screen',selectedSource);
      state();
    }catch(error){if(seq===generation)toast(error.name==='NotAllowedError'?'연결이 취소되었거나 장치 권한이 필요해요.':'이 장치에서 화면을 연결할 수 없어요. 브라우저의 화면 공유 지원과 권한을 확인해 주세요.')}
  }
  imageInput.onchange=async()=>{const file=imageInput.files[0];imageInput.value='';if(!file)return;try{const bitmap=await createImageBitmap(file);image?.close();image=bitmap;await choose('image')}catch{toast('이미지를 읽을 수 없어요.')}};
  pcAudio.onchange=async()=>{
    if(!live(display))return;
    if(display.getAudioTracks().length)display.getAudioTracks().forEach(t=>t.enabled=pcAudio.checked);
    else if(pcAudio.checked&&['slides','combo'].includes(current))await choose(current,true);
    state();
  };
  async function shareOrRelease(){
    const id=hub.self(),air=['screen','video'].filter(k=>hub.isOnAir(id,k));
    if(air.length){for(const kind of air)send({type:'session-request',kind});return}
    const invite=['screen','video'].find(k=>hub.invitations.has(id+'/'+k));
    if(invite==='video'&&!live(hub.outgoing.get('video')?.stream)){await choose('camera');if(!live(camera))return}
    if(invite==='screen'&&!live(selectedSource)){toast('먼저 노트북에서 공유할 화면을 선택해 주세요.');return}
    send({type:'session-request',kind:invite||senderKind()});
  }
  window.addEventListener('hall-input-stopped',e=>{
    if(e.detail?.kind!=='video'||e.detail.stream!==camera)return;
    camera=null;
    if(current==='camera'||current==='combo')choose('program');
  });
  const oldHandle=handlePublic;
  handlePublic=function(id,d){if(d?.type==='hall-member-air'){return oldHandle(id,{type:'session-decision',id:d.id,kind:d.kind,allow:true})}return oldHandle(id,d)};
  window.addEventListener('hall-laptop-key',e=>{const key=e.detail?.action||e.detail;if(key==='share')shareOrRelease();else choose(key)});
  const oldOpen=window.openHallShare;
  window.openHallShare=function(...args){if(role==='viewer'&&!tour){showPanel('laptopPanel');state()}else oldOpen?.(...args)};
  window.addEventListener('hall-desk-action',e=>{if(e.detail.action==='admin-monitor')window.openHallGallery('screen')});
  for(const name of ['hall-session','hall-program','open-laptop'])window.addEventListener(name,state);
  const timer=setInterval(()=>{if(!tour&&!ended&&role==='viewer'&&(panel.open||hub.invitations.size||hub.selected.size))state()},500);
  panel.addEventListener('close',state);
  const oldCleanup=cleanup;
  cleanup=function(){generation++;clearInterval(timer);banner.hidden=true;resetCanvas();halt(display);halt(camera);image?.close();oldCleanup()};
})();
