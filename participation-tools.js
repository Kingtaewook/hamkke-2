// Presenter source switching and host-approved participation.
let raisedHands=new Set(),adminMicMixer=null;
const approvalPermissionState=permissionState;permissionState=function(){return {...approvalPermissionState(),hands:Array.from(raisedHands)}};
const approvalApplyPermissions=applyPermissions;applyPermissions=function(state){raisedHands=new Set((state.hands||[]).slice(0,150).filter(id=>typeof id==='string'));approvalApplyPermissions(state);renderParticipation()};
function voiceReplyStream(){if(!localMedia)return undefined;const tracks=isAdmin?localMedia.getVideoTracks():localMedia.getTracks();return tracks.length?new MediaStream(tracks):undefined}
function syncAdminMicrophone(){if(!isAdmin||!audioContext||!programAudioDestination)return;const track=localMedia?.getAudioTracks().find(t=>t.readyState!=='ended')||null;if(adminMicMixer?.track===track)return;if(adminMicMixer){adminMicMixer.source.disconnect();adminMicMixer.gain.disconnect();adminMicMixer=null}if(track){const source=audioContext.createMediaStreamSource(new MediaStream([track])),gain=audioContext.createGain();source.connect(gain);gain.connect(programAudioDestination);gain.connect(hallAdminVoiceBus);if(presenterAudioDestination)gain.connect(presenterAudioDestination);adminMicMixer={track,source,gain}}}
const approvalSyncComputer=syncComputerAudio;syncComputerAudio=function(){approvalSyncComputer();syncAdminMicrophone()};
let firstMutedConnection=null;
const approvalToggle=toggleMedia;toggleMedia=async function(kind){const track=kind==='audio'?myMicTrack():null;
  const attachOnFirstUse=track&&!track.enabled&&firstMutedConnection!==track;
  await approvalToggle(kind);
  if(attachOnFirstUse&&track.enabled&&role==='viewer'){
    firstMutedConnection=track;
    for(const person of roster)if(person.id!==peer?.id)dialVoice(person.id);
  }
  syncAdminMicrophone();renderParticipation()};
$('raiseHandBtn').onclick=()=>{if(role!=='viewer'||tour)return;send({type:'raise-hand',raised:!raisedHands.has(peer?.id)})};
function renderParticipation(){
  const viewer=role==='viewer'&&!tour;
  const hand=$('raiseHandBtn');
  hand.classList.toggle('hidden',!viewer);
  hand.textContent=raisedHands.has(peer?.id)?'✋ 손내리기':'✋ 손들기';
  hand.setAttribute('aria-pressed',String(raisedHands.has(peer?.id)));
  $('speakingApproval').classList.add('hidden');
  renderPresenterSelection();renderHandPresence();
}
function renderHandPresence(){
  const list=$('presenceList');
  roster.forEach((person,index)=>{
    const tag=list.children[index]?.querySelector('small');
    if(tag)tag.textContent=({admin:'관리자',presenter:'강연자',viewer:'참여자'}[person.role]||'참여자')+(raisedHands.has(person.id)?' · ✋':'');
  });
}
const approvalPresence=renderPresence;renderPresence=function(){approvalPresence();renderHandPresence()};
function presenterSourceReady(kind){const ready=source=>!!ownShares[source]?.stream.getVideoTracks().some(t=>t.readyState!=='ended');return kind==='combo'?ready('camera')&&ready('slides'):ready(kind)}
async function choosePresenterSource(kind){if(role!=='presenter'||!['broadcast','slides','camera','combo'].includes(kind))return;if(!presenterSourceReady(kind)){toast(kind==='combo'?'카메라와 PPT 창을 모두 연결해 주세요.':kind==='camera'?'먼저 카메라를 연결해 주세요.':kind==='slides'?'먼저 PPT 창을 연결해 주세요.':'먼저 방송 화면을 연결해 주세요.');return}send({type:'presenter-select',selected:kind})}
$('presenterSelectBroadcast').onclick=()=>choosePresenterSource('broadcast');$('presenterSelectSlides').onclick=()=>choosePresenterSource('slides');$('presenterModeCamera').onclick=()=>choosePresenterSource('camera');$('presenterModeSlides').onclick=()=>choosePresenterSource('slides');$('presenterModeCombo').onclick=()=>choosePresenterSource('combo');
function renderPresenterSelection(){$('presenterQuickModes').classList.toggle('hidden',role!=='presenter'||tour);for(const[kind,id]of [['broadcast','presenterSelectBroadcast'],['slides','presenterSelectSlides'],['camera','presenterModeCamera'],['slides','presenterModeSlides'],['combo','presenterModeCombo'],['camera','dockModeCamera'],['slides','dockModeSlides'],['combo','dockModeCombo']]){const button=$(id);button.disabled=!presenterSourceReady(kind);button.setAttribute('aria-pressed',String(chosen===kind));button.classList.toggle('selected',chosen===kind)}$('presenterOutputState').textContent='현재 송출: '+(labels[chosen]||'안내 화면');$('presenterModeState').textContent='현재 송출: '+(labels[chosen]||'안내 화면');for(const[kind,id]of [['camera','presenterCameraReady'],['slides','presenterSlidesReady'],['combo','presenterComboReady']])$(id).textContent=presenterSourceReady(kind)?'송출 준비됨':kind==='combo'?'카메라와 PPT 연결 필요':kind==='camera'?'카메라 연결 필요':'PPT 창 연결 필요'}
const approvalShare=share;share=async function(kind){await approvalShare(kind);renderPresenterSelection()};const approvalStopShare=stopShare;stopShare=function(kind){approvalStopShare(kind);renderPresenterSelection()};
const approvalHandlePublic=handlePublic;handlePublic=function(id,data){if(data?.type==='raise-hand'){if(!isAdmin||members.get(id)?.role!=='viewer'||typeof data.raised!=='boolean')return;if(data.raised){if(raisedHands.has(id))return;raisedHands.add(id);toast(members.get(id).name+'님이 발언을 요청했어요.')}else{raisedHands.delete(id)}publishPermissions();return}if(data?.type==='presenter-select'){if(!isAdmin||id!==presenterId||members.get(id)?.role!=='presenter'||!['broadcast','slides','camera','combo'].includes(data.selected))return;const required=data.selected==='combo'?['camera','slides']:[data.selected];if(!required.every(kind=>available(kind)&&sources[kind]?.id===id)){members.get(id).conn.send({type:'source-switch-result',ok:false});return}if(data.selected==='combo')comboSource='slides';rememberPresenterTake(id,data.selected);chosen=data.selected;updateOutput();members.get(id).conn.send({type:'source-switch-result',ok:true});return}approvalHandlePublic(id,data)};
const approvalReceive=receive;receive=function(data){approvalReceive(data);if(data?.type==='source-switch-result')toast(data.ok?'선택한 화면을 예배당에 송출했어요.':'화면 연결을 기다린 후 다시 송출을 눌러 주세요.');if(['welcome','roster','program'].includes(data?.type))renderParticipation()};
const approvalRoleUI=updateRoleUI;updateRoleUI=function(){approvalRoleUI();renderParticipation()};
window.addEventListener('hall-roster',()=>{if(isAdmin)for(const id of raisedHands)if(!roster.some(p=>p.id===id&&p.role==='viewer'))raisedHands.delete(id);renderParticipation()});
const approvalCleanup=cleanup;cleanup=function(){if(adminMicMixer){adminMicMixer.source.disconnect();adminMicMixer.gain.disconnect();adminMicMixer=null}approvalCleanup()};

const modesConfigure=configureDevices;configureDevices=async function(withCamera){try{return await modesConfigure(withCamera)}finally{renderPresenterSelection()}};

$('dockModeCamera').onclick=()=>choosePresenterSource('camera');$('dockModeSlides').onclick=()=>choosePresenterSource('slides');$('dockModeCombo').onclick=()=>choosePresenterSource('combo');
