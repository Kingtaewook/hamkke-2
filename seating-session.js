// Seat allocation is authoritative on the host. Remember each viewer's last chosen place.
(() => {
  const preferred = new Map();
  const awaiting = new Map();
  const layout = () => window.hallSceneMotion?.seats || [];
  const seatOf = p => p?.sit ? layout().find(s=>Math.hypot(s.x-p.x,s.z-p.z)<.3) : undefined;
  const operator = id => id===peer?.id || (id===presenterId && members.get(id)?.role==='presenter');
  function reply(id,message) {
    if(id===peer?.id)toast(message);
    else members.get(id)?.conn.send({type:'seat-result',message});
  }
  function returnViewers(sender,requestedId){
    if(!isAdmin||(!operator(sender)&&requestedId!==sender))return;
    const viewers=[...members].filter(([id,m])=>m.role==='viewer' && (!requestedId || id===requestedId));
    if(!viewers.length){reply(sender,'이동할 참가자가 없어요.');return}
    const occupied=new Map();
    for(const [id,p] of positions){const seat=seatOf(p);if(seat)occupied.set(seat.index,id)}
    const reserve=[];
    // First keep occupied seats and reserve everyone's remembered seat before filling vacancies.
    function choose(id,seat){
      if(!seat || (occupied.has(seat.index)&&occupied.get(seat.index)!==id))return false;
      occupied.set(seat.index,id);reserve.push([id,seat]);return true;
    }
    const missing=viewers.filter(([id])=>!choose(id,seatOf(positions.get(id))||layout()[preferred.get(id)]));
    for(const [id] of missing)choose(id,layout().find(s=>!occupied.has(s.index)));
    for(const [id,seat] of reserve){
      if(seatOf(positions.get(id))?.index===seat.index)continue;
      const token=randomHex(8),last=positions.get(id)?.scene;
      const move={type:'move',id,x:seat.x,z:seat.z,sit:true,scene:{
        action:'idle',since:0,partner:'',y:window.hallSceneMotion.floorAt(seat.x,seat.z),warp:(last?.warp||0)+1,seq:(last?.seq||0)+1}};
      preferred.set(id,seat.index);awaiting.set(id,token);
      members.get(id).conn.send({type:'return-seat',move,token,row:seat.row+1,number:seat.number});
      emitPublic(move);
    }
    const skipped=viewers.length-reserve.length;
    reply(sender,reserve.length+'명 착석'+(skipped?' · 빈 자리 부족 '+skipped+'명':''));
  }
  const baseHandle=handlePublic;
  handlePublic=function(id,d){
    if(ended||!d)return;
    if(d.type==='return-viewers'){if(d.target==null||typeof d.target==='string')returnViewers(id,d.target);return;}
    if(d.type==='return-seat-ack'){if(awaiting.get(id)===d.token)awaiting.delete(id);return}
    if(d.type==='move'&&awaiting.has(id))return;
    baseHandle(id,d);
    if(d.type==='move'&&members.has(id)){const seat=seatOf(positions.get(id));if(seat)preferred.set(id,seat.index)}
  };
  const baseReceive=receive;
  receive=function(d){
    if(d?.type==='return-seat'){
      if(ended||isAdmin||d.move?.id!==peer?.id)return;
      const p=validMove(peer.id,d.move);if(!p)return;
      positions.set(p.id,p);event('hall-return-seat',p);send({type:'return-seat-ack',token:d.token});
      toast(d.row+'단 '+d.number+'번 자리로 이동했어요.');return;
    }
    if(d?.type==='seat-result'){toast(d.message);return}
    baseReceive(d);
  };
  window.addEventListener('hall-roster',()=>{if(isAdmin){for(const map of [preferred,awaiting])for(const id of map.keys())if(!members.has(id))map.delete(id)}});
})();
