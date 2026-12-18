import {seats,danceNames} from './auditorium.js';
import {reactions} from './scene-social.js';
export function mountSceneControls({act,react,jump,watch,seat,busy,firstPerson,goCat,resetView}) {
  const mount=document.getElementById('sceneControlsMount');
  if (!mount) return;
  mount.innerHTML=`<div class="scene-action-grid">
    <button type="button" data-sc="dress">캐릭터 꾸미기</button><button type="button" data-sc="seat">자리 선택</button><button type="button" data-sc="watch">뒤에서 보기</button>
    <button type="button" data-sc="jump">점프</button><button type="button" data-sc="shake">악수하기</button>
    <button type="button" data-sc="prayer">기도하기</button><button type="button" data-sc="earnest">간절히 기도</button>
    <button type="button" data-sc="dance">댄스</button><button type="button" data-sc="cat">계단 오르기</button>
    <button type="button" data-sc="stand">일어서기</button><button type="button" data-sc="near">스크린 가까이</button>
    <button type="button" data-sc="first">1인칭 시점</button><button type="button" data-sc="back">내 시야로</button>
  </div><div class="scene-dances" hidden></div>
  <small class="scene-current" role="status"></small>`;
  const dances=mount.querySelector('.scene-dances');
  const picker=document.createElement('dialog');
  picker.id='hallSeatPicker';picker.setAttribute('aria-labelledby','hallSeatTitle');
  picker.innerHTML=`<div class="seat-heading"><h2 id="hallSeatTitle">객석 선택</h2><form method="dialog"><button autofocus>닫기</button></form></div>
    <p>빈 좌석 번호를 누르면 바로 앉아요.</p><div class="seat-stage">강단</div>
    <div class="seat-layout"></div><p class="seat-count" role="status"></p>`;
  document.body.append(picker);
  const grid=picker.querySelector('.seat-layout'),count=picker.querySelector('.seat-count');
  const note=mount.querySelector('.scene-current');
  for(const [i,name] of danceNames.entries()){
    const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' · '+name;b.onclick=()=>act('dance'+(i+1));dances.append(b);
  }
  const tray=document.getElementById('chatReactions');
  for(const button of document.querySelectorAll('#chatGestures [data-action]'))button.onclick=()=>act(button.dataset.action);
  for(const [emoji,name] of reactions){
    const b=document.createElement('button');b.type='button';b.textContent=emoji;b.title=name;b.setAttribute('aria-label',name);b.onclick=()=>react(emoji);if(emoji==='😄'){const smile=document.createElement('img');smile.src='./icons/smile.png';smile.alt='';smile.className='clayControlIcon';b.replaceChildren(smile)}tray.append(b);
  }
  const handshake=mount.querySelector('[data-sc="shake"]');
  const icon=document.createElement('img');icon.src='./icons/shake.png';icon.alt='';icon.className='clayControlIcon';handshake.prepend(icon);
  const symbols={dress:'🧥',seat:'🪑',jump:'👟',prayer:'🙏',earnest:'🕯️',dance:'🎵',cat:'🏁',stand:'🧍'};
  for(const [action,symbol] of Object.entries(symbols)){
    const icon=document.createElement('span');icon.className='gestureSymbol';
    icon.setAttribute('aria-hidden','true');icon.textContent=symbol;
    mount.querySelector('[data-sc="'+action+'"]').prepend(icon);
  }
  const seatButtons=[];
  for(const s of seats){
    if(s.number===1){
      const row=document.createElement('span');row.textContent=(s.row+1)+'단';grid.append(row);
    }
    const b=document.createElement('button');b.type='button';b.textContent=s.number;
    b.onclick=()=>{if(seat(s)===true)picker.close();else renderSeats()};
    seatButtons.push(b);grid.append(b);
  }
  function renderSeats(){
    let free=0;
    for(const s of seats){
      const b=seatButtons[s.index];b.disabled=busy(s);
      if(!b.disabled)free++;
      b.setAttribute('aria-label',(s.row+1)+'단 '+s.number+'번'+(b.disabled?' 사용 중':''));
    }
    const message=free?'선택 가능 '+free+'석 · 빗금은 사용 중':'모든 좌석이 사용 중이에요.';
    if(count.textContent!==message)count.textContent=message;
  }
  function openSeats(){
    renderSeats();if(!picker.open)picker.showModal();
  }
  window.addEventListener('hall-select-seat',openSeats);
  const commands={
    dress:()=>window.dispatchEvent(new Event('hall-staff')),
    seat:openSeats,
    dance:()=>{dances.hidden=!dances.hidden},
    stand:()=>document.getElementById("standBtn").click(),near:()=>document.getElementById("watchPlace").click(),
    first:firstPerson,back:resetView,watch,jump,cat:goCat
  };
  mount.querySelector('.scene-action-grid').onclick=e=>{
    const key=e.target.closest('[data-sc]')?.dataset.sc;
    if(key) (commands[key] || (()=>act(key)))();
  };
  let pending=false;
  const scheduleSeats=()=>{if(!pending&&picker.open){pending=true;setTimeout(()=>{pending=false;renderSeats()},200);}};
  window.addEventListener('hall-move',scheduleSeats);
  window.addEventListener('hall-roster',scheduleSeats);
  return s=>{if(note.textContent!==s)note.textContent=s};
}
