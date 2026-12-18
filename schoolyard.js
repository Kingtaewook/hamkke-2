import {lobbyPlaque,plaqueTexture} from './lobby-signs.js';
import * as T from './three.module.min.js';
import {centre,endLine,radius,sports,newBall,advanceBall,launch,flightHitsPlayer,basketTarget,ordinaryShot} from './schoolyard-game.js';
import {lobbyHeight as ground} from './auditorium.js';

export function installSchoolyard(bridge,tell,showReaction){
  let enabled=true,mode='soccer',ball=newBall(),deadline=0,view,asked=false,goalTimer;
  const local=()=>bridge.state().id, host=()=>tour||isAdmin;
  let guideSeen=false;
  let lastTouch='',lastContact='',safeUntil=0;
  const chances=new Map();
  function player(id){
    const visual=view?.person(id)?.group.position,position=positions.get(id);
    const p=visual||position;if(!p)return null;
    return {x:p.x,z:p.z,y:Math.max(0,(visual?.y??position?.scene?.y??ground)-ground)};
  }
  function resetBall(){
    ball=newBall();lastTouch=lastContact='';safeUntil=0;
  }
  function setEnabled(value){
    if(value===enabled)return;
    enabled=value;guideSeen=false;resetBall();
    view?.change(mode,enabled);
    if(view)view.banner.hidden=true;
    window.dispatchEvent(new CustomEvent('hall-court-availability',{detail:{enabled}}));
  }
  const notify=(id,message)=>{
    if(tour||id===local())tell(message);
    else members.get(id)?.conn.send({type:'court-hint',message});
  };
  const snapshot=()=>({type:'court-state',enabled,mode,guideSeen,ball:{...ball},remaining:Math.max(0,deadline-Date.now())});
  function publish(){if(!tour)sendAll(snapshot())}
  function holderPosition(){
    const person=positions.get(ball.holder),visual=view?.person(ball.holder);
    if(!visual&&!person)return;
    const p=visual?.group.position||person,rotation=visual?.body.rotation.y||0;
    ball.x=p.x-Math.sin(rotation)*.62;ball.z=p.z-Math.cos(rotation)*.62;
    ball.y=(mode==='soccer'?radius:1.05)+(player(ball.holder)?.y||0);
    if(Math.abs(ball.x)>12.6||Math.abs(ball.z-centre)>8.3)Object.assign(ball,newBall());
  }
  function command(id,d){
    if(ended||(!tour&&id!==peer?.id&&!members.has(id)))return;
    if(d.op==='enabled'){
      if(!tour&&id!==peer?.id&&!members.get(id)?.boothOperator)return;
      if(typeof d.value==='boolean'){setEnabled(d.value);publish()}return;
    }
    if(!enabled)return;
    if(d.op==='select'){
      if(!Object.hasOwn(sports,d.mode))return;
      if(Date.now()<deadline){notify(id,'운동장 변경까지 '+Math.ceil((deadline-Date.now())/1000)+'초 남았어요.');return}
      deadline=Date.now()+30000;mode=d.mode;guideSeen=false;resetBall();view?.change(mode,enabled);
      notify(id,sports[mode]+' 운동장이에요. 종목 버튼은 30초 뒤에 클릭하세요.');publish();return;
    }
    if(d.mode!==mode)return;
    if(!guideSeen&&d.ballClick===true&&['catch','shoot','drop'].includes(d.op)){
      guideSeen=true;publish();
    }
    const pos=player(id);
    if(d.op==='drop'){
      if(mode!=='basket'||!ball.holder||ball.holder===id||!pos)return;
      holderPosition();const distance=Math.hypot(pos.x-ball.x,pos.z-ball.z);
      if(distance>2.3){notify(id,'공 가까이 다가가 주세요.');return}
      const owner=ball.holder;ball.holder='';lastTouch='';
      ball.vx=(ball.x-pos.x)/(distance||1)*2;ball.vz=(ball.z-pos.z)/(distance||1)*2;ball.vy=1.4;
      notify(owner,'공을 놓쳤어요!');publish();return;
    }
    if(d.op==='catch'){
      if(ball.holder&&ball.holder!==id)return;
      if(!pos||Math.hypot(pos.x-ball.x,pos.z-ball.z)>4){notify(id,'공 가까이 다가가 주세요.');return}
      guideSeen=true;lastTouch='';Object.assign(ball,{holder:id,vx:0,vy:0,vz:0});holderPosition();publish();return;
    }
    if(d.op==='shoot'){
      if(ball.holder&&ball.holder!==id||mode!=='soccer'&&ball.holder!==id)return;
      if(!Number.isFinite(d.dx)||!Number.isFinite(d.dz)||!Number.isFinite(d.power))return;
      let aim=null;
      if(d.aim&&Number.isFinite(d.aim.x)&&Number.isFinite(d.aim.z)&&Number.isFinite(d.aim.y)){
        aim={x:T.MathUtils.clamp(d.aim.x,-11.7,11.7),z:T.MathUtils.clamp(d.aim.z,centre-7,centre+7),y:T.MathUtils.clamp(d.aim.y,0,3.6)};
      }
      if(!pos||Math.hypot(pos.x-ball.x,pos.z-ball.z)>4){notify(id,'공 가까이 다가가 주세요.');return}
      if(ball.holder)holderPosition();
      if(mode==='basket'){
        const hoop=d.rim===1||d.rim===-1;
        const guaranteed=hoop&&((Number.isFinite(d.heldMs)&&d.heldMs>=2000)||d.jumped===true);
        const side=hoop?d.rim:Math.sign(aim?.x||d.dx||ball.x)||1;
        const make=guaranteed||ordinaryShot(id,chances);
        const clicked=aim;
        aim=basketTarget(ball,side,make);
        if(!make&&!hoop&&clicked){
          // Throw toward the clicked spot, outside the scoring cylinder.
          const dx=clicked.x-side*9.5,dz=clicked.z-centre;
          if(Math.hypot(dx,dz)>1.7)aim={...clicked,y:.7};
        }
        ball.canScore=make;
      }
      lastTouch=id;lastContact=id;safeUntil=performance.now()+300;
      launch(ball,mode,d.dx,d.dz,d.power,aim);publish();
    }
  }
  const request=d=>{if(tour)command(local(),d);else send({type:'court-command',...d})};
  const oldHandle=handlePublic;
  handlePublic=function(id,d){
    if(d?.type==='court-command'){if(isAdmin)command(id,d);return}
    if(d?.type==='court-sync'){if(isAdmin)members.get(id)?.conn.send(snapshot());return}
    if(['court-state','court-goal','court-hint','court-hit'].includes(d?.type))return;
    return oldHandle(id,d);
  };
  window.hallCourt={
    get enabled(){return enabled},
    toggle(){request({op:'enabled',value:!enabled})}
  };
  function goal(){
    if(!view)return;
    view.banner.hidden=false;clearTimeout(goalTimer);goalTimer=setTimeout(()=>view.banner.hidden=true,1000);
  }
  const oldReceive=receive;
  receive=function(d){
    if(d?.type==='court-state'&&!host()){
      setEnabled(d.enabled!==false);mode=d.mode;guideSeen=d.guideSeen===true;ball={...d.ball};deadline=Date.now()+d.remaining;view?.change(mode,enabled);return;
    }
    if(d?.type==='court-hit'){if(enabled)showReaction(d.id,'😢');return}
    if(d?.type==='court-goal'){goal();return}
    if(d?.type==='court-hint'){tell(d.message);return}
    if(d?.type==='welcome')asked=false;
    return oldReceive(d);
  };
  window.addEventListener('hall-roster',()=>{
    if(!host()&&!asked&&conn?.open){asked=true;send({type:'court-sync'})}
    if(isAdmin&&ball.holder&&ball.holder!==peer?.id&&!members.has(ball.holder)){ball=newBall();publish()}
  });
  let last=performance.now(),sinceSent=0;
  setInterval(()=>{
    const now=performance.now(),delta=Math.min(.15,(now-last)/1000);last=now;
    if(!enabled||ended||(!tour&&!peer?.open))return;
    if(ball.holder){holderPosition();return}
    if(!(ball.vx||ball.vy||ball.vz))return;
    for(let left=delta;left>.00001;left-=1/60){
      const prev={x:ball.x,y:ball.y,z:ball.z};
      const scored=advanceBall(ball,Math.min(left,1/60),mode);
      if(!host())continue;
      if(scored&&(mode!=='basket'||ball.canScore!==false)){
        goal();if(!tour)sendAll({type:'court-goal'});resetBall();publish();return;
      }
      if(mode==='basket'||!lastTouch)continue;
      for(const {id} of bridge.state().people){
        if(id===lastContact&&now<safeUntil||mode==='dodge'&&id===lastTouch)continue;
        const p=player(id);
        if(!p||!flightHitsPlayer(prev,ball,p,mode==='soccer'?.72:.42))continue;
        const speed=Math.max(2,Math.hypot(ball.vx,ball.vz)*.62);
        const dx=ball.x-p.x,dz=ball.z-p.z,dist=Math.hypot(dx,dz);
        ball.vx=dist>.03?dx/dist*speed:-ball.vx*.6;
        ball.vz=dist>.03?dz/dist*speed:-ball.vz*.6;
        ball.vy=Math.max(ball.vy,1.3);lastContact=id;safeUntil=now+450;
        if(mode==='dodge'){
          showReaction(id,'😢');if(!tour)sendAll({type:'court-hit',id});
          lastTouch=''; // One sad reaction per throw.
        }else lastTouch=id;
        publish();break;
      }
    }
    if(host()&&(now-sinceSent>200||!(ball.vx||ball.vy||ball.vz))){sinceSent=now;publish()}
  },33);
  const touchTrap=document.createElement('button');
  touchTrap.type='button';touchTrap.textContent='⚽ 발로 잡기';touchTrap.className='courtTouchTrap';touchTrap.hidden=true;
  touchTrap.onclick=()=>request({op:'catch',mode:'soccer'});
  document.querySelector('#world').parentElement.append(touchTrap);
  const touchInput=matchMedia('(any-pointer: coarse)');
  return {
    attach(params){view=mountCourt(params);view.change(mode,enabled)},
    frame(dt){if(view&&enabled){if(ball.holder)holderPosition();view.draw(ball,dt,guideSeen);
      const p=touchInput.matches&&view.person(local())?.group.position;
      touchTrap.hidden=!(p&&mode==='soccer'&&!ball.holder&&Math.hypot(p.x-ball.x,p.z-ball.z)<=4);}else touchTrap.hidden=true;},
    click(hit,ms,heading,jumped){
      const data=hit.object.userData;
      if(!enabled)return false;
      if(data.sport){request({op:'select',mode:data.sport});return true}
      const holding=ball.holder===local();
      if(!data.ball&&!(holding&&(data.court||data.rim)))return false;
      if(data.ball&&mode==='basket'&&ball.holder&&!holding){request({op:'drop',mode,ballClick:true});return true}
      if(data.ball&&mode!=='soccer'&&!holding){request({op:'catch',mode,ballClick:true});return true}
      let dx=Math.sin(heading),dz=-Math.cos(heading),aim;
      if(!data.ball){
        aim=data.rim?{x:data.rim*9.5,y:2.6,z:centre}:{x:hit.point.x,y:hit.point.y-ground,z:hit.point.z};
        dx=aim.x-ball.x;dz=aim.z-ball.z;
      }
      request({op:'shoot',mode,ballClick:!!data.ball,dx,dz,power:Math.min(1,ms/900),aim,heldMs:ms,jumped,rim:data.rim});return true;
    },
    trap(){if(!enabled||mode!=='soccer')return false;
      const p=view?.person(local())?.group.position;
      if(!p||Math.hypot(p.x-ball.x,p.z-ball.z)>4)return false;
      request({op:'catch',mode});return true;
    }
  };
}

function courtTexture(mode){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const g=canvas.getContext('2d'),sx=1024/31.6,sz=1024/29.8;
  g.scale(sx,sz);g.translate(15.8,-17.6);
  g.fillStyle='#c5846a';g.fillRect(-16,17,32,31);
  g.strokeStyle='#f5d6ad';g.lineWidth=.055;
  for(let i=0;i<4;i++){g.beginPath();g.roundRect(-15+i*.43,18.2+i*.43,30-i*.86,28.2-i*.86,7-i*.43);g.stroke()}
  const colors={soccer:['#73a470','#7fae77'],dodge:['#53949b','#e2ae77'],basket:['#d79767','#68a2a2']}[mode];
  g.fillStyle=colors[0];g.fillRect(-11.5,centre-6.7,23,13.4);
  g.fillStyle=colors[1];
  if(mode==='soccer'){for(let x=-10;x<10;x+=4)g.fillRect(x,centre-6,2,12)}
  if(mode==='dodge')g.fillRect(0,centre-6,10,12);
  if(mode==='basket'){for(const x of [-10,6.8])g.fillRect(x,centre-2.15,3.2,4.3)}
  g.strokeStyle='#fff2cf';g.lineWidth=.09;g.strokeRect(-10,centre-6,20,12);
  g.beginPath();g.moveTo(0,centre-6);g.lineTo(0,centre+6);g.stroke();
  g.beginPath();g.arc(0,centre,1.8,0,Math.PI*2);g.stroke();
  for(const sign of [-1,1]){
    if(mode==='soccer')g.strokeRect(sign*10,centre-3.3,-sign*2.8,6.6);
    else if(mode==='basket'){g.beginPath();g.arc(sign*10,centre,4.8,sign===1?Math.PI*.5:-Math.PI*.5,sign===1?Math.PI*1.5:Math.PI*.5);g.stroke()}
    else g.strokeRect(sign*8,centre-6,sign*2,12);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
}

function ballSkin(mode){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const g=canvas.getContext('2d');
  g.fillStyle={soccer:'#fff4dc',dodge:'#ec796b',basket:'#ee914e'}[mode];g.fillRect(0,0,512,256);
  g.fillStyle='#344944';g.strokeStyle=mode==='dodge'?'#fff1cb':'#4a392e';g.lineWidth=6;
  if(mode==='soccer'){
    for(let row=0;row<4;row++)for(let i=-1;i<=5;i++){
      const x=i*103+(row%2)*51,y=20+row*74;g.beginPath();
      for(let j=0;j<5;j++){const a=j*2*Math.PI/5;g.lineTo(x+Math.sin(a)*25,y-Math.cos(a)*19)}
      g.closePath();g.fill();
    }
  }else{
    for(let i=0;i<4;i++){g.beginPath();for(let x=0;x<=512;x+=4)g.lineTo(x,32+i*64+Math.sin(x*Math.PI/256)*25);g.stroke()}
    if(mode==='basket'){g.beginPath();g.moveTo(128,0);g.lineTo(128,256);g.moveTo(384,0);g.lineTo(384,256);g.stroke()}
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}

function mountCourt({scene,pickables,person}){
  const floor=new T.Mesh(new T.PlaneGeometry(31.6,29.8),new T.MeshStandardMaterial({roughness:.97}));
  floor.rotation.x=-Math.PI/2;floor.position.set(0,ground+.032,32.5);
  floor.userData.court=floor.userData.floor=true;scene.add(floor);pickables.push(floor);
  const ball=new T.Mesh(new T.SphereGeometry(radius,24,18),new T.MeshStandardMaterial({roughness:.8}));
  ball.castShadow=true;ball.userData.ball=true;scene.add(ball);pickables.push(ball);
  const shadow=new T.Mesh(new T.CircleGeometry(.36,24),new T.MeshBasicMaterial({color:0x343d2c,transparent:true,opacity:.20,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  const frames={soccer:new T.Group(),basket:new T.Group()};scene.add(...Object.values(frames));
  const white=new T.MeshStandardMaterial({color:0xfff2d2}),red=new T.MeshStandardMaterial({color:0xba6240});
  function bar(group,x,y,z,w,h,d,material=white){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.position.set(x,ground+y,z);group.add(mesh);return mesh;
  }
  for(const side of [-1,1]){
    const x=side*endLine,back=x+side*.85;
    for(const z of [centre-2,centre+2]){
      bar(frames.soccer,x,1.1,z,.11,2.2,.11);
      bar(frames.soccer,(x+back)/2,.09,z,.96,.10,.10);
      bar(frames.soccer,back,.85,z,.07,1.7,.07);
    }
    bar(frames.soccer,x,2.17,centre,.11,.11,4.12);
    const net=new T.MeshBasicMaterial({color:0xf4eaca,wireframe:true,transparent:true,opacity:.66});
    for(const [w,h,px,py,pz,ry,rx] of [[4,1.75,back,.89,centre,Math.PI/2,0],[4,.85,(back+x)/2,1.95,centre,0,Math.PI/2]]){
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h,12,5),net);
      mesh.position.set(px,ground+py,pz);if(rx){mesh.rotation.order='YXZ';mesh.rotation.y=Math.PI/2;mesh.rotation.x=rx}else mesh.rotation.y=ry;
      frames.soccer.add(mesh);
    }
    bar(frames.basket,side*10.8,1.55,centre,.13,3.1,.13);
    bar(frames.basket,side*10.43,3.1,centre,.8,.13,.13);
    const board=bar(frames.basket,side*10.05,3.05,centre,.1,1.12,1.9);
    const hoop=new T.Mesh(new T.TorusGeometry(.51,.055,10,36),red);hoop.rotation.x=Math.PI/2;hoop.position.set(side*9.5,ground+2.6,centre);frames.basket.add(hoop);
    const mesh=new T.Mesh(new T.CylinderGeometry(.49,.31,.55,14,3,true),new T.MeshBasicMaterial({color:0xf9ead7,wireframe:true}));
    mesh.position.copy(hoop.position);mesh.position.y-=.28;frames.basket.add(mesh);
    const target=bar(frames.basket,side*9.5,2.62,centre,1,.05,1,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
    for(const p of [board,hoop,mesh,target])p.userData.rim=side;
  }
  const badge=document.createElement('div');badge.hidden=true;badge.setAttribute('role','status');badge.textContent='⚽  GOAL!';
  badge.style.cssText='pointer-events:none;position:absolute;top:20%;left:50%;transform:translateX(-50%) rotate(-4deg);padding:.12em .55em;color:#fff3bc;background:#28634d;border:4px solid #ffe8ac;border-radius:16px;box-shadow:0 5px 0 #174d40,0 9px 26px #18211f60;font:bold clamp(30px,6vw,74px)/1.35 system-ui;letter-spacing:.03em;z-index:12';
  document.querySelector('#world').parentElement.append(badge);
  const textures={},skins={};let current,active;
  const usage={soccer:'공을 길게 눌러 강슛 · 우클릭으로 멈추기',dodge:'공을 눌러 잡고 코트를 눌러 던지기',basket:'골대를 2초 누르거나 점프하며 눌러 슛'};
  const signs={};
  for(const [i,[key,name]] of Object.entries(sports).entries()){
    const tag=lobbyPlaque(T,name,1.35,.48,key,4);tag.position.set(15.41,ground+1.7,30.8+i*1.45);tag.rotation.y=-Math.PI/2;tag.userData.sport=key;
    scene.add(tag);pickables.push(tag);signs[key]=tag;
  }
  const guide=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false}));
  guide.scale.set(5,.52,1);guide.visible=false;scene.add(guide);
  const guideMaps={};
  return {person,banner:badge,change(mode,enabled){
    if(mode===current&&enabled===active)return;current=mode;active=enabled;
    floor.visible=enabled;floor.userData.disabledSport=!enabled;
    ball.visible=shadow.visible=enabled;ball.userData.disabledSport=!enabled;
    for(const button of Object.values(signs)){button.visible=enabled;button.userData.disabledSport=!enabled}
    floor.material.map=textures[mode]??=courtTexture(mode);floor.material.needsUpdate=true;
    ball.material.map=skins[mode]??=ballSkin(mode);ball.material.needsUpdate=true;
    for(const [key,group] of Object.entries(frames)){
      group.visible=enabled&&key===mode;
      for(const object of group.children.filter(o=>o.userData.rim)){
        const i=pickables.indexOf(object);
        if(group.visible&&i<0)pickables.push(object);
        if(!group.visible&&i>=0)pickables.splice(i,1);
      }
    }
    for(const [key,button] of Object.entries(signs))button.material.color.setHex(key===mode?0xffe291:0xffffff);
    guide.visible=false;
    guide.material.map=guideMaps[mode]??=plaqueTexture(T,usage[mode],5,.52,mode,4);
    guide.material.needsUpdate=true;
    badge.textContent=mode==='basket'?'🏀  GOAL!':'⚽  GOAL!';
  },draw(b,dt,guideSeen){
    guide.visible=!guideSeen;guide.position.set(b.x,ground+b.y+.88,b.z);
    ball.position.set(b.x,ground+b.y+.032,b.z);ball.rotation.z-=b.vx*dt/radius;ball.rotation.x+=b.vz*dt/radius;
    shadow.position.set(b.x,ground+.042,b.z);shadow.scale.setScalar(Math.max(.4,1-b.y*.07));
  }};
}
