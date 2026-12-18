import {onSummit,lobbyHeight} from './auditorium.js';
// Deliver personal gestures through the room host, using the authenticated sender ID.
export const reactions = new Map([
  ['🙏','기도손'],['❤️','하트'],['👍','최고'],['😄','웃음'],['😢','슬픔'],['🎂','케이크'],['👏','박수'],['🔥','불꽃']
]);
export function installSocial({ showReaction, startShake, celebrate }) {
  const pending = new Map(), lastReaction = new Map();
  const me = () => window.hallBridge.state().id;
  const near = (a,b) => {
    const x=positions.get(a), y=positions.get(b);
    return x && y && Math.hypot(x.x-y.x,x.z-y.z)<2.5;
  };
  const present = id => id === peer?.id || members.has(id);
  function direct(id,message) {
    if(id===peer.id)receive(message);
    else members.get(id)?.conn.send(message);
  }
  const winners=new Set();
  function announceSummit(id,who){
    const message=who+'님이 계단오르기에 성공했어요! 축하해주세요.';
    let feed=document.querySelector('.summitFeed');
    if(!feed){feed=document.createElement('aside');feed.className='summitFeed';feed.setAttribute('aria-live','polite');document.getElementById('room').append(feed)}
    const item=document.createElement('div');item.textContent='🏆 '+message;feed.append(item);
    setTimeout(()=>item.remove(),4500);
    chat('',message,true);celebrate(id);
  }
  const baseHandle=handlePublic;
  handlePublic=function(id,d) {
    if(d?.type==='summit-win')return;
    if(d?.type==='summit-land'){
      const p=positions.get(id);
      if(isAdmin&&!ended&&present(id)&&!winners.has(id)&&p&&!p.sit&&onSummit(p.x,p.scene?.y,p.z)){
        winners.add(id);emitPublic({type:'summit-win',id,who:id===peer.id?name:members.get(id).name});
      }
      return;
    }
    if(d?.type==='move'&&isAdmin&&present(id)&&Number.isFinite(d.scene?.y)&&d.scene.y<=lobbyHeight+.05)winners.delete(id);
    if(d?.type==='react'){
      if(!isAdmin||ended||!present(id)||!reactions.has(d.emoji))return;
      const now=Date.now();
      if(now-(lastReaction.get(id)||0)<350)return;
      lastReaction.set(id,now);emitPublic({type:'avatar-reaction',id,emoji:d.emoji});return;
    }
    if(d?.type==='shake-offer'){
      if(!isAdmin||ended||!present(id)||!present(d.to)||id===d.to||!near(id,d.to))return;
      pending.set(d.to,{from:id,expires:Date.now()+15000});
      direct(d.to,{type:'shake-invite',from:id});return;
    }
    if(d?.type==='shake-answer'){
      if(!isAdmin||ended)return;
      const offer=pending.get(id);
      if(!offer||offer.from!==d.from)return;
      pending.delete(id);
      if(!d.yes || offer.expires<Date.now() || !near(id,offer.from))return;
      direct(id,{type:'shake-start',other:offer.from});
      direct(offer.from,{type:'shake-start',other:id});return;
    }
    return baseHandle(id,d);
  };
  const panel=document.createElement('dialog');
  panel.className='hallDialog';
  const title=document.createElement('h2'), accept=document.createElement('button'), decline=document.createElement('button');
  accept.textContent='악수하기';decline.textContent='닫기';
  panel.append(title,accept,decline);document.body.append(panel);
  let from='',timer;
  function answer(yes){if(from)send({type:'shake-answer',from,yes});panel.close();}
  accept.onclick=()=>answer(true);decline.onclick=()=>answer(false);
  panel.onclose=()=>{from='';clearTimeout(timer)};
  const baseReceive=receive;
  receive=function(d){
    if(ended)return;
    if(d?.type==='summit-win'){announceSummit(d.id,d.who);return}
    if(d?.type==='avatar-reaction'){if(reactions.has(d.emoji))showReaction(d.id,d.emoji);return}
    if(d?.type==='shake-start'){startShake(d.other);return}
    if(d?.type==='shake-invite'){
      from=d.from;
      title.textContent=(roster.find(p=>p.id===from)?.name||'참가자')+'님이 악수를 요청했어요';
      if(!panel.open)panel.showModal();
      clearTimeout(timer);timer=setTimeout(()=>{if(panel.open)panel.close()},15000);return;
    }
    return baseReceive(d);
  };
  window.addEventListener('hall-roster',()=>{for(const id of lastReaction.keys())if(!present(id))lastReaction.delete(id);for(const [id,offer] of pending)if(!present(id)||!present(offer.from)||offer.expires<Date.now())pending.delete(id)});
  return {
    summit(){if(tour)announceSummit(me(),window.hallBridge.state().name);else send({type:'summit-land'})},
    react(emoji){if(!reactions.has(emoji))return;if(tour)showReaction(me(),emoji);else send({type:'react',emoji})},
    request(id){send({type:'shake-offer',to:id});window.hallBridge.toast('악수를 요청했어요.')}
  };
}
