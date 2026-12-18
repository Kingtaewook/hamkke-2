import * as THREE from './three.module.min.js';

import {fleeceGeometry} from './lamb-fleece.js';
import {attachClayLayer} from './clay-characters.js';

// One skeleton for both outfits; sleeves, hands, skirt and accessories follow its joints.
export function createOfficeAvatar(onPhotoReady=()=>{}) {
  const body=new THREE.Group(), headPivot=new THREE.Group(), extras=new THREE.Group();
  const outfitM=new THREE.Group(),outfitF=new THREE.Group();
  const matte=color=>new THREE.MeshStandardMaterial({color,roughness:.86});
  const shirt=matte('#507277'),skin=matte('#ecc6a3'),hair=matte('#493c32'),white=matte('#f4eee0');
  const charcoal=matte('#35414b'),shoe=matte('#332c2a'),brass=matte('#d5ac72'),dark=matte('#2c3033');
  body.add(outfitM,outfitF,headPivot,extras);headPivot.position.y=1.52;
  function part(parent,geometry,material,x,y,z) {
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;
  }
  function block(parent,x,y,z,w,h,d,material) {
    return part(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z);
  }
  function oval(parent,x,y,z,w,h,d,material){
    const mesh=part(parent,new THREE.SphereGeometry(1,14,10),material,x,y,z);
    mesh.scale.set(w,h,d);return mesh;
  }
  function waistband(parent,y,radius,depth,height,material){
    const profile=[[-.5,.94],[-.34,.99],[0,1],[.34,.99],[.5,.94]]
      .map(([level,scale])=>new THREE.Vector2(radius*scale,height*level));
    const band=part(parent,new THREE.LatheGeometry(profile,36),material,0,y,0);
    band.scale.z=depth/radius;
    return band;
  }
  // A shaped panel faces forward, toward -Z.
  function panel(parent,points,z,material){
    const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
    const mesh=part(parent,new THREE.ShapeGeometry(shape),material,0,0,z);
    mesh.rotation.y=Math.PI;return mesh;
  }
  const tailoring=new THREE.Group();body.add(tailoring);

  block(body,0,1.30,0,.16,.14,.17,skin);
  panel(tailoring,[[-.13,1.25],[.13,1.25],[0,.91]],-.168,white);
  for(const side of [-1,1]){
    panel(tailoring,[[side*.13,1.25],[side*.23,1.14],[side*.14,1.10],[side*.18,1.06],[0,.87]],-.174,shirt);
  }
  panel(outfitM,[[0,1.22],[-.045,1.17],[0,1.12],[.045,1.17]],-.182,charcoal);
  panel(outfitM,[[0,1.14],[-.043,.997],[0,.942],[.043,.997]],-.183,charcoal);
  block(outfitM,.134,.993,-.174,.12,.018,.013,white);
  waistband(outfitM,.65,.254,.18,.057,charcoal);
  oval(outfitM,0,.65,-.180,.036,.023,.013,brass);
  panel(outfitF,[[0,1.17],[-.13,1.2],[-.11,1.08],[0,1.13],[.093,1.08],[.12,1.20]],-.185,brass);
  const skirt=part(outfitF,new THREE.CylinderGeometry(.25,.315,.28,12),charcoal,0,.62,0);
  skirt.scale.z=.65;
  waistband(outfitF,.69,.272,.184,.05,charcoal);
  oval(outfitF,0,.69,-.184,.031,.019,.012,brass);
  tailoring.position.z=-.038;outfitM.position.z=-.035;
  const face=oval(headPivot,0,.008,0,.234,.251,.202,skin);
  for(const side of [-1,1]){
    oval(headPivot,side*.227,0,.002,.047,.059,.038,skin);
    oval(headPivot,side*.081,.028,-.190,.033,.04,.021,dark);
  }
  oval(headPivot,0,-.035,-.195,.028,.028,.027,skin);
  const brows=matte('#715147');
  for(const side of [-1,1])block(headPivot,side*.08,.083,-.181,.058,.011,.016,brows);
  const mouth=matte('#935e52');const straightMouth=block(headPivot,0,-.09,-.184,.056,.014,.014,mouth);
  const maleHair=new THREE.Group(),femaleHair=new THREE.Group();headPivot.add(maleHair,femaleHair);
  oval(maleHair,0,.138,.012,.239,.147,.202,hair);
  oval(maleHair,-.055,.108,-.118,.177,.069,.095,hair).rotation.z=-.22;
  for(const side of [-1,1])oval(maleHair,side*.201,.056,.035,.044,.101,.145,hair);
  oval(femaleHair,0,.12,.024,.25,.176,.21,hair);
  oval(femaleHair,0,-.012,.116,.232,.246,.147,hair);
  for(const side of [-1,1])oval(femaleHair,side*.201,-.009,-.012,.053,.195,.158,hair);
  oval(femaleHair,.077,.118,-.11,.165,.074,.108,hair).rotation.z=.32;
  oval(femaleHair,0,-.085,.245,.117,.140,.11,hair);
  headPivot.scale.setScalar(1.51);extras.scale.copy(headPivot.scale);
  const blush=matte('#eaa8a0');
  for(const side of [-1,1]){
    oval(headPivot,side*.132,-.029,-.163,.048,.024,.016,blush);
    oval(headPivot,side*.081-.006,.037,-.205,.008,.009,.005,white);
  }
  // The decal follows the cheek curvature. UVs read left-to-right from the front.
  const facialDetails=headPivot.children.filter(child=>child.isMesh&&child!==face&&child.position.z<-.1);
  const photoGeometry=new THREE.SphereGeometry(1,28,24,Math.PI*1.5-1.05,2.10,.78,1.84);
  const photoMaterial=new THREE.MeshStandardMaterial({roughness:.93});
  const portrait=part(headPivot,photoGeometry,photoMaterial,0,.008,0);
  portrait.visible=false;
  let currentPhoto='';
  function setPhoto(url){
    if(url===currentPhoto)return;
    currentPhoto=url;
    portrait.visible=false;photoMaterial.map?.dispose();photoMaterial.map=null;
    for(const mesh of facialDetails)mesh.visible=mesh!==straightMouth;
    clayOutfit.smile.visible=true;
    if(!url)return;
    const source=new Image();
    source.onload=()=>{
      if(currentPhoto!==url)return;
      const texture=new THREE.Texture(source);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;
      photoMaterial.map=texture;photoMaterial.needsUpdate=true;portrait.visible=true;
      for(const mesh of facialDetails)mesh.visible=false;
      clayOutfit.smile.visible=false;
      onPhotoReady();
    };
    source.src=url;
  }
  photoMaterial.addEventListener('dispose',()=>{currentPhoto=''});
  const fleeceVest=oval(body,0,.94,0,.27,.29,.196,white);
  const lamb=new THREE.Group(),crown=new THREE.Group(),veil=new THREE.Group(),beard=new THREE.Group();
  headPivot.add(lamb,crown,veil,beard);
  part(lamb,fleeceGeometry(),white,0,0,0);
  for(const side of [-1,1]){
    oval(lamb,side*.255,.055,0,.11,.058,.058,white).rotation.z=side*-.35;
    oval(lamb,side*.268,.05,-.036,.074,.031,.025,blush).rotation.z=side*-.35;
  }
  oval(lamb,0,-.056,-.188,.11,.071,.056,white);
  oval(lamb,0,-.035,-.24,.034,.02,.015,dark);
  const coronet=part(crown,new THREE.CylinderGeometry(.21,.22,.065,16),brass,0,.221,0);
  coronet.scale.z=.88;
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3;
    part(crown,new THREE.ConeGeometry(.046,.091,4),brass,.187*Math.sin(angle),.285,.164*Math.cos(angle));
  }
  const veilMat=matte('#d9b7a9');
  oval(veil,0,.147,.04,.259,.151,.21,veilMat);
  for(const side of [-1,1])oval(veil,side*.217,-.04,.068,.066,.23,.14,veil.children[0].material);
  oval(beard,0,-.14,-.125,.158,.132,.09,hair);
  const robe=new THREE.Group();body.add(robe);
  const tunic=part(robe,new THREE.CylinderGeometry(.235,.285,.42,14),shirt,0,.65,0);tunic.scale.z=.75;
  waistband(robe,.85,.277,.207,.058,brass);
  const sashMat=matte('#f4eee0');
  const sash=block(robe,0,1.05,-.18,.077,.42,.022,sashMat);sash.rotation.z=-.53;
  // A mantle draped over one shoulder for Jesus and Mary.
  const mantle=new THREE.Group();robe.add(mantle);
  const mantleMat=new THREE.MeshStandardMaterial({color:'#9e2b33',roughness:.9,side:THREE.DoubleSide});
  const drape=part(mantle,new THREE.CylinderGeometry(.3,.37,.86,20,1,true,-Math.PI*.42,Math.PI*1.02),mantleMat,0,.88,.01);
  drape.rotation.z=.12;drape.scale.z=.78;
  const shoulderCloth=oval(mantle,.17,1.2,.02,.17,.07,.2,mantleMat);shoulderCloth.rotation.z=-.4;
  const arms=[],elbows=[],legs=[],knees=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group(),elbow=new THREE.Group();arm.position.set(side*.30,1.21,0);
    body.add(arm);elbow.position.y=-.24;arm.add(elbow);
    block(arm,0,-.10,0,.156,.26,.19,shirt);
    block(elbow,0,-.092,0,.145,.22,.166,shirt);
    block(elbow,0,-.203,0,.136,.04,.14,white);
    oval(elbow,0,-.267,0,.077,.091,.077,skin);
    arms.push(arm);elbows.push(elbow);
    const leg=new THREE.Group();leg.position.set(side*.13,.59,0);body.add(leg);
    oval(leg,0,-.135,0,.097,.158,.107,charcoal);
    const knee=new THREE.Group();knee.position.y=-.27;leg.add(knee);knees.push(knee);
    oval(knee,0,-.117,0,.089,.146,.093,charcoal);
    block(knee,0,-.246,-.048,.19,.135,.29,shoe);
    legs.push(leg);
  }
  const phone=new THREE.Group();phone.position.set(.008,-.29,-.035);elbows[1].add(phone);
  block(phone,0,-.025,0,.131,.226,.026,dark);
  block(phone,0,-.025,-.015,.110,.187,.008,matte('#82b3ba'));
  oval(phone,-.042,.054,.015,.014,.014,.005,dark);phone.visible=false;
  const lHand=new THREE.Group();elbows[0].add(lHand);lHand.position.y=-.29;
  block(lHand,0,-.075,0,.034,.15,.035,skin);
  block(lHand,.047,-.013,0,.099,.035,.035,skin);lHand.visible=false;
  const glasses=new THREE.Group(),cap=new THREE.Group(),halo=new THREE.Group();
  const bow=new THREE.Group();extras.add(bow,glasses,cap,halo);
  for(const side of [-1,1])oval(bow,.17+side*.046,.18,-.164,.058,.034,.021,blush).rotation.z=side*.36;
  oval(bow,.17,.18,-.177,.027,.027,.02,brass);
  extras.position.y=headPivot.position.y;
  for(const x of [-.091,.091])part(glasses,new THREE.TorusGeometry(.073,.014,6,20),dark,x,.026,-.204);
  block(glasses,0,.037,-.206,.053,.014,.02,dark);
  oval(cap,0,.17,.007,.261,.143,.218,shirt);oval(cap,0,.135,-.153,.225,.028,.18,shirt);
  const ring=part(halo,new THREE.TorusGeometry(.265,.019,8,32),brass,0,.405,0);ring.rotation.x=Math.PI/2;
  // Signature props for the biblical figures, held in the hands so they follow every pose.
  const wood=new THREE.MeshStandardMaterial({color:'#6b4a2b',roughness:.75});
  const gilt=new THREE.MeshStandardMaterial({color:'#d9b46a',roughness:.3,metalness:.8});
  const clay=new THREE.MeshStandardMaterial({color:'#b8774f',roughness:.85});
  const wine=new THREE.MeshStandardMaterial({color:'#5e0f1f',roughness:.15,metalness:.1});
  const water=new THREE.MeshStandardMaterial({color:'#9fd3e6',roughness:.05,transparent:true,opacity:.8});
  const tablet=new THREE.MeshStandardMaterial({color:'#b9b3a6',roughness:.9});
  // Moses: a shepherd's staff with a crook, plus the two tablets.
  const staff=new THREE.Group();staff.position.set(0,-.28,-.02);elbows[1].add(staff);
  part(staff,new THREE.CylinderGeometry(.022,.028,1.85,10),wood,0,.18,0);
  const crook=part(staff,new THREE.TorusGeometry(.085,.022,8,18,Math.PI*1.25),wood,.085,1.1,0);crook.rotation.z=-.15;
  const tablets=new THREE.Group();tablets.position.set(0,-.33,-.05);elbows[0].add(tablets);
  for(const x of [-.07,.07]){
    block(tablets,x,0,0,.13,.26,.035,tablet);
    part(tablets,new THREE.CylinderGeometry(.065,.065,.035,14,1,false,0,Math.PI),tablet,x,.13,0).rotation.set(Math.PI/2,0,Math.PI/2);
  }
  tablets.rotation.y=Math.PI/2;
  // Jesus: a clay jar of water in one hand and a cup of wine in the other (Cana).
  const jar=new THREE.Group();jar.position.set(.02,-.4,-.02);elbows[0].add(jar);
  const jarShape=[[0,0],[.06,0],[.095,.06],[.1,.13],[.08,.2],[.045,.25],[.05,.29],[0,.29]].map(([x,y])=>new THREE.Vector2(x,y));
  part(jar,new THREE.LatheGeometry(jarShape,18),clay,0,-.1,0);
  const surface=part(jar,new THREE.CircleGeometry(.042,14),water,0,.185,0);surface.rotation.x=-Math.PI/2;
  const handle=part(jar,new THREE.TorusGeometry(.05,.012,6,12,Math.PI),clay,.08,.1,0);handle.rotation.z=-Math.PI/2;
  const cup=new THREE.Group();cup.position.set(0,-.31,-.06);elbows[1].add(cup);
  part(cup,new THREE.CylinderGeometry(.045,.055,.012,14),gilt,0,0,0);
  part(cup,new THREE.CylinderGeometry(.01,.012,.09,8),gilt,0,.05,0);
  part(cup,new THREE.CylinderGeometry(.06,.02,.08,16,1,true),gilt,0,.13,0).material.side=THREE.DoubleSide;
  const winePool=part(cup,new THREE.CircleGeometry(.055,16),wine,0,.16,0);winePool.rotation.x=-Math.PI/2;
  // Peter: a fisherman's net slung over the shoulder, with cork floats.
  const net=new THREE.Group();body.add(net);
  const netMat=new THREE.MeshStandardMaterial({color:'#cdb68a',roughness:.9,wireframe:true});
  const mesh=part(net,new THREE.CylinderGeometry(.31,.37,.72,22,9,true,-Math.PI*.92,Math.PI*.8),netMat,0,.95,.02);
  mesh.rotation.z=-.42;mesh.scale.z=.85;
  const cork=new THREE.MeshStandardMaterial({color:'#c4632f',roughness:.7});
  for(let i=1;i<6;i++){const a=-Math.PI*.88+i*Math.PI*.16;oval(net,Math.sin(a)*.33+.04,1.25-i*.06,Math.cos(a)*.28,.03,.03,.03,cork)}
  const fish=new THREE.Group();fish.position.set(.01,-.36,-.02);elbows[1].add(fish);
  const scales=new THREE.MeshStandardMaterial({color:'#9fb4bf',roughness:.35,metalness:.4});
  oval(fish,0,-.05,0,.03,.09,.018,scales);part(fish,new THREE.ConeGeometry(.04,.06,4),scales,0,-.16,0).rotation.z=Math.PI;
  const looks={
    jesus:{robe:'#f2ede2',sash:'#9e2b33',mantle:'#9e2b33',hair:'#5a3d29',skin:'#d9a982'},
    mary:{robe:'#3a5f9f',sash:'#e8d9b0',mantle:'#efe7d6',veil:'#2f5597'},
    peter:{robe:'#7a5a3c',sash:'#d8c7a3',hair:'#8c857c',skin:'#c99a74'},
    moses:{veil:'#d9b7a9'}
  };
  // Attach the casual outfit to the same joints used by walking, seating and gestures.
  const formalLimbs=[...arms,...elbows,...knees].flatMap(joint=>
    joint.children.filter(mesh=>mesh.geometry?.type==='BoxGeometry')
  );
  function makeClayOutfit(){
    const attach=parent=>{const group=new THREE.Group();parent.add(group);return group};
    const torsoGroup=attach(body),top=attach(body),smile=attach(headPivot),fringe=attach(maleHair);
    const frontPocket=matte('#6488be'),sole=matte('#e8dbc9');
    const profile=[[0,.59],[.21,.59],[.25,.63],[.27,.71],[.27,1.04],[.25,1.15],[.19,1.22],[.11,1.25],[0,1.25]];
    const torso=part(torsoGroup,new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),28),shirt,0,0,0);
    torso.scale.z=.76;
    oval(top,0,1.17,.105,.24,.12,.18,shirt);
    oval(top,0,.76,-.178,.163,.084,.049,frontPocket);
    for(const side of [-1,1]){
      oval(top,side*.065,1.055,-.188,.012,.091,.012,white).rotation.z=side*.09;
      oval(fringe,side*.082,.116,-.157,.113,.058,.066,hair).rotation.z=side*.48;
    }
    oval(fringe,-.037,.225,-.034,.086,.059,.07,hair).rotation.z=-.5;
    const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.05,-.075,-.191),
      new THREE.Vector3(0,-.132,-.211),new THREE.Vector3(.05,-.075,-.191));
    part(smile,new THREE.TubeGeometry(curve,14,.008,6,false),mouth,0,0,0);
    for(let i=0;i<2;i++){
      oval(attach(arms[i]),0,-.107,0,.107,.166,.117,shirt);
      const sleeve=attach(elbows[i]);
      oval(sleeve,0,-.083,0,.10,.146,.11,shirt);
      oval(sleeve,0,-.189,0,.09,.044,.097,shirt);
      const sneaker=attach(knees[i]);
      oval(sneaker,0,-.267,-.052,.113,.047,.175,sole);
      oval(sneaker,0,-.233,-.058,.108,.075,.167,white);
      for(const z of [-.10,-.14]) oval(sneaker,0,-.18,z,.055,.009,.013,sole);
    }
    return {top,frontPocket,smile};
  }
  const clayOutfit=makeClayOutfit();
  straightMouth.visible=false;
  for(const mesh of formalLimbs)mesh.visible=false;
  headPivot.scale.setScalar(1.77);extras.scale.copy(headPivot.scale);
  let key='',clayLayer=null;
  function setAppearance(appearance={}) {
    const nextKey=JSON.stringify([appearance.office,appearance.shirt,appearance.hair,appearance.skin,appearance.accessory,appearance.facePhoto]);
    if(nextKey===key)return;key=nextKey;
    if(!clayLayer)clayLayer=attachClayLayer({body,headPivot,arms,elbows,legs,knees,phone,lHand,extras});
    clayLayer.restore();
    const kind=appearance.office,female=kind==='female'||kind==='esther'||kind==='mary',look=looks[kind]||{};
    lamb.visible=fleeceVest.visible=kind==='sheep';crown.visible=kind==='david'||kind==='esther';
    veil.visible=kind==='esther'||kind==='moses'||kind==='mary';beard.visible=kind==='moses'||kind==='jesus'||kind==='peter';
    robe.visible=crown.visible||beard.visible||veil.visible;
    mantle.visible=kind==='jesus'||kind==='mary';
    staff.visible=tablets.visible=kind==='moses';jar.visible=cup.visible=kind==='jesus';net.visible=fish.visible=kind==='peter';
    maleHair.visible=!female&&!lamb.visible&&kind!=='jesus';femaleHair.visible=(female||kind==='jesus')&&kind!=='mary';
    outfitM.visible=!female&&!robe.visible;outfitF.visible=female&&!robe.visible;
    const hoodie=kind==='hoodie';
    clayOutfit.top.visible=hoodie;
    tailoring.visible=!hoodie;
    if(hoodie)outfitM.visible=false;
    face.scale.x=female?.221:.234;
    portrait.scale.copy(face.scale).multiplyScalar(1.012);
    setPhoto(appearance.facePhoto||'');
    shirt.color.set(look.robe||appearance.shirt||'#558b77');hair.color.set(look.hair||appearance.hair||'#493c32');
    if(hoodie)clayOutfit.frontPocket.color.copy(shirt.color).multiplyScalar(.83);
    skin.color.set(lamb.visible?'#edcdb2':look.skin||appearance.skin||'#ecc6a3');
    sashMat.color.set(look.sash||'#f4eee0');
    if(robe.visible)charcoal.color.copy(shirt.color).multiplyScalar(.55);else charcoal.color.set('#35414b');mantleMat.color.set(look.mantle||'#9e2b33');veilMat.color.set(look.veil||'#d9b7a9');
    bow.visible=appearance.accessory==='bow';glasses.visible=appearance.accessory==='glasses';cap.visible=appearance.accessory==='cap';halo.visible=appearance.accessory==='halo';
    clayLayer.apply(kind,appearance);
  }
  setAppearance();
  return {body,head:[headPivot],headPivot,legs,knees,arms,elbows,phone,lHand,extras,setAppearance};
}

export function bindOfficePreview() {
  const host=document.getElementById('avatarPreview'), dialog=document.getElementById('staffPanel');
  if(!host || !dialog) return;
  let renderer=null, model=null, scene=null, camera=null, pointer=null, lastX=0, unavailable=false;
  let style={};
  const resize=new ResizeObserver(draw);
  function draw() {
    if(!renderer||!dialog.open)return;
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(scene,camera);
  }
  function press(event) {
    if(pointer!==null)return;pointer=event.pointerId;lastX=event.clientX;
    renderer.domElement.setPointerCapture(pointer);
  }
  let spin=0,idleSince=0;
  function turn(event) {
    if(pointer!==event.pointerId)return;
    model.body.rotation.y+=(event.clientX-lastX)*.015;
    lastX=event.clientX;draw();
  }
  function reset(){pointer=null;idleSince=performance.now();}
  // Slow turntable while nobody is dragging, so props and outfits read from every side.
  function loop(t){
    if(!renderer||!dialog.open){spin=0;return}
    spin=requestAnimationFrame(loop);
    if(pointer===null&&t-idleSince>2500&&!matchMedia('(prefers-reduced-motion: reduce)').matches){model.body.rotation.y+=.006;draw()}
  }
  function show(event){
    style=event.detail||style;
    if(!dialog.open||unavailable)return;
    if(!renderer){
      try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}
      catch{unavailable=true;return;}
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(30,1,.1,30);
      camera.position.set(.7,1.35,-5.9);camera.lookAt(0,1.0,0);
      buildShowroom(scene);
      model=createOfficeAvatar(draw);model.body.rotation.y=-.17;model.body.position.y=.12;scene.add(model.body);
      const canvas=renderer.domElement;
      Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:3,touchAction:'none',cursor:'grab'});
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label','오피스 캐릭터 3D 미리보기');
      canvas.addEventListener('pointerdown',press);canvas.addEventListener('pointermove',turn);
      canvas.addEventListener('lostpointercapture',reset);canvas.addEventListener('pointercancel',reset);canvas.addEventListener('pointerup',reset);
      host.append(canvas);resize.observe(host);
    }
    model.setAppearance(style);draw();
    if(!spin){idleSince=performance.now();spin=requestAnimationFrame(loop)}
  }
  function close(){
    if(spin)cancelAnimationFrame(spin);spin=0;
    if(!renderer)return;resize.unobserve(host);
    const materials=new Set();scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)});
    for(const material of materials){material.map?.dispose();material.dispose()}
    scene.background?.dispose?.();
    renderer.domElement.remove();renderer.dispose();renderer.forceContextLoss();
    renderer=null;model=null;camera=null;scene=null;pointer=null;
  }
  window.addEventListener('hall-style-preview',show);dialog.addEventListener('close',close);
}

// A small chapel dressing room: marble plinth with a gold rim, warm key light and a soft backdrop.
function buildShowroom(scene){
  const c=document.createElement('canvas');c.width=16;c.height=512;const g=c.getContext('2d');
  const grad=g.createLinearGradient(0,0,0,512);grad.addColorStop(0,'#1a1612');grad.addColorStop(.55,'#3a2f25');grad.addColorStop(1,'#14110e');
  g.fillStyle=grad;g.fillRect(0,0,16,512);
  const bg=new THREE.CanvasTexture(c);bg.colorSpace=THREE.SRGBColorSpace;scene.background=bg;
  const m=document.createElement('canvas');m.width=m.height=256;const mg=m.getContext('2d');
  mg.fillStyle='#efe9df';mg.fillRect(0,0,256,256);mg.strokeStyle='#a59886';mg.globalAlpha=.35;mg.lineWidth=1.2;
  for(let v=0;v<9;v++){let x=Math.random()*256,y=Math.random()*256,a=Math.random()*6.3;mg.beginPath();mg.moveTo(x,y);for(let k=0;k<40;k++){a+=(Math.random()-.5)*.6;x+=Math.cos(a)*6;y+=Math.sin(a)*6;mg.lineTo(x,y)}mg.stroke()}
  const marbleMap=new THREE.CanvasTexture(m);marbleMap.colorSpace=THREE.SRGBColorSpace;
  const marble=new THREE.MeshStandardMaterial({map:marbleMap,roughness:.22});
  const gold=new THREE.MeshStandardMaterial({color:'#d8b26a',roughness:.3,metalness:.85});
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(.62,.68,.12,48),marble);plinth.position.y=.06;plinth.receiveShadow=true;scene.add(plinth);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.645,.014,8,64),gold);rim.rotation.x=Math.PI/2;rim.position.y=.118;scene.add(rim);
  const floor=new THREE.Mesh(new THREE.CircleGeometry(3,48),new THREE.MeshStandardMaterial({color:'#231c16',roughness:.6}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const arch=new THREE.Mesh(new THREE.TorusGeometry(1.25,.05,10,48,Math.PI),gold);arch.position.set(0,1.75,1.4);scene.add(arch);
  for(const x of [-1.25,1.25]){const col=new THREE.Mesh(new THREE.CylinderGeometry(.06,.07,1.75,16),marble);col.position.set(x,.875,1.4);scene.add(col)}
  scene.add(new THREE.HemisphereLight(0xfff1d8,0x3a2e24,1.1));
  const key=new THREE.SpotLight(0xffe7c2,40,10,.5,.6,1.4);key.position.set(-1.6,3.6,-2.6);key.target.position.set(0,.9,0);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key,key.target);
  const rimLight=new THREE.DirectionalLight(0xbcd2ff,1.4);rimLight.position.set(2,2.5,3);scene.add(rimLight);
  const fill=new THREE.DirectionalLight(0xffd9a8,.7);fill.position.set(2.5,1.5,-2);scene.add(fill);
}
