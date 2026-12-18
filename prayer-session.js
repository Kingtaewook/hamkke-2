// The room host owns topics and counts each participating connection once.
(()=>{
  const topics=new Map(),joined=new Map();
  let rows=[],praying=false;
  const self=()=>peer?.id||'tour';
  const active=id=>['prayer','earnest'].includes(positions.get(id)?.scene?.action);
  const snapshot=()=>({type:'prayer-state',rows:Array.from(topics,([id,topic])=>({
    id,...topic,people:Array.from(joined).filter(([,owner])=>owner===id).map(([person])=>person)
  }))});
  function show(open){
    $('prayerPanel').hidden=!open;
    $('prayerTab').setAttribute('aria-expanded',String(open));
  }
  function render(){
    const list=$('prayerRows');list.replaceChildren();
    $('prayerTab').textContent=rows.length?'기도제목 · '+rows.length:'기도제목';
    $('prayerForm').hidden=!praying;
    if(!rows.length){const p=document.createElement('p');p.textContent=praying?'첫 기도제목을 나눠 주세요.':'기도를 시작하면 기도제목을 나눌 수 있어요.';list.append(p)}
    for(const r of rows){
      const card=document.createElement('article'),by=document.createElement('strong'),p=document.createElement('p'),count=document.createElement('small'),b=document.createElement('button');
      by.textContent=r.name;p.textContent=r.text;count.textContent=r.people.length+'명이 중보기도 중이에요';
      const own=r.id===self(),enrolled=r.people.includes(self());
      b.textContent=own?'내 기도제목 내리기':enrolled?'중보기도 마치기':'중보기도하기';
      b.onclick=()=>{
        if(!own&&!enrolled&&!praying)window.dispatchEvent(new Event('prayer-start'));
        submit({type:own?'prayer-remove':enrolled?'prayer-leave':'prayer-join',target:r.id});
      };
      card.append(by,p,count,b);list.append(card);
    }
  }
  function apply(state){
    const first=!rows.length&&state.rows.length;
    rows=state.rows;render();if(first)show(true);
  }
  function publish(){const s=snapshot();apply(s);if(!tour)sendAll(s)}
  function remove(id){
    if(!topics.delete(id))return false;
    for(const [p,owner] of joined)if(owner===id)joined.delete(p);
    return true;
  }
  function process(id,d){
    const author=id===self()?{name:window.hallBridge.state().name}:members.get(id);
    if(!author||ended)return;
    if(d.type==='prayer-sync'){if(author.conn?.open)author.conn.send(snapshot());return}
    if(d.type==='prayer-post'){
      if(!active(id)||typeof d.text!=='string')return;
      const text=d.text.trim().slice(0,180);if(!text||topics.get(id)?.text===text)return;
      topics.set(id,{text,name:author.name});
    }else if(d.type==='prayer-remove'){if(!remove(id))return}
    else if(d.type==='prayer-leave'){if(!joined.delete(id))return}
    else if(d.type==='prayer-join'){
      if(!active(id)||id===d.target||!topics.has(d.target)||joined.get(id)===d.target)return;
      joined.set(id,d.target);
    }else return;
    publish();
  }
  function submit(d){if(tour)process(self(),d);else send(d)}
  const previous=handlePublic;
  handlePublic=function(id,d){if(typeof d?.type==='string'&&d.type.startsWith('prayer-')){if(isAdmin)process(id,d);return}previous(id,d)};
  const before=receive;
  receive=function(d){if(d?.type==='prayer-state'){if(!isAdmin&&!ended&&Array.isArray(d.rows))apply(d);return}before(d);if(d?.type==='welcome')send({type:'prayer-sync'})};
  window.addEventListener('hall-move',({detail})=>{
    if((isAdmin||tour)&&joined.has(detail.id)&&!active(detail.id)){joined.delete(detail.id);publish()}
    if(detail.id===self()&&praying!==active(detail.id)){praying=active(detail.id);render()}
  });
  window.addEventListener('hall-roster',()=>{
    if(!isAdmin||tour)return;
    let changed=false;
    for(const id of topics.keys())if(id!==self()&&!members.has(id))changed=remove(id)||changed;
    for(const id of joined.keys())if(id!==self()&&!members.has(id)){joined.delete(id);changed=true}
    if(changed)publish();
  });
  $('prayerForm').onsubmit=e=>{e.preventDefault();const input=$('prayerInput');if(input.value.trim()){submit({type:'prayer-post',text:input.value});input.value=''}};
  $('prayerClose').onclick=()=>show(false);
  $('prayerTab').onclick=()=>show($('prayerPanel').hidden);
  window.addEventListener('prayer-open',()=>show(true));
  $('meetingBar').addEventListener('click',()=>show(false));
  render();
})();
