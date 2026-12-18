// The room host mixes music into both broadcast returns and a personal monitor.
(()=>{
  const panel=$('musicDeck'), audio=$('deckAudio'), picker=$('deckFile');
  const status=$('deckStatus'), play=$('deckPlay'), stop=$('deckStop'), seek=$('deckSeek');
  const level=$('deckLevel'), defaultTitle='피아노로 듣는 찬양';
  const canOperate=()=>isAdmin && role==='admin' && !ended && !tour && !!programAudioDestination;
  let mix, fileInput, loopNode, decoded, loading, timer;
  let mode='', fileUrl='', offset=0, startedAt=0, revision=0, playing=false;
  const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  const duration=()=>mode==='default'?600:(Number.isFinite(audio.duration)?audio.duration:0);
  function position(){
    if(mode!=='default')return audio.currentTime||0;
    return loopNode?(offset+audioContext.currentTime-startedAt)%600:offset;
  }
  function refresh(){
    const length=duration(), time=position();
    seek.max=length||1;seek.value=time;seek.disabled=!length;
    $('deckTime').textContent=clock(time)+' / '+clock(length);
    play.disabled=stop.disabled=!mode;
    play.textContent=playing?'일시 정지':'재생';
    panel.classList.toggle('spinning',playing && (!!loopNode || !audio.paused));
  }
  function wire(){
    if(mix)return;
    mix=audioContext.createGain();
    mix.gain.value=Number(level.value)/100;
    mix.connect(programAudioDestination);
    if(presenterAudioDestination)mix.connect(presenterAudioDestination);
    mix.connect(hallMusicBus);
    const monitor=audioContext.createGain();
    mix.connect(monitor).connect(audioContext.destination);
    audioRoutes.set('cd-monitor',{gain:monitor});
    applyAudioGains();
  }
  function loadPiano(){
    if(!loading){
      loading=fetch('./room-piano.m4a').then(async response=>{
        if(!response.ok)throw new Error('Missing piano');
        const bytes=await response.arrayBuffer();
        // Bound the decoded mono buffer to about 53 MB on mobile devices.
        return new OfflineAudioContext(1,1,22050).decodeAudioData(bytes);
      }).catch(error=>{loading=null;throw error});
    }
    return loading;
  }
  function pause(){
    revision++;
    playing=false;
    offset=position();
    if(loopNode){loopNode.stop();loopNode.disconnect();loopNode=null}
    audio.pause();
    refresh();
  }
  function beginLoop(){
    loopNode=audioContext.createBufferSource();
    loopNode.buffer=decoded;loopNode.loop=true;
    loopNode.loopEnd=Math.min(600,decoded.duration);
    startedAt=audioContext.currentTime;
    loopNode.connect(mix);loopNode.start(0,offset%loopNode.loopEnd);
  }
  async function start(){
    if(!canOperate()||!mode)return;
    const ticket=++revision;
    playing=true;refresh();
    try{
      wire();
      const resumed=audioContext.state==='running'?Promise.resolve():audioContext.resume();
      if(mode==='default'){
        status.textContent=decoded?'기본 피아노 · 10분 반복':'기본 피아노를 준비하고 있어요…';
        const [buffer]=await Promise.all([loadPiano(),resumed]);
        if(ticket!==revision || !canOperate())return;
        decoded=buffer;beginLoop();
        status.textContent='기본 피아노 · 10분 반복 재생 중';
      }else{
        if(!fileInput){fileInput=audioContext.createMediaElementSource(audio);fileInput.connect(mix)}
        await Promise.all([audio.play(),resumed]);
        if(ticket!==revision)return;
        status.textContent='현재 본당에 재생 중';
      }
    }catch(error){
      if(ticket!==revision)return;
      pause();
      status.textContent=error.name==='NotAllowedError'?'재생을 눌러 소리를 켜 주세요.':'음원을 열지 못했어요. 재생을 눌러 다시 시도해 주세요.';
    }
    refresh();
  }
  function clearFile(){
    if(!fileUrl)return;
    audio.removeAttribute('src');audio.load();
    URL.revokeObjectURL(fileUrl);fileUrl='';
  }
  function defaultMusic(){
    if(!canOperate())return;
    pause();clearFile();mode='default';offset=0;
    $('trackTitle').textContent=defaultTitle;
    start();
  }
  // Resume during entry, before assignment and peer negotiation consume the gesture.
  $('createBtn').addEventListener('click',()=>{
    if(!isAdmin || ended || !$('nameInput').value.trim())return;
    audioContext??=new AudioContext();
    audioContext.resume().catch(()=>{});
    loadPiano().catch(()=>{});
  },{capture:true});
  window.addEventListener('hall-enter',()=>{
    if(!canOperate()||mode)return;
    defaultMusic();
    timer=setInterval(()=>{if(panel.open && playing)refresh()},300);
  });
  $('openMusic').onclick=()=>{if(canOperate()){refresh();showPanel('musicDeck')}};
  $('deckDefault').onclick=defaultMusic;
  picker.onchange=()=>{
    const file=picker.files?.[0];
    if(!file||!canOperate())return;
    pause();clearFile();mode='file';fileUrl=URL.createObjectURL(file);
    audio.src=fileUrl;audio.loop=false;picker.value='';
    $('trackTitle').textContent=file.name;
    status.textContent='음원을 여는 중…';start();
  };
  play.onclick=()=>{
    if(!canOperate())return;
    if(!playing){start();return}
    pause();status.textContent='일시 정지됨';
  };
  stop.onclick=()=>{
    if(!canOperate())return;
    pause();offset=0;
    if(mode==='file' && Number.isFinite(audio.duration))audio.currentTime=0;
    status.textContent='정지됨';refresh();
  };
  seek.oninput=()=>{
    if(!canOperate())return;
    const target=Number(seek.value);
    if(mode==='default'){
      const resume=playing;pause();offset=target%600;
      if(resume)start();
    }else if(Number.isFinite(audio.duration))audio.currentTime=target;
    refresh();
  };
  level.oninput=()=>{
    if(!canOperate())return;
    if(mix)mix.gain.setTargetAtTime(Number(level.value)/100,audioContext.currentTime,.015);
    $('deckPercent').textContent=level.value+'%';
  };
  for(const event of ['loadedmetadata','timeupdate','durationchange','playing'])audio.addEventListener(event,refresh);
  audio.addEventListener('ended',()=>{if(mode==='file'){playing=false;status.textContent='재생 완료';refresh()}});
  audio.addEventListener('error',()=>{if(mode==='file' && fileUrl){pause();status.textContent='이 음원 형식은 재생할 수 없어요. 다른 음원을 선택해 주세요.'}});
  function release(){
    clearInterval(timer);pause();mode='';clearFile();
    fileInput?.disconnect();mix?.disconnect();removeAudioRoute('cd-monitor');
    fileInput=mix=decoded=loading=null;
  }
  const prior=cleanup;cleanup=function(){release();prior()};
  window.addEventListener('beforeunload',release);
})();
