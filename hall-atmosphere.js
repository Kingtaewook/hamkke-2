// Each room's host is authoritative. Late arrivals request the current settings.
window.hallAtmosphere=(()=>{
  let settings={cross:false,stage:88,house:72},pending;
  const host=()=>isAdmin&&role==='admin'&&!ended&&!tour;
  const key=()=>'hall-atmosphere.v1.'+code;
  const valid=s=>s&&typeof s.cross==='boolean'&&[s.stage,s.house].every(v=>Number.isInteger(v)&&v>=0&&v<=100);
  function apply(s){
    settings={cross:s.cross,stage:s.stage,house:s.house};
    $('stageCross').checked=settings.cross;
    for(const k of ['stage','house']){
      $(k+'Brightness').value=s[k];$(k+'Percent').textContent=s[k]+'%';
    }
    event('hall-atmosphere');
  }
  const snapshot=()=>({type:'hall-light-state',settings:{...settings}});
  function flush(){
    clearTimeout(pending);if(!host())return;
    try{localStorage.setItem(key(),JSON.stringify(settings))}catch{}
    sendAll(snapshot());
  }
  function edit(){
    if(!host())return;
    apply({cross:$('stageCross').checked,stage:Number($('stageBrightness').value),house:Number($('houseBrightness').value)});
    clearTimeout(pending);pending=setTimeout(flush,90);
  }
  for(const id of ['stageBrightness','houseBrightness','stageCross']){
    $(id).oninput=edit;$(id).onchange=()=>{edit();flush()};
  }
  window.addEventListener('hall-enter',()=>{
    if(host()&&code)try{const saved=JSON.parse(localStorage.getItem(key()));if(valid(saved))apply(saved)}catch{}
  });
  const prevPublic=handlePublic;handlePublic=function(id,d){
    if(d?.type==='hall-light-state')return;
    if(d?.type==='hall-light-sync'){const c=members.get(id)?.conn;if(host()&&c?.open)c.send(snapshot());return}
    prevPublic(id,d);
  };
  const prevReceive=receive;receive=function(d){
    if(d?.type==='hall-light-state'){if(!isAdmin&&!ended&&valid(d.settings))apply(d.settings);return}
    prevReceive(d);if(d?.type==='welcome'&&!isAdmin&&!ended)send({type:'hall-light-sync'});
  };
  apply(settings);
  return {state:()=>({...settings}),open(){if(host())showPanel('ambiencePanel')}};
})();
