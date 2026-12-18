import * as THREE from './three.module.min.js';
import {lobbyHeight,seats, floorAt, supportAt, sanitize, makeAuditorium, ledges, danceNames, reactionDuration, onSummit} from './auditorium.js';
import {lobbyPlaque} from './lobby-signs.js';
import {mountBoardSlides} from './board-slides.js';
import {mountStageSpeakers} from './stage-speakers.js';
import {mountWallNotices} from './wall-displays.js';
import {mountSceneControls} from './scene-controls.js';
import {createOfficeAvatar, bindOfficePreview} from './office-avatar.js';
import {pose, summitPose, prayerTimer, createPrayerLight} from './avatar-motion.js';
import {finishChapel,roundedPanel,clayLandscape,addGardenWindows} from './chapel-finish.js';
import {clayShade,addClayDecor} from './clay-chapel.js';
let clayTick=0;
import {centreZ} from './auditorium.js';
import {installSchoolyard} from './schoolyard.js';
import {installSocial} from './scene-social.js';
import {mountHamkkeProps} from './prop-assets.js?v=5';
const presenterX = -13;
const screenCentreY = 10.4;
const screenWidth = 17.6;
const screenHeight = screenWidth * 9 / 16;
let chapelFinish=null;
let animateSpeakers;
window.hallSceneMotion={sanitize,seats,floorAt};
const styles=document.createElement('link');
styles.rel='stylesheet';styles.href=new URL('./scene-controls.css',import.meta.url);document.head.append(styles);
const bridge=window.hallBridge, mount=document.getElementById('world');
const mobileControls = matchMedia("(pointer: coarse), (max-width: 700px)");
let renderer,scene,camera,started=false,mode=mobileControls.matches ? 1 : 0,previous=0,lastSent=0,videoMap,screenMesh;
let lapDesk,lapScreen,lapBase,lapFrame,previewMonitor,boothPreview,assetMonitor;
const deskState={},sourceKeys=new Map(),armKeys=new Map(),displaySources=new Map(),gestures=[],laptopKeys=[];
function displayElement(surface,element){
  if(!surface||displaySources.get(surface)?.element===element)return;
  const last=displaySources.get(surface);last?.texture.dispose();displaySources.delete(surface);
  let texture;
  if(element instanceof HTMLVideoElement)texture=new THREE.VideoTexture(element);
  else if(element instanceof HTMLCanvasElement)texture=new THREE.CanvasTexture(element);
  else if(element instanceof HTMLImageElement){texture=new THREE.Texture(element);texture.needsUpdate=true}
  if(texture){texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;displaySources.set(surface,{element,texture});}
  surface.material.map=texture||null;surface.material.color.setHex(texture?0xffffff:0x17352c);surface.material.needsUpdate=true;
}
function deskSync(){
  displayElement(assetMonitor,deskState.assetElement);
  displayElement(boothPreview,deskState.standbyElement||deskState.previewElement);
  displayElement(previewMonitor,deskState.previewElement);
  displayElement(lapScreen,deskState.laptopElement||document.getElementById('video'));
  if(lapFrame)lapFrame.material.color.setHex(deskState.laptopOnAir?0xaeed74:0x343b40);
  for(const [kind,mesh] of sourceKeys)mesh.material.color.setHex(deskState.selected===kind?0xb8ed8f:0xffffff);
  for(const [kind,mesh] of armKeys)mesh.material.color.setHex(deskState.armed===kind?0xffc98a:0xffffff);
}
window.addEventListener('hall-desk-state',e=>{Object.assign(deskState,e.detail);deskSync()});
function runDesk(action){window.dispatchEvent(new CustomEvent('hall-desk-action',{detail:{action}}))}
function showReaction(id,emoji){
  const person=people.get(id);if(!person)return;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='88px sans-serif';ctx.fillText(emoji,64,70);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sprite.scale.setScalar(.76);scene.add(sprite);gestures.push({sprite,person,start:performance.now()});
}
function paintGestures(time){
  for(let i=gestures.length-1;i>=0;i--){
    const {sprite,person,start}=gestures[i],age=(time-start)/1600;
    if(age>=1||!people.has(person.id)){scene.remove(sprite);sprite.material.map.dispose();sprite.material.dispose();gestures.splice(i,1);continue}
    sprite.position.copy(person.group.position);sprite.position.y+=(person.target.sit?1.98:2.35)+age*1.35;
    sprite.material.opacity=Math.min(1,3*(1-age));
  }
}
const people=new Map(), pickables=[], keys=new Set(),confidenceScreens=[];
if (mode) document.getElementById("viewBtn").textContent = "눈높이로 보기";
let yaw=0,pitch=.30,drag=null,watchFov=null;
let localTarget={x:0,z:13,sit:false}, ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
const motion={action:'idle',since:0,partner:'',warp:0,y:0,seq:0};
let verticalSpeed=0, airborne=false, cameraPreset=null, paintLights=null, sceneNote=null;
function tell(text){if(sceneNote)sceneNote(text);bridge.toast(text);}
const stick = {x: 0, y: 0, pointer: null};
const pad = document.getElementById('joystick');
const knob = pad.firstElementChild;
const hint = document.getElementById('movementHint');
try { hint.hidden = localStorage.getItem('chapel-joystick-used') === '1'; } catch {}
function steer(event) {
  if (event.pointerId !== stick.pointer) return;
  const bounds = pad.getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  const radius = (bounds.width - knob.offsetWidth) / 2;
  const scale = Math.max(radius, Math.hypot(x, y), 1);
  stick.x = x / scale;
  stick.y = y / scale;
  knob.style.transform = `translate(${stick.x * radius}px, ${stick.y * radius}px)`;
}
function releaseStick(event) {
  if (event?.pointerId != null && event.pointerId !== stick.pointer) return;
  if (stick.pointer === null) return;
  stick.pointer = null;
  stick.x = stick.y = 0;
  knob.style.transform = '';
  if (started && !bridge.state().ended) transmit();
}
pad.addEventListener('pointerdown', event => {
  if (stick.pointer !== null || event.button !== 0) return;
  stick.pointer = event.pointerId;
  pad.setPointerCapture(event.pointerId);
  hint.hidden = true;
  try { localStorage.setItem('chapel-joystick-used','1'); } catch {}
  steer(event);
});
pad.addEventListener('pointermove', steer);
for (const type of ['pointerup','pointercancel','lostpointercapture']) pad.addEventListener(type, releaseStick);
window.addEventListener('blur', releaseStick);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseStick(); });
const toolsButton = document.getElementById('mobileTools');
toolsButton.onclick = () => {
  const open = mount.parentElement.classList.toggle('toolsOpen');
  toolsButton.setAttribute('aria-expanded', String(open));
  toolsButton.textContent = open ? '도구 닫기' : '예배실 도구';
};
const palette=[0x558b77,0xd3a365,0x9f89b9,0x779dba,0xc58176,0x8e9a59];
function mat(color,roughness=.8){return new THREE.MeshStandardMaterial({color,roughness})}
function box(w,h,d,x,y,z,material,parent=scene){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function sphere(r,x,y,z,material,parent=scene){const m=new THREE.Mesh(new THREE.SphereGeometry(r,18,12),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}
function cylinder(r1,r2,h,x,y,z,material,parent=scene){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,20),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}
function label(text,w=4,h=.55,color='#345840',bg=null){const c=document.createElement('canvas');c.width=768;c.height=128;const ctx=c.getContext('2d');if(bg){ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(0,0,768,128,32);ctx.fill()}ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 64px "Noto Sans KR",sans-serif';ctx.fillStyle=color;ctx.fillText(text,384,67,730);const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));return m}
function plant(x,z){const pot=mat(0xb3a088),leaf=mat(0x477254);cylinder(.32,.24,.55,x,.3,z,pot);for(let i=0;i<7;i++){const a=i*2.4;sphere(.32,x+Math.cos(a)*.28,.83+i*.09,z+Math.sin(a)*.22,leaf)}}
function setup(){scene=new THREE.Scene();scene.background=new THREE.Color(0xf2dbdb);scene.fog=new THREE.Fog(0xf2dbdb,58,110);camera=new THREE.PerspectiveCamera(76,1,.06,130);camera.position.set(17,18,23);camera.lookAt(0,0,1);renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;mount.append(renderer.domElement);chapelFinish=finishChapel({THREE,scene,renderer,box,mat,seats,floorAt,centreZ,skipChairRows:[0,1]});renderer.domElement.setAttribute('aria-label','3D 예배당: 바닥을 클릭해 이동, 낮은 단의 자리를 클릭해 앉기');renderer.domElement.tabIndex=0;
const houseFill=new THREE.HemisphereLight(0xfff6e7,0xb09cab,.85);scene.add(houseFill);const houseLights=[],stageLights=[];const sun=new THREE.DirectionalLight(0xffeccb,1.4);sun.position.set(-10,18,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18});sun.shadow.normalBias=.035;scene.add(sun);
const ceilingLight=new THREE.MeshBasicMaterial({color:0xfff2d2});
const stageLamp=new THREE.MeshBasicMaterial({color:0xffdea5});
const rig=mat(0x373938);
box(27,.16,.18,0,20.9,-10.5,rig);
for(const x of [-10,0,10]){
  const spot=new THREE.SpotLight(0xffdbaf,780,36,.50,.72,2);
  spot.position.set(x,20.6,-10.5);spot.target.position.set(x*.78,.2,-15.2);
  scene.add(spot,spot.target);stageLights.push(spot);
  const fixture=cylinder(.24,.31,.62,x,20.55,-10.5,rig);
  fixture.rotation.x=.28;
  const lens=cylinder(.23,.23,.025,x,20.25,-10.58,stageLamp);lens.rotation.x=.28;
}
for(const z of [0,12,36]){
  box(25.8,.28,1.3,0,21.56,z,mat(0xf1c5bd));
  for(const x of [-9,0,9]){
    box(6.8,.045,.12,x,21.38,z+.38,ceilingLight);
    const light=new THREE.PointLight(0xffe3b8,32,22,2);light.position.set(x,9.8,z);scene.add(light);houseLights.push([light,38]);
  }
}
const wall=chapelFinish.stone,darkWood=mat(0x3e3027),trim=mat(0xacaa98);
box(34,.3,68,0,-.65,15,mat(0xb0bda8));const ground=box(32,.25,66,0,-.125,15,chapelFinish.marble);ground.userData.floor=true;pickables.push(ground);box(32.4,.25,66.4,0,-.45,15,darkWood);

const dais=box(32,.12,5,0,.06,-15.5,chapelFinish.stageMarble);
const stageStep=box(32,.06,.6,0,.03,-12.7,chapelFinish.stepMarble);
for(const deck of [dais,stageStep]){deck.userData.floor=true;pickables.push(deck)}
box(32,22,.35,0,10.9,-18.1,wall);box(.3,22,66,-16,10.9,15,wall);box(.3,22,66,16,10.9,15,wall);box(32,22,.3,0,10.9,48,wall);box(32.3,.2,66.4,0,22,15,mat(0xf4bfd1));
const cross=new THREE.Group();scene.add(cross);
const crossMaterial=mat(0xb29865);
box(.22,6.4,.14,-12,9.2,-17.7,crossMaterial,cross);
box(2.9,.24,.14,-12,10.55,-17.7,crossMaterial,cross);
for(const side of [-1,1])for(const z of [-12,-3,6,15]){const glow=new THREE.PointLight(0xbdcfb8,5,7,2);glow.position.set(side*14.9,4.5,z);scene.add(glow);houseLights.push([glow,5])}

const stageRim=new THREE.MeshBasicMaterial({color:0xffce83});box(31.7,.035,.045,0,.09,-12.98,stageRim);
function adjustLights(){
  const settings=window.hallAtmosphere.state(),house=settings.house/100,stage=settings.stage/100;
  cross.visible=settings.cross;
  houseFill.intensity=.16+house*1.05;sun.intensity=.12+house*1.2;
  for(const [light,peak] of houseLights)light.intensity=peak*house;
  for(const light of stageLights)light.intensity=1100*stage;
  ceilingLight.color.setHex(0xfff2d2).multiplyScalar(.09+.91*house);
  stageLamp.color.setHex(0xffdea5).multiplyScalar(.06+.94*stage);
  stageRim.color.setHex(0xffce83).multiplyScalar(.06+.94*stage);
}
adjustLights();window.addEventListener('hall-atmosphere',adjustLights);
// The layered pink surround sits behind the active screen.
for(const [margin,depth,z,color] of [[1.72,.12,-17.87,0xe4ada9],[1.12,.12,-17.76,0xffdfb3],[.48,.1,-17.66,0x705773]]) {
  const frame=new THREE.Mesh(roundedPanel(THREE,screenWidth+margin,screenHeight+margin,depth,.4),mat(color));
  frame.position.set(0,screenCentreY,z);scene.add(frame);
}
const idleScreen=clayLandscape(THREE);
screenMesh=box(screenWidth,screenHeight,.05,0,screenCentreY,-17.53,idleScreen);
screenMesh.userData.idle=idleScreen;
pickables.push(screenMesh);
animateSpeakers=mountStageSpeakers(THREE,scene,pickables);
const welcome=label('함께하장',5.8,1.35,'#49374f');
welcome.position.set(0,screenCentreY,-17.47);scene.add(welcome);
screenMesh.userData.welcome=[welcome];
for(const radius of [3.4,4.25,5.1]){
  const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.074,8,80),ceilingLight);
  ring.rotation.x=Math.PI/2;ring.position.set(0,16.9,-3.8);scene.add(ring);
}
const brand=label('HAMKKEHAJANG',4,.5,'#6b785e');brand.position.set(0,21.35,-17.7);scene.add(brand);
addGardenWindows(THREE,scene);
addClayDecor(THREE,scene);
makeAuditorium(THREE,scene,box,mat,pickables,label,{floor:chapelFinish.lobbyMarble,runner:chapelFinish.runner,seat:chapelFinish.seatMark});
// 함께하장 2.0 고퀄 3D 소품(강단·무대 조명·앞줄 의자) — GLB 로드가 끝나는 대로 배치
mountHamkkeProps({scene,seats,floorAt,centreZ,mat,isMobile:mobileControls.matches}).catch(err=>console.warn('함께하장 2.0 소품을 불러오지 못했어요',err));
buildRearLobby();
mountWallNotices(THREE,scene,pickables,window.wallNotices);
paintLights=createPrayerLight(scene);
buildControlDesks();
lapDesk=new THREE.Group();scene.add(lapDesk);lapDesk.visible=false;
lapBase=box(.70,.035,.42,0,0,0,mat(0x656c72),lapDesk);
{const kc=document.createElement('canvas');kc.width=1024;kc.height=354;const kg=kc.getContext('2d');kg.fillStyle='#23292e';kg.fillRect(0,0,1024,354);
  const rows=[[14,1],[14,1],[13,1.08],[12,1.17]];let y=14;
  for(const [n,w] of rows){const kw=(1024-28-(n-1)*8)/n;for(let i=0;i<n;i++){const x=14+i*(kw+8);kg.fillStyle='#d9dde0';kg.beginPath();kg.roundRect(x,y,kw,62,9);kg.fill();kg.fillStyle='#b9bfc4';kg.fillRect(x+4,y+54,kw-8,6)}y+=70}
  kg.fillStyle='#d9dde0';kg.beginPath();kg.roundRect(260,y,504,48,9);kg.fill();
  const keyTexture=new THREE.CanvasTexture(kc);keyTexture.colorSpace=THREE.SRGBColorSpace;
  box(.6,.012,.13,0,.022,-.118,new THREE.MeshStandardMaterial({map:keyTexture,roughness:.6}),lapDesk);}
const keyboard=[['스크린','program'],['내 화면','slides'],['비디오','camera'],['이미지','image'],['화면+비디오','combo'],['공유','share']];
for(const [index,[title,action]] of keyboard.entries()){
  const key=label(title,.19,.072,'#fff3da',action==='share'?'#365942':'#253b36');
  key.rotation.x=-Math.PI/2;
  key.position.set((index%3-1)*.212,.032,.006+Math.floor(index/3)*.082);
  key.userData.laptopAction=action;laptopKeys.push(key);lapDesk.add(key);
}
const lid=lapFrame=box(.71,.43,.035,0,.22,-.20,mat(0x343b40),lapDesk);
lapScreen=new THREE.Mesh(new THREE.PlaneGeometry(.66,.37),new THREE.MeshBasicMaterial({color:0x235749}));
lapScreen.position.z=.021;lid.add(lapScreen);deskSync();
const seatHint=document.createElement('output');
seatHint.style.cssText='position:fixed;z-index:25;pointer-events:none;padding:6px 12px;background:#294744;color:white;border-radius:16px;font-size:14px';
seatHint.hidden=true;mount.append(seatHint);
function hoverSeat(e){
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  ray.setFromCamera(pointer,camera);
  const target=ray.intersectObjects(pickables,false)[0]?.object.userData;
  let hint='';
  if(target?.seat)hint=String(target.seat.index+1).padStart(2,'0')+'번 앉기';
  else if(target?.passage)hint=(people.get(bridge.state().id)?.group.position.z??localTarget.z)>=17.35?'객석 좌석 선택':'로비로 나가기';
  else if(target?.verseCard)hint='오늘의 말씀 카드 뽑기';
  else if(target?.guestbook)hint='우리들의 칠판 열기';
  else if(target?.feedback)hint='개발자에게 의견 남기기';
  else if(target?.wallNotice)hint='공지 크게 보기';
  seatHint.hidden=!hint||!!drag?.moved;
  if(!seatHint.hidden){
    seatHint.textContent=hint;
    seatHint.style.left=Math.max(4,Math.min(innerWidth-seatHint.offsetWidth-6,e.clientX+8))+'px';
    seatHint.style.top=Math.max(4,e.clientY-seatHint.offsetHeight-7)+'px';
  }
}
renderer.domElement.addEventListener('pointermove',hoverSeat);
renderer.domElement.addEventListener('pointerdown',hoverSeat);
for(const name of ['pointerleave','pointercancel','pointerup'])renderer.domElement.addEventListener(name,()=>seatHint.hidden=true);
renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={start:performance.now(),id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};renderer.domElement.setPointerCapture(e.pointerId);renderer.domElement.focus({preventScroll:true})});
renderer.domElement.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved){if(cameraPreset||watchFov!==null)resetCamera();yaw-=(e.clientX-drag.lastX)*.004;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-drag.lastY)*.004,-1.50,1.28)}drag.lastX=e.clientX;drag.lastY=e.clientY});
renderer.domElement.addEventListener('pointerup',e=>{if(e.button!==0)return;if(drag&&!drag.moved)point(e,performance.now()-drag.start);drag=null});renderer.domElement.addEventListener('pointercancel',()=>drag=null);
renderer.domElement.addEventListener('contextmenu',e=>{e.preventDefault();if(e.pointerType!=='touch')schoolyard.trap()});
renderer.domElement.addEventListener('keydown',e=>{if(e.key==='ArrowRight'&&!e.repeat&&schoolyard.trap()){e.preventDefault();return}if(e.code==='Space'){e.preventDefault();if(!e.repeat)jump();return}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','W','A','S','D'].includes(e.key)){keys.add(e.key.toLowerCase());e.preventDefault()}});renderer.domElement.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));renderer.domElement.addEventListener('blur',()=>keys.clear());window.addEventListener('blur',()=>keys.clear());new ResizeObserver(resize).observe(mount);resize();document.getElementById('worldLoading').classList.add('hidden');requestAnimationFrame(animate)}
function resize(){if(!renderer)return;const w=mount.clientWidth,h=mount.clientHeight;if(w<2||h<2)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();setView()}
function setView(){if(!camera)return;camera.fov=watchFov||(camera.aspect<.8?76:50);camera.updateProjectionMatrix();updateCamera(1)}
const summitTimes=new Map();
let summitReached=false;
function queueVictory(id){summitTimes.set(id,performance.now())}
function updateCamera() {
  const mine=people.get(bridge.state().id), pos=mine?.group.position||new THREE.Vector3(localTarget.x,motion.y,localTarget.z);
  const rear=document.getElementById('presenterRearControls');
  if(rear){const hide=cameraPreset!=='best'||mine?.role!=='presenter';if(rear.hidden!==hide)rear.hidden=hide}
  const first=mode===0 && !cameraPreset;
  if(mine){
    mine.group.visible=cameraPreset!=='presenter';
    mine.tag.visible=!first;
    mine.ring.visible=!first;
    if(mine.timer)mine.timer.visible=!first && ['prayer','earnest'].includes(mine.target.scene?.action);
    for(const mesh of mine.head)mesh.visible=!first;
    mine.extras.visible=!first;
    if(first)mine.body.rotation.y=-yaw;
  }
  if(cameraPreset==='best'){
    frameAuditorium(camera);return;
  }
  if(cameraPreset==='screen'){frameScreen(camera);return;}
  if(cameraPreset==='presenter'){
    // Look toward the display face from above the speaker's shoulder.
    camera.position.set(presenterX,1.88,-16.82);
    camera.lookAt(presenterX,1.25,-14.85);
    const halfHeight=Math.max(.80,2.24/camera.aspect);
    const fov=THREE.MathUtils.radToDeg(2*Math.atan(halfHeight/2.05));
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    return;
  }
  const eye=new THREE.Vector3(pos.x,pos.y+(mine?.target.sit?1.38:1.62),pos.z);
  const dir=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  if(first){
    eye.x+=Math.sin(yaw)*.13;eye.z-=Math.cos(yaw)*.13;
    camera.position.copy(eye);camera.lookAt(eye.clone().add(dir));
  }else{
    camera.position.set(THREE.MathUtils.clamp(eye.x-Math.sin(yaw)*3.2,-14.9,14.9),eye.y+1.35,THREE.MathUtils.clamp(eye.z+Math.cos(yaw)*3.2,-17.3,47.5));
    camera.lookAt(eye.x+Math.sin(yaw)*2,eye.y-.55+Math.sin(pitch)*3,eye.z-Math.cos(yaw)*2);
  }
}
bindOfficePreview();
function seed(id){let a=0;for(const c of id)a=((a<<5)-a+c.charCodeAt(0))|0;return Math.abs(a)}
function addPerson(p){
  const s=seed(p.id),group=new THREE.Group(),model=createOfficeAvatar();
  group.add(model.body);
const ring=new THREE.Mesh(new THREE.RingGeometry(.4,.48,36),new THREE.MeshBasicMaterial({color:p.id===bridge.state().id?0xe3b85c:0x94b5a1,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.01;group.add(ring);const tag=label(p.name+(p.id===bridge.state().id?' · 나':''),1.8,.34,'#f6f0df','#1b2828eb');tag.position.y=2.15;group.add(tag);scene.add(group);const pos=bridge.state().positions.get(p.id)||{x:(s%7-3)*.7,z:23.4+(s%3)*.4,sit:false};group.position.set(pos.x,pos.scene?.y??floorAt(pos.x,pos.z),pos.z);const person={...model,id:p.id,group,tag,ring,target:{...pos},name:p.name,role:p.role};
  person.setAppearance(p.appearance);
  people.set(p.id,person);if(p.id===bridge.state().id){localTarget={...pos};Object.assign(motion,pos.scene||{y:floorAt(pos.x,pos.z)});}return person}
function sync(){if(!started)return;const state=bridge.state();const ids=new Set(state.people.map(p=>p.id));for(const p of state.people){if(!people.has(p.id))addPerson(p);else{people.get(p.id).role=p.role;people.get(p.id).setAppearance(p.appearance)}}for(const[id,p]of people)if(!ids.has(id)){scene.remove(p.group);p.group.traverse(obj=>{obj.geometry?.dispose();if(obj.material){obj.material.map?.dispose();obj.material.dispose()}});people.delete(id)}}
const doorwayLane=x=>Math.abs(Math.abs(x)-3.1)<=1.22;
function crossedEntrance(oldX,oldZ,x,z){
  if(oldZ<17.35||z>=17.35)return false;
  const fraction=(17.35-oldZ)/(z-oldZ);
  return doorwayLane(oldX+(x-oldX)*fraction);
}
function openEntranceSeats(){
  keys.clear();stick.x=stick.y=0;
  window.dispatchEvent(new Event('hall-select-seat'));
}
function rearWallBetween(a,b){
  function crossing(axis,value,other,test){
    if((a[axis]<value)===(b[axis]<value))return false;
    const t=(value-a[axis])/(b[axis]-a[axis]);
    return test(a[other]+t*(b[other]-a[other]));
  }
  const booth=x=>x>=-15.8&&x<=-9.22;
  return crossing('z',17.35,'x',x=>!doorwayLane(x))
    ||crossing('z',18.85,'x',booth)||crossing('z',26.45,'x',booth)
    ||crossing('x',-9.3,'z',z=>z>=18.78&&z<=26.53&&(z<=21.25||z>=22.8));
}
function point(e,heldMs){if(bridge.state().ended)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects(lapDesk?.visible?[...laptopKeys,lapScreen,lapBase,...pickables]:pickables,false);if(!hits.length)return;const hit=hits.find(result=>!result.object.userData.disabledSport);if(!hit)return;
  if(schoolyard.click(hit,heldMs,yaw,airborne))return;
  if(hit.object.userData.courtSwitch){if(window.hallBoothOperator||(!bridge.state().tour&&bridge.state().people.find(p=>p.id===bridge.state().id)?.role==='admin'))window.hallCourt.toggle();else tell('방송실 운영자용 버튼이에요.');return}
  if(hit.object===screenMesh){window.dispatchEvent(new Event('hall-full-screen'));return}
  if(hit.object.userData.speaker){window.dispatchEvent(new Event('hall-sound-panel'));return}
  const laptopAction=hit.object.userData.laptopAction;
  if(laptopAction){window.dispatchEvent(new CustomEvent('hall-laptop-key',{detail:laptopAction}));return}
  const action=hit.object.userData.deskAction;
  if(hit.object.userData.guestbook){window.dispatchEvent(new Event('hall-guestbook-open'));return}
  if(action){
    const state=bridge.state();
    const role=state.people.find(p=>p.id===state.id)?.role;
    if(state.tour || (String(action).startsWith('admin-')?role!=='admin':role!=='presenter'))return;
    if(typeof action==='number')window.turnPresenterSlide(action);else runDesk(action);
    return;
  }
  if(hit.object===lapScreen||hit.object===lapBase){window.dispatchEvent(new Event('open-laptop'));return}if(hit.object.userData.viewZone){bestView();return}if(hit.object.userData.verseCard){window.openVerseCard();return}if(hit.object.userData.wallNotice){window.wallNotices.read(hit.object.userData.wallNotice);return}if(hit.object.userData.passage){
    const mine=people.get(bridge.state().id);if(!mine)return;
    const fromLobby=mine.group.position.z>=17.35;
    warp(hit.object.position.x,fromLobby?15.8:19.1);
    yaw=fromLobby?0:Math.PI;pitch=.02;setView();
    if(fromLobby)openEntranceSeats();
    return;
  }if(hit.object.userData.feedback){document.getElementById('feedbackDialog').showModal();return}if(hit.object.userData.seat){takeSeat(hit.object.userData.seat);return;}
  const walker=people.get(bridge.state().id);if(walker&&rearWallBetween(walker.group.position,hit.point)){tell('출입구를 통해 이동해 주세요.');return}
  resetCamera();stopPose();localTarget={x:THREE.MathUtils.clamp(hit.point.x,-14.5,14.5),z:THREE.MathUtils.clamp(hit.point.z,-16.5,46.3),sit:false};
  transmit();renderer.domElement.focus({preventScroll:true});
}
function transmit(){
  motion.seq++;localTarget.scene={...motion};
  const mine=people.get(bridge.state().id);if(mine)mine.target={...localTarget};
  bridge.move(localTarget);
}
function resetCamera(){cameraPreset=null;watchFov=null;setView();}
let nextPerspective=1;
window.addEventListener('hall-toggle-perspective',()=>{
  if(!canPlay())return tell('3D 화면이 연결되면 시야를 바꿀 수 있어요.');
  changeMode(nextPerspective);
});
function changeMode(value){
  mode=value;nextPerspective=1-value;
  const nextLabel=nextPerspective?'내 모습 보기':'눈높이로 보기';
  const shortcut=document.getElementById('cameraPerspective');
  shortcut.title=nextLabel;shortcut.setAttribute('aria-label',nextLabel);
  document.getElementById('viewBtn').textContent=nextLabel;resetCamera();
}
function stopPose(){motion.action='idle';motion.partner='';motion.since=0;}
function moveSelf(){resetCamera();stopPose();transmit();}
function canPlay(){return started&&!bridge.state().ended;}
function act(action,acceptedPartner){
  if(!canPlay()){tell('3D 예배실 연결 후 사용할 수 있어요.');return;}
  const state=bridge.state(),mine=people.get(state.id);if(!mine)return;
  if(action===motion.action){stopPose();transmit();tell('동작을 마쳤어요.');return;}
  let partner='';
  if(action==='shake'){
    const near=[...people.values()].filter(p=>p!==mine && p.group.position.distanceTo(mine.group.position)<2.4)
      .sort((a,b)=>a.group.position.distanceTo(mine.group.position)-b.group.position.distanceTo(mine.group.position))[0];
    if(!near){tell('악수할 분에게 가까이 다가가 주세요.');return;}
    if(acceptedPartner){if(!people.has(acceptedPartner)||people.get(acceptedPartner).group.position.distanceTo(mine.group.position)>=2.5)return;partner=acceptedPartner}
    else{social.request(near.id);return}
  }
  Object.assign(motion,{action,partner,since:Date.now()});
  localTarget={x:mine.group.position.x,z:mine.group.position.z,sit:!!reactionDuration[action]&&!!mine.target.sit};
  if(mode===0 || cameraPreset)changeMode(1);
  transmit();
  if(action==='prayer'||action==='earnest')window.dispatchEvent(new Event('prayer-open'));
  const text=action.startsWith('dance')?danceNames[Number(action.slice(-1))-1]:{wave:'인사',cheer:'응원',prayer:'기도',earnest:'간절한 기도',shake:'악수'}[action];
  if(sceneNote)sceneNote(text+' 중');
}
function jump(){
  if(!canPlay()||airborne)return;
  const mine=people.get(bridge.state().id);if(!mine)return;
  if(cameraPreset)resetCamera();
  stopPose();localTarget.sit=false;airborne=true;verticalSpeed=5.9;transmit();
}
function busySeat(seat){const state=bridge.state();return [...state.positions].some(([id,p])=>id!==state.id&&p.sit&&Math.hypot(p.x-seat.x,p.z-seat.z)<.65);}
function warp(x,z,sit=false){
  const mine=people.get(bridge.state().id);if(!mine)return;
  stopPose();airborne=false;verticalSpeed=0;motion.y=floorAt(x,z);motion.warp++;
  localTarget={x,z,sit};mine.group.position.set(x,motion.y,z);transmit();resetCamera();
}
function takeSeat(seat){
  if(!canPlay())return tell('3D 예배실 연결 후 사용할 수 있어요.');
  if(busySeat(seat))return tell('다른 분이 앉아 있어요. 빈 번호를 골라 주세요.');
  // Admins and presenters can drop into the audience too: leave their fixed booth/podium camera.
  cameraPreset=null;
  warp(seat.x,seat.z,true);yaw=Math.atan2(-seat.x,seat.z+17.6);pitch=.065;setView();
  tell((seat.row+1)+'단 '+seat.number+'번에 앉았어요.');
  return true;
}
// The marked filming area is on the auditorium side of both lobby doors.
function frameAuditorium(view){
  view.position.set(0,9.5,10);
  view.lookAt(0,6.9,-17.6);
  const halfHeight = Math.max(9.3, 16.6 / view.aspect);
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight / 27.6));
  if (view.fov !== fov) {
    view.fov = fov;
    view.updateProjectionMatrix();
  }
}
function frameScreen(view){
  view.position.set(0,6.2,14);
  view.lookAt(0,screenCentreY,-17.6);
  view.updateMatrixWorld();
  let halfTangent=0;
  for(const x of [-screenWidth/2,screenWidth/2])for(const y of [screenCentreY-screenHeight/2,screenCentreY+screenHeight/2]){
    const corner=view.worldToLocal(new THREE.Vector3(x,y,-17.6));
    halfTangent=Math.max(halfTangent,Math.abs(corner.y/corner.z),Math.abs(corner.x/corner.z)/view.aspect);
  }
  view.fov=THREE.MathUtils.radToDeg(2*Math.atan(halfTangent*1.09));view.updateProjectionMatrix();
}
function bestView(){if(!canPlay())return tell('3D 예배실 연결 후 사용할 수 있어요.');cameraPreset='best';setView();tell('객석 위쪽 계단에서 강단을 내려다보는 시야예요.');}
function integrateHeight(mine,dt){
  const {x,z}=mine.group.position;
  const support=supportAt(x,z,motion.y);
  if(motion.y<=lobbyHeight+.05)summitReached=false;
  if(!airborne && support < motion.y-.03){airborne=true;verticalSpeed=0;}
  if(!airborne){motion.y=support;return;}
  verticalSpeed-=13*dt;
  const next=motion.y+verticalSpeed*dt;
  if(verticalSpeed<0 && next<=support){
    verticalSpeed=0;airborne=false;motion.y=support;
    const success=!summitReached&&onSummit(x,support,z);
    if(success)localTarget={x,z,sit:false};
    transmit();
    if(success){summitReached=true;social.summit()}

  }else motion.y=Math.max(next,support);
}
function animate(t){
  requestAnimationFrame(animate);
  if(document.getElementById('room').classList.contains('hidden'))return;

  const dt=Math.min((t-previous)/1000||.016,.05);previous=t;
  if(t-clayTick>2000){clayTick=t;clayShade(THREE,scene)}
  updateRoleSeatBar();
  schoolyard.frame(dt);
  const state=bridge.state(),mine=people.get(state.id);
  const dx=stick.x+Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
  const dz=stick.y+Number(keys.has('arrowdown')||keys.has('s'))-Number(keys.has('arrowup')||keys.has('w'));
  if(mine && !state.ended && (dx||dz)){
    if(cameraPreset || watchFov!==null)resetCamera();
    stopPose();const speed=3.8*dt/Math.max(1,Math.hypot(dx,dz));
    // On interrupting a clicked destination, manual walking begins at the visible avatar.
    const anchor=mine.group.position;
    localTarget={x:THREE.MathUtils.clamp(anchor.x+(Math.cos(yaw)*dx-Math.sin(yaw)*dz)*speed,-14.5,14.5),
      z:THREE.MathUtils.clamp(anchor.z+(Math.sin(yaw)*dx+Math.cos(yaw)*dz)*speed,-16.5,46.3),sit:false};
    if(rearWallBetween(anchor,localTarget)){localTarget.x=anchor.x;localTarget.z=anchor.z}
    mine.target={...localTarget,scene:{...motion}};
  }
  for(const [id,start] of summitTimes)if(t-start>=3800)summitTimes.delete(id);
  const now=Date.now();
  const handshakes=new Map();
  for(const q of people.values()){const gesture=q.target.scene;if(gesture?.action==='shake' && now-gesture.since<3000)handshakes.set(gesture.partner,q);}
  if(reactionDuration[motion.action] && now-motion.since>=reactionDuration[motion.action]){stopPose();transmit();if(sceneNote)sceneNote('')}
  if(motion.action==='shake' && now-motion.since>=3000){stopPose();transmit();}
  for(const p of people.values()){
    const pos=p.group.position;
    const vx=p.target.x-pos.x,vz=p.target.z-pos.z,dist=Math.hypot(vx,vz);
    const walk=dist>.002;
    if(walk){
      const alpha=Math.min(1,4*dt/dist);
      const oldX=pos.x,oldZ=pos.z;
      pos.x+=vx*alpha;pos.z+=vz*alpha;p.body.rotation.y=Math.atan2(-vx,-vz);
      if(p===mine&&!state.ended&&crossedEntrance(oldX,oldZ,pos.x,pos.z)){
        localTarget={x:pos.x,z:pos.z,sit:false};
        transmit();openEntranceSeats();
      }
    }
    if(p===mine){
      integrateHeight(p,dt);pos.y=motion.y;
      p.target.scene={...motion};
      if(!state.ended && (walk||airborne) && t-lastSent>96){transmit();lastSent=t;}
    }else{
      const dest=walk?Math.max(floorAt(pos.x,pos.z),p.target.scene?.y||0):(p.target.scene?.y??floorAt(pos.x,pos.z));
      pos.y=THREE.MathUtils.lerp(pos.y,dest,Math.min(1,dt*18));
    }
    const otherGuest=handshakes.get(p.id);
    const receiveShake=otherGuest?.group.position.distanceTo(pos)<2.5?otherGuest:null;
    const partner=p.target.scene?.action==='shake'?people.get(p.target.scene.partner):receiveShake;
    if(partner){const other=partner.group.position;p.body.rotation.y=Math.atan2(pos.x-other.x,pos.z-other.z);}
    else if(p.target.sit)p.body.rotation.y=Math.atan2(pos.x,pos.z+17.6);
    const seconds=pose(p,t,walk,!!receiveShake);prayerTimer(p,seconds,label,camera);
    if(summitTimes.has(p.id))summitPose(p,(t-summitTimes.get(p.id))/1000);
    p.tag.position.y=p.target.sit?1.82:2.15;p.tag.quaternion.copy(camera.quaternion);
  }
  const seated=!!(mine?.target.sit&&mine.role==='viewer'&&!state.tour&&!state.ended);
  if(lapDesk.visible!==seated){lapDesk.visible=seated;window.dispatchEvent(new CustomEvent('seat-laptop',{detail:seated}))}
  if(seated){
    const angle=mine.body.rotation.y,pos=mine.group.position;
    // In first person the laptop floats just past the knees and tilts toward the eyes,
    // so the screen and its buttons sit in the lower part of the view without looking down.
    const firstPerson=mode===0&&!cameraPreset,reach=firstPerson?1.0:.39,lift=firstPerson?1.24:.59;
    lapDesk.rotation.set(firstPerson?.62:0,angle,0,'YXZ');lapDesk.scale.setScalar(firstPerson?.7:1);
    lapDesk.position.set(pos.x-reach*Math.sin(angle),pos.y+lift,pos.z-reach*Math.cos(angle));
  }
  animateSpeakers(window.hallSoundLevel?.(),dt,t);
  paintGestures(t);
  for(const {texture,element} of displaySources.values())if(element instanceof HTMLCanvasElement)texture.needsUpdate=true;
  paintLights(people,t);
const v=document.getElementById('video');if(v.srcObject&&v.readyState>=2){if(!videoMap){videoMap=new THREE.VideoTexture(v);videoMap.minFilter=THREE.LinearFilter;videoMap.magFilter=THREE.LinearFilter;videoMap.colorSpace=THREE.SRGBColorSpace;screenMesh.material=new THREE.MeshBasicMaterial({map:videoMap});for(const monitor of confidenceScreens){monitor.material.dispose();monitor.material=new THREE.MeshBasicMaterial({map:videoMap})}screenMesh.userData.welcome.forEach(m=>m.visible=false)}}else if(videoMap){videoMap.dispose();videoMap=null;screenMesh.material.dispose();screenMesh.material=screenMesh.userData.idle;for(const monitor of confidenceScreens){monitor.material.dispose();monitor.material=new THREE.MeshBasicMaterial({color:0x142b21})}screenMesh.userData.welcome.forEach(m=>m.visible=true)}updateCamera(dt);renderer.render(scene,camera);paintRecordingView(t)}
function start(){if(started){sync();resize();return}try{setup();started=true;sync()}catch(e){document.getElementById('worldLoading').textContent='3D 화면을 표시할 수 없어요. 다른 브라우저에서 열어 주세요. 영상 통화와 채팅은 계속 사용할 수 있어요.';console.error(e)}}
window.addEventListener('hall-enter',()=>{const booth=new URLSearchParams(location.search).get('seat')==='booth';cameraPreset=booth?null:'best';start();if(started&&booth)warp(-11.5,22.1,true)});
window.addEventListener('hall-roster',()=>queueMicrotask(sync));
window.addEventListener('hall-return-seat',({detail:p})=>{
  stopPose();airborne=false;verticalSpeed=0;keys.clear();stick.x=stick.y=0;
  Object.assign(motion,p.scene);localTarget={...p};cameraPreset=null;
  const mine=people.get(p.id);
  if(mine){mine.target={...p};mine.group.position.set(p.x,motion.y,p.z)}
  yaw=Math.atan2(-p.x,p.z+17.6);pitch=.065;if(camera)setView();
});
window.addEventListener('hall-move',e=>{
  const next=e.detail,p=people.get(next.id);if(!p)return;
  if(next.id===bridge.state().id){
    // Late position echoes cannot interrupt a local gesture. A rejected seat returns the occupied client's previous position.
    const rejectedSeat=localTarget.sit && Math.hypot(next.x-localTarget.x,next.z-localTarget.z)>.65 && busySeat(localTarget);
    if(!rejectedSeat)return;
    localTarget={...next};Object.assign(motion,next.scene||{action:'idle',partner:'',y:floorAt(next.x,next.z)});
    p.group.position.set(next.x,motion.y,next.z);
  }else if(next.scene && next.scene.warp!==(p.target.scene?.warp||0)){
    p.group.position.set(next.x,next.scene.y,next.z);
  }
  p.target={...next};
});
document.getElementById('viewBtn').onclick=()=>changeMode(1-mode);
document.getElementById('frontBtn').onclick=bestView;
window.addEventListener('prayer-start',()=>{if(!['prayer','earnest'].includes(motion.action))act('prayer')});
document.getElementById('rearBtn').onclick=()=>{yaw=Math.PI;pitch=.015;resetCamera();};
document.getElementById('standBtn').onclick=()=>{localTarget={...localTarget,sit:false};moveSelf();};
window.addEventListener('hall-program',()=>{const self=people.get(bridge.state().id);if(self?.role==='viewer'||bridge.state().tour)document.getElementById('watchPlace').textContent='잘 보이는 시야';});

window.addEventListener('hall-appearance',()=>sync());

function goHall(kind){
  if(!started)start();if(!started)return;
  sync();const mine=people.get(bridge.state().id);if(!mine)return;
  if(kind==='presenter'){
    warp(presenterX,-16.25);mine.role='presenter';cameraPreset='presenter';watchFov=63;setView();
  }else if(kind==='admin'){
    warp(-12.4,22.1,true);mine.role='admin';yaw=0;pitch=.12;watchFov=66;setView();
  }else {cameraPreset='screen';setView();tell('전면 스크린을 크게 봅니다.');}
}
window.addEventListener('hall-go',e=>goHall(e.detail.kind));
function confidenceMonitor(x,y,z,w,h,rotation,title,program=true){const frame=box(w+.14,h+.14,.12,x,y,z,mat(0x202a25));const screen=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:0x142b21}));screen.position.set(x,y,z+(rotation===0?.075:-.075));screen.rotation.y=rotation;scene.add(screen);if(program)confidenceScreens.push(screen);const name=label(title,w,.24,'#d8d0b3','#16291f');name.position.set(x,y+h/2+.25,z+(rotation===0?.08:-.08));name.rotation.y=rotation;scene.add(name);return [frame,screen,name]}
function buildRearLobby(){
  const timber=mat(0x564638),brass=mat(0xcaa56f),base=lobbyHeight;
  const glass=new THREE.MeshStandardMaterial({color:0x9acbc0,transparent:true,opacity:.20,roughness:.16,depthWrite:false});
  function sign(text,x,y,z,w,rotation=0,style='door',height=.52){
    const tag=lobbyPlaque(THREE,text,w,height,style,Math.min(8,renderer.capabilities.getMaxAnisotropy()));
    tag.position.set(x,base+y,z);tag.rotation.y=rotation;scene.add(tag);return tag;
  }
  // Open passages on both sides of a glazed rear divider.
  for(const [x,width] of [[-10.25,11.5],[0,3.4],[10.25,11.5]]){
    box(width,.74,.15,x,base+.37,17.35,timber);box(width,1.76,.08,x,base+1.62,17.35,glass);
    box(width,.09,.17,x,base+2.55,17.35,brass);
  }
  for(const x of [-3.1,3.1]){
    for(const edge of [-1.38,1.38])box(.11,2.8,.22,x+edge,base+1.4,17.35,timber);
    box(2.87,.16,.24,x,base+2.74,17.35,timber);
    // The open leaf rests perpendicular to the divider.
    box(.075,2.45,1.09,x-1.28,base+1.23,17.92,glass);
    const enter=sign('객석 입구',x,2.57,17.51,2.6),exit=sign('출구 · 로비',x,2.57,17.19,2.6,Math.PI);
    const door=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.5),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
    door.position.set(x,base+1.25,17.35);scene.add(door);
    for(const m of [door,enter,exit]){m.userData.passage=true;pickables.push(m)}
  }
  // Freestanding card cup centered between the lobby doorways.
  const cup=mat(0x376157),rim=mat(0xdab678),paper=[0xffefca,0xf5d7ad,0xd9e6d6];
  const holderParts=[box(1.16,.78,.58,0,base+.39,17.98,cup),box(1.23,.08,.64,0,base+.80,17.98,rim)];
  for(let i=0;i<5;i++){
    const card=box(.25,.52,.035,(i-2)*.20,base+1.00+(i%2)*.08,17.96+(i%2)*.06,mat(paper[i%3]));
    card.rotation.z=-(i-2)*.13;holderParts.push(card);
  }
  holderParts.push(sign('오늘의 말씀 카드',0,1.62,18.03,2.55,0,'book',.50),sign('뽑기',0,.45,18.31,1.05,0,'book',.34));
  for(const part of holderParts){part.userData.verseCard=true;pickables.push(part)}
  const viewingMat=box(5,.016,2,0,base+.01,14,mat(0x405b54));
  viewingMat.userData.viewZone=true;pickables.push(viewingMat);
  const marker=label('뒤에서 보기',3.7,.5,'#fff3d8');
  marker.rotation.x=-Math.PI/2;marker.position.set(0,base+.025,14);scene.add(marker);
  schoolyard.attach({scene,pickables,label,person:id=>people.get(id)});
  sign('함께하장 로비',2,3.55,47.45,3.8,Math.PI);
  const guestBoard=box(.23,5.48,7.5,15.68,base+3.04,26.25,timber);
  const paperBoard=box(.08,5.18,7.20,15.52,base+3.04,26.25,mat(0x31534a));
  box(.36,.12,7.50,15.48,base+.37,26.25,timber);
  const boardSign=sign('자유게시판',15.46,5.24,26.25,3.1,-Math.PI/2,'board');
  const preview=document.createElement('canvas');preview.width=1440;preview.height=900;
  const previewTexture=new THREE.CanvasTexture(preview);previewTexture.colorSpace=THREE.SRGBColorSpace;
  const latest=new THREE.Mesh(new THREE.PlaneGeometry(7,4.375),new THREE.MeshBasicMaterial({map:previewTexture}));
  latest.position.set(15.45,base+2.78,26.25);latest.rotation.y=-Math.PI/2;scene.add(latest);
  const boardSlides=mountBoardSlides(preview,()=>{previewTexture.needsUpdate=true});
  window.addEventListener('hall-board-slides',({detail})=>{if(Array.isArray(detail?.posts))boardSlides.setPosts(detail.posts)});
  window.dispatchEvent(new Event('hall-board-slides-request'));
  for(const part of [guestBoard,paperBoard,boardSign,latest]){part.userData.guestbook=true;pickables.push(part)}
  // The broadcast booth has a front window toward the stage and an open side entrance.
  box(6.5,1.1,.18,-12.5,base+.55,18.85,timber);box(3.5,1.25,.08,-12.5,base+1.725,18.85,glass);
  for(const x of [-15,-10])box(1.5,1.25,.18,x,base+1.725,18.85,timber);
  box(6.5,.7,.18,-12.5,base+2.7,18.85,timber);
  box(.16,3,3.65,-9.3,base+1.5,24.625,timber);
  box(.16,.65,1.55,-9.3,base+2.725,22.025,timber);
  box(6.6,.18,7.7,-12.5,base+3.12,22.63,timber);
  box(.16,3,2.45,-9.3,base+1.5,20.02,timber);box(6.5,3,.16,-12.5,base+1.5,26.45,timber);
  // The rear wall faces the booth desk. The controls point into the room.
  const switches=[false,true].map(on=>{
    const tag=sign(on?'운동장 게임 끄기':'운동장 게임 켜기',-12.4,1.75,26.34,2.65,Math.PI,'booth',.53);
    tag.userData.courtSwitch=true;pickables.push(tag);return tag;
  });
  function showCourtSwitch(enabled){
    switches.forEach((tag,i)=>{tag.visible=Boolean(i)===enabled;tag.userData.disabledSport=!tag.visible});
  }
  showCourtSwitch(window.hallCourt.enabled);
  window.addEventListener('hall-court-availability',e=>showCourtSwitch(e.detail.enabled));
  sign('방송실 · STAFF',-12.4,2.85,18.72,3,Math.PI,'booth');
  sign('방송실',-9.14,2.65,20.2,1.8,Math.PI/2,'booth');
  const poster=sign('의견 남기기',-9.18,1.62,20.05,1.95,Math.PI/2,'chat',.52);
  poster.userData.feedback=true;pickables.push(poster);
}
function buildControlDesks(){
  const desk=mat(0x3e5140),wood=mat(0x8b704f),h=lobbyHeight;
  box(3.8,.12,1.5,-12.4,h+1.05,20.3,wood);for(const x of [-13.9,-10.9])box(.14,1.05,1.1,x,h+.5,20.3,desk);
  box(1.2,.2,1.1,-12.4,h+.53,22.1,desk);box(1.2,.55,.12,-12.4,h+.9,22.6,desk);cylinder(.12,.18,.75,-12.4,h+1.5,19.7,desk);
  const mark=(parts,action)=>{for(const part of parts){part.userData.deskAction=action;pickables.push(part)}};
  mark(confidenceMonitor(-11.48,h+1.95,19.9,1.65,.93,0,'현재 송출'),'admin-monitor');
  const next=confidenceMonitor(-13.32,h+1.95,19.9,1.65,.93,0,'송출 대기',false);
  boothPreview=next[1];mark(next,'admin-preview');
  const take=lobbyPlaque(THREE,'송출',1.02,.36,'booth',4);
  take.position.set(-12.4,h+1.22,20.76);take.rotation.x=-.84;scene.add(take);mark([take],'admin-take');
  // 송출 대기에 올릴 화면 고르기 (4개 키) — 송출 판을 누르면 전환
  for(const [i,[title,kind]] of [['대기화면','standby'],['강연자','presenter'],['참여자','member'],['카메라','camera']].entries()){
    const k=label(title,.46,.16,'#fff3da','#28433b');
    k.position.set([-13.66,-13.16,-11.64,-11.14][i],h+1.16,20.8);k.rotation.x=-.84;scene.add(k);
    mark([k],'admin-arm-'+kind);armKeys.set(kind,k);
  }
  box(5.8,.10,1.58,presenterX+.22,.85,-15.05,wood);
  for(const x of [presenterX-2.38,presenterX+2.82])box(.14,.70,1.30,x,.47,-15.05,desk);
  // Looking from the stage at the audience, camera-left points toward increasing world X.
  function wing(title,offset,angle,action){
    const group=new THREE.Group();group.position.set(presenterX+offset,1.40,-14.71-Math.abs(offset)*.16);
    group.rotation.y=Math.PI+angle;scene.add(group);
    const frame=box(1.14,.69,.09,0,0,0,mat(0x28342e),group);
    box(.13,.15,.10,0,-.40,0,desk,group);
    const display=new THREE.Mesh(new THREE.PlaneGeometry(1.06,.595),new THREE.MeshBasicMaterial({color:0x1f4238}));
    display.position.z=.051;group.add(display);
    const tag=label(title,1.05,.17,'#fff0d4','#24392c');tag.position.set(0,.44,.05);group.add(tag);
    mark([tag,frame,display],action);return display;
  }
  previewMonitor=wing('송출 대기',1.43,.46,'preview');
  confidenceScreens.push(wing('현재 송출',0,0,'program'));
  assetMonitor=wing('이미지 · 영상 자료',-1.43,-.46,'assets');
  for(const [offset,action,color] of [[1.43,'take-preview',0xe9b073],[0,'program',0xa9d69d],[-1.43,'take-asset',0xe9b073]]){
    const button=cylinder(.105,.113,.048,presenterX+offset,.936,-15.03,mat(color));
    mark([button],action);
  }
  function key(title,x,z,w,action){
    const mesh=label(title,w,.19,'#fff3da','#28433b');
    mesh.position.set(presenterX+x,.916,z);mesh.rotation.set(-Math.PI*.39,Math.PI,0,'YXZ');
    scene.add(mesh);mark([mesh],action);return mesh;
  }
  for(const [i,[title,kind]] of [['카메라','camera'],['PC 화면','slides'],['이미지창','image'],['영상화면','video'],['공유 + 카메라','combo']].entries()){
    sourceKeys.set(kind,key(title+' 송출',(2-i)*.75,-15.25,.68,kind));
  }
  key('◀ 이전',.37,-15.55,.63,-1);key('다음 ▶',-.37,-15.55,.63,1);deskSync();
}

let recordRenderer=null,recordCamera=null,recordLastPaint=0;
function paintRecordingView(t,force=false){
  if(!recordRenderer||(!force&&t-recordLastPaint<50))return;
  recordLastPaint=t;
  const mine=people.get(bridge.state().id),parts=mine?[...mine.head,mine.extras,mine.tag,mine.ring]:[];
  const previous=parts.map(p=>p.visible),localVisible=mine?.group.visible;
  try{
    if(mine)mine.group.visible=true;
    for(const part of parts)part.visible=true;
    for(const p of people.values()){p.tag.quaternion.copy(recordCamera.quaternion);p.timer?.quaternion.copy(recordCamera.quaternion);}
    recordRenderer.render(scene,recordCamera);
  }finally{
    if(mine)mine.group.visible=localVisible;
    parts.forEach((part,i)=>part.visible=previous[i]);
    for(const p of people.values()){p.tag.quaternion.copy(camera.quaternion);p.timer?.quaternion.copy(camera.quaternion);}
  }
}
window.hallRecordingView={start(){const state=bridge.state();if(state.tour||state.ended||state.people.find(p=>p.id===state.id)?.role!=='admin')throw Error('관리자만 녹화할 수 있어요.');if(!started)start();if(!recordRenderer){recordRenderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});recordRenderer.setPixelRatio(1);recordRenderer.setSize(1280,720,false);recordRenderer.outputColorSpace=THREE.SRGBColorSpace;recordRenderer.toneMapping=THREE.ACESFilmicToneMapping;recordRenderer.toneMappingExposure=1.05;recordCamera=new THREE.PerspectiveCamera(52,16/9,.06,130);frameAuditorium(recordCamera);recordLastPaint=0}paintRecordingView(performance.now(),true);return recordRenderer.domElement.captureStream(20)},stop(){recordRenderer?.dispose();recordRenderer?.forceContextLoss();recordRenderer=null;recordCamera=null}};

// Keep the thumb control directly above the chat and meeting controls as they resize.
const stage = mount.parentElement;
const chat = document.querySelector('#room aside');
const dock = document.getElementById('meetingBar');
function positionPad() {
  if (!mobileControls.matches || !stage.clientHeight) return;
  const base = stage.getBoundingClientRect();
  const edges = [chat, dock]
    .filter(el => el.getClientRects().length)
    .map(el => el.getBoundingClientRect().top);
  stage.style.setProperty('--pad-bottom', Math.min(base.height*.48, Math.max(12,base.bottom - Math.min(base.bottom,...edges) + 12)) + 'px');
}
const padLayout = new ResizeObserver(positionPad);
[stage,chat,dock].forEach(el => padLayout.observe(el));

const jumpButton=document.createElement('button');jumpButton.id='sceneJump';jumpButton.type='button';
jumpButton.textContent='점프';jumpButton.onclick=jump;stage.append(jumpButton);
// Seat shortcuts for the admin (broadcast booth) and the presenter (podium):
// pick any audience chair to teleport there, then return to the post with one tap.
const roleSeatBar=document.createElement('div');roleSeatBar.id='roleSeatBar';roleSeatBar.hidden=true;
roleSeatBar.innerHTML='<button type="button" data-seat-open>🪑 객석 자리로</button><button type="button" data-seat-return>↩ 제자리로</button>';
stage.append(roleSeatBar);
roleSeatBar.querySelector('[data-seat-open]').onclick=()=>document.querySelector('#sceneControlsMount [data-sc=seat]')?.click();
roleSeatBar.querySelector('[data-seat-return]').onclick=()=>{const role=people.get(bridge.state().id)?.role;if(role==='admin'||role==='presenter'){goHall(role);tell(role==='admin'?'방송실 자리로 돌아왔어요.':'강단으로 돌아왔어요.')}};
let roleSeatRole='';
function updateRoleSeatBar(){
  const state=bridge.state(),role=state.tour?'':people.get(state.id)?.role||'';
  if(role===roleSeatRole)return;roleSeatRole=role;
  const staff=role==='admin'||role==='presenter';roleSeatBar.hidden=!staff;
  if(staff)roleSeatBar.querySelector('[data-seat-return]').textContent=role==='admin'?'🎛️ 방송실로':'🎤 강단으로';
}
const schoolyard=installSchoolyard(bridge,tell,showReaction);
const social=installSocial({showReaction,celebrate:queueVictory,startShake:partner=>act('shake',partner)});
sceneNote=mountSceneControls({act,react:social.react,jump,seat:takeSeat,busy:busySeat,watch:bestView,firstPerson:()=>changeMode(0),
  resetView:()=>{resetCamera();tell('내 자리의 시야로 돌아왔어요.');},
  goCat:()=>{if(!canPlay())return tell('3D 예배실 연결 후 사용할 수 있어요.');warp(ledges[0].x,ledges[0].z-1.9);yaw=Math.PI;pitch=.02;changeMode(1);tell('점프하며 뒷벽의 발판을 올라가 보세요.');}});
if(!document.getElementById('room').classList.contains('hidden')){
  start();const role=bridge.state().people.find(p=>p.id===bridge.state().id)?.role;
  if(role==='presenter'||role==='admin')goHall(role);
}

window.addEventListener('hall-render-repair',()=>{if(renderer){renderer.setPixelRatio(Math.min(devicePixelRatio,1));renderer.resetState();resize()}});
