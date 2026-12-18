// Each operating link has its own random seed. Participant links carry only the public room ID.
const roomPlan=(()=>{
  const maxPeople=300,storageKey='together-hall.room-plan.v1';
  const fragment=new URLSearchParams(location.hash.slice(1));let hostToken=fragment.get('openHall');
  const planner=$('roomPlanner'),list=$('planLinks'),status=$('planStatus');
  let plan=null;
  function validSize(size){return size===20||size===50}
  async function roomCodeFor(token,size){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(size+'/'+token));
    return 'g'+Array.from(new Uint8Array(bytes).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function assignment(){
    if(!hostToken){
      if(!plan)plan=await createPlan($('titleInput').value.trim()||'함께하장');
      publicRooms=plan.rooms.map(r=>r.code);hasDirectory=true;hostToken=plan.rooms[0].token;
      return {code:plan.rooms[0].code,size:50};
    }
    if(!fragment.has('openHall'))return {code:plan.rooms[0].code,size:50};
    const size=Number(fragment.get('size'));
    if(!/^[a-f0-9]{48}$/.test(hostToken)||!validSize(size))throw Error('Invalid meeting link');
    return {code:await roomCodeFor(hostToken,size),size};
  }
  if(isAdmin&&hostToken){
    $('planRooms').hidden=true;$('titleInput').value=(fragment.get('title')||'회의장').slice(0,40);
    $('lobbyDesc').textContent='이 방의 운영 기기에서 입장해 주세요. 모임 중에는 이 창을 열어 두세요.';
  }
  function validPlan(p){
    return p&&p.size===50&&typeof p.title==='string'&&Array.isArray(p.rooms)&&p.rooms.length===maxPeople/p.size&&p.rooms.every(r=>/^[a-f0-9]{48}$/.test(r.token)&&/^g[a-f0-9]{24}$/.test(r.code));
  }
  try{const saved=JSON.parse(localStorage.getItem(storageKey));if(validPlan(saved))plan=saved}catch{}
  async function createPlan(title){
    const rooms=[];for(let i=0;i<6;i++){const token=randomHex(24);rooms.push({token,code:await roomCodeFor(token,50)})}
    const data={size:50,title:title.slice(0,30),rooms};
    try{localStorage.setItem(storageKey,JSON.stringify(data))}catch{toast('채널 링크를 보관하려면 창을 닫기 전에 복사하세요.')}
    return data;
  }
  function linkButton(label,url){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.onclick=async()=>{try{await navigator.clipboard.writeText(url);status.textContent=label+' 완료'}catch{prompt(label,url)}};return b;
  }
  function render(){
    list.replaceChildren();
    const rows=managerRooms();$('copyDirectory').hidden=!rows.length;setupNoticeEditor(rows);
    if(!rows.length)return;
    rows.forEach((r,i)=>{
      const title=(plan?.title||'함께하장')+' · '+(i+1)+'채널',row=document.createElement('div'),name=document.createElement('strong');name.textContent=(i+1)+'채널';name.dataset.room=r.code;
      const base=location.origin+location.pathname,guest=base+'?invite=hall&room='+r.code+'&channels='+rows.map(room=>room.code).join(',');
      const operating=directoryURL(rows.map(room=>room.code))+'#'+new URLSearchParams({openHall:r.token,size:'50',title});
      row.append(name,linkButton('참가자 링크 복사',guest));if(r.token)row.append(linkButton('운영 링크 복사',operating));list.append(row);
    });
  }
  $('planRooms').onclick=()=>{if(plan){status.textContent=plan.title+' · '+plan.rooms.length+'개 채널'}render();planner.showModal();refreshDirectory()};
  $('generateRooms').onclick=async()=>{
    if(plan&&!confirm('새 링크 목록을 만들까요? 기존 방은 계속 사용할 수 있지만 이 목록은 새 링크로 교체됩니다.'))return;
    const button=$('generateRooms');button.disabled=true;
    try{
      plan=await createPlan($('titleInput').value.trim()||'함께하장');render();refreshDirectory();status.textContent=plan.title+' · 6개 채널의 링크를 만들었어요.';

    }catch{status.textContent='링크를 만들 수 없어요. 브라우저를 확인하고 다시 시도해 주세요.'}finally{button.disabled=false}
  };
  let publicRooms=(params.get('channels')||'').split(',');
  let hasDirectory=publicRooms.length===6&&new Set(publicRooms).size===6&&publicRooms.every(id=>/^g[a-f0-9]{24}$/.test(id));
  const directoryOnly=hasDirectory&&!roomCode&&!hostToken;
  function level(count,limit=50){return count>=limit*.8?'혼잡':count>=limit*.4?'보통':'원활'}
  function directoryURL(rooms){return location.origin+location.pathname+'?channels='+rooms.join(',')}
  $('copyDirectory').onclick=()=>{const rows=managerRooms();if(rows.length)linkButton('채널 선택 링크 복사',directoryURL(rows.map(r=>r.code))).click()};
  if(directoryOnly){
    $('channelDirectory').hidden=false;
    for(const id of ['hostFields','deviceCheckSlot','tourBtn'])$(id).classList.add('hidden');
    $('nameInput').closest('.field').classList.add('hidden');$('lobbyDesc').textContent='열려 있는 채널을 골라 입장하세요.';
    for(const [index,id] of publicRooms.entries()){
      const button=document.createElement('button');button.type='button';button.disabled=true;button.dataset.room=id;button.textContent=(index+1)+'채널 · 확인 중';
      button.onclick=()=>location.assign(directoryURL(publicRooms)+'&room='+id);$('channelOptions').append(button);
    }
  }else if(hasDirectory&&roomCode){
    $('joinCode').textContent=(publicRooms.indexOf(roomCode)+1)+'채널';
    const switcher=document.createElement('a');switcher.href=directoryURL(publicRooms);switcher.textContent='다른 채널 보기';$('joinFields').append(switcher);
  }
  let refreshId=0;
  async function refreshDirectory(){
    const rooms=directoryOnly?publicRooms:planner.open?managerRooms().map(r=>r.code):!$('roomTransfer').hidden?publicRooms:null;
    if(rooms?.length!==6)return;
    const seq=++refreshId;let counts=null,capacities={};
    try{const response=await fetch('/api/channels?rooms='+rooms.join(','),{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(response.ok){const data=await response.json();counts=data.counts;capacities=data.capacities||{}}
    }catch{}
    if(seq!==refreshId)return;
    const transfer=!directoryOnly&&!planner.open;const root=directoryOnly?$('channelOptions'):transfer?$('transferOptions'):list;
    for(const el of root.querySelectorAll('[data-room]')){
      const index=rooms.indexOf(el.dataset.room);if(index<0)continue;
      const limit=capacities[rooms[index]]||50,n=counts?.[rooms[index]],open=Number.isInteger(n)&&n>0;
      el.dataset.load=open?level(n,limit):'';
      el.textContent=(index+1)+'채널 · '+(counts?(open?level(n,limit)+' '+n+'/'+limit+(n>=limit?' · 만석':''):'운영 대기'):'상태 확인 불가');
      if(directoryOnly||transfer)el.disabled=!open||n>=limit||(transfer&&el.dataset.room===code);if(transfer&&el.dataset.room===code)el.textContent=(index+1)+'번 방 · 현재 방';
    }
  }
  refreshDirectory();setInterval(refreshDirectory,10000);
  // Debounce roster bursts and serialize writes so older counts cannot overtake newer ones.
  let pendingTimer,writing=false,dirty=false;
  async function report(){
    if(!hostToken||!isAdmin||tour||![50,300].includes(roomLimit)||!code||!peer?.open||ended)return;
    if(writing){dirty=true;return}
    writing=true;
    try{await fetch('/api/channels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:hostToken,count:members.size+1,capacity:roomLimit}),signal:AbortSignal.timeout(8000)})}catch{}
    finally{writing=false;if(dirty){dirty=false;queueReport()}}
  }
  function queueReport(){clearTimeout(pendingTimer);pendingTimer=setTimeout(report,320)}
  window.addEventListener('hall-roster',queueReport);setInterval(report,15000);
  function managerRooms(){
    if(isAdmin&&hasDirectory&&(hostToken||code)){
      return publicRooms.map(id=>({code:id,token:plan?.rooms.find(r=>r.code===id)?.token||(id===code?hostToken:null)}));
    }
    return isAdmin?(plan?.rooms||[]):[];
  }
  const noticeSelect=$('noticeRoom'),alert=$('channelAlert');
  let readSeq=0,seenRevision='',polling=false;
  function setupNoticeEditor(rows){
    const available=rows.filter(r=>r.token);
    $('channelAnnounce').hidden=!available.length;
    const last=noticeSelect.value;noticeSelect.replaceChildren();
    available.forEach(r=>noticeSelect.add(new Option((rows.indexOf(r)+1)+'번 방',r.code)));
    if(available.some(r=>r.code===last))noticeSelect.value=last;
    if(available.length)loadNotice();
  }
  async function getNotice(id){
    const r=await fetch('/api/channel-notice?room='+id,{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!r.ok)throw Error();return r.json();
  }
  async function loadNotice(){
    const seq=++readSeq,id=noticeSelect.value;$('saveChannelNotice').disabled=true;
    $('channelMessage').value='';$('channelEnabled').checked=false;$('noticeResult').textContent='';
    try{const d=await getNotice(id);if(seq!==readSeq)return;$('channelMessage').value=d.message||'';$('channelEnabled').checked=!!d.enabled;$('saveChannelNotice').disabled=false}
    catch{if(seq===readSeq)$('noticeResult').textContent='공지를 불러올 수 없어요. 다시 열어 주세요.'}
  }
  noticeSelect.onchange=loadNotice;
  $('saveChannelNotice').onclick=async()=>{
    const r=managerRooms().find(r=>r.code===noticeSelect.value);if(!r?.token||!isAdmin)return;
    const enabled=$('channelEnabled').checked,message=$('channelMessage').value.trim();
    if(enabled&&!message){$('noticeResult').textContent='공지할 내용을 입력하세요.';return}
    const seq=readSeq;$('saveChannelNotice').disabled=true;
    try{
      const res=await fetch('/api/channel-notice',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:r.token,enabled,message})});
      if(!res.ok)throw Error();if(seq===readSeq)$('noticeResult').textContent=enabled?'참여자에게 표시할 공지를 게시했어요.':'공지 알림을 껐어요.';
    }catch{if(seq===readSeq)$('noticeResult').textContent='저장하지 못했어요. 다시 시도해 주세요.'}finally{if(seq===readSeq)$('saveChannelNotice').disabled=false}
  };
  alert.querySelector('button').onclick=()=>alert.hidden=true;
  async function pollAlert(){
    if(isAdmin||ended||tour||!conn?.open||!/^g[a-f0-9]{24}$/.test(code)||polling)return;
    polling=true;try{const d=await getNotice(code);if(ended)return;
      if(!d.enabled){alert.hidden=true;seenRevision='';return}
      if(d.revision!==seenRevision){seenRevision=d.revision;alert.querySelector('p').textContent=d.message;alert.hidden=false}
    }catch{}finally{polling=false}
  }
  setInterval(pollAlert,8000);
  function updateTransfers(){
    const pane=$('roomTransfer'),visible=hasDirectory&&publicRooms.includes(code)&&!tour&&!ended&&role==='viewer'&&roster.length>=20;
    if(visible===!pane.hidden)return;
    pane.hidden=!visible;pane.open=visible;if(!visible)return;
    const options=$('transferOptions');options.replaceChildren();
    for(const [i,id] of publicRooms.entries()){
      const btn=document.createElement('button');btn.type='button';btn.disabled=true;btn.dataset.room=id;btn.textContent=(i+1)+'번 방 · 확인 중';
      btn.onclick=()=>{if(role!=='viewer'||roster.length<20||id===code)return;
        try{sessionStorage.setItem('hall-transfer',JSON.stringify({id,name,until:Date.now()+45000}))}catch{}
        location.assign(directoryURL(publicRooms)+'&room='+id)};
      options.append(btn);
    }
    refreshDirectory();
  }
  window.addEventListener('hall-roster',updateTransfers);window.addEventListener('hall-session',updateTransfers);
  window.addEventListener('DOMContentLoaded',()=>{
    if(!roomCode)return;
    try{const jump=JSON.parse(sessionStorage.getItem('hall-transfer'));sessionStorage.removeItem('hall-transfer');
      if(jump?.id===roomCode&&jump.until>Date.now()&&jump.name){$('nameInput').value=jump.name;$('joinBtn').click()}
    }catch{}
  });
  return {assignment,level,guestbookContext(){
    const rooms=hasDirectory&&publicRooms.includes(code)?publicRooms.slice():[code];
    return {rooms, token:isAdmin?hostToken:null, size:roomLimit===300?50:roomLimit};
  },get hasDirectory(){return hasDirectory},directoryURL:()=>directoryURL(publicRooms),manage(){
    if(!isAdmin||tour)return;$('generateRooms').hidden=!!code;render();planner.showModal();refreshDirectory()
  }};
})();
