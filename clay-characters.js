// Clay character kit: one shared body (so every motion works for everyone) + swappable heads.
// People, animals, fruits and biblical figures all share the same rig: root > body > head / arms / legs.
import * as THREE from './three.module.min.js';

// ---------- clay surface ----------
let clayBump=null;
function clayTexture(){
  if(clayBump)return clayBump;
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  const img=g.createImageData(256,256);
  let s=7;const r=()=>((s=Math.imul(s^s>>>15,1|s)+0x6d2b79f5|0)>>>0)/4294967296;
  for(let i=0;i<img.data.length;i+=4){const v=118+r()*20;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255}
  g.putImageData(img,0,0);
  // soft thumb-press marks
  for(let i=0;i<70;i++){const x=r()*256,y=r()*256,rad=6+r()*16;const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,'rgba(90,90,90,.35)');gr.addColorStop(1,'rgba(128,128,128,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,rad,0,7);g.fill()}
  g.filter='blur(1.4px)';g.drawImage(c,0,0);
  clayBump=new THREE.CanvasTexture(c);clayBump.wrapS=clayBump.wrapT=THREE.RepeatWrapping;clayBump.repeat.set(2,2);
  return clayBump;
}
const cache=new Map();
export function clay(color,{rough=.78,sheen=.6,gloss=false}={}){
  const key=color+rough+gloss;if(cache.has(key))return cache.get(key);
  const m=new THREE.MeshPhysicalMaterial({color,roughness:gloss?.25:rough,metalness:0,bumpMap:clayTexture(),bumpScale:gloss?.004:.018,
    sheen,sheenRoughness:.8,sheenColor:new THREE.Color(color).lerp(new THREE.Color('#ffffff'),.5),clearcoat:gloss?.6:.08,clearcoatRoughness:.6});
  cache.set(key,m);return m;
}

// ---------- tiny helpers ----------
function mesh(parent,geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m}
const ball=(r=1,w=32,h=24)=>new THREE.SphereGeometry(r,w,h);
const pill=(r,l)=>new THREE.CapsuleGeometry(r,l,8,20);

// Face sits on the -Z side of the head (characters face -Z, like the existing avatars).
function face(head,{y=0,z=-.3,spread=.11,eye=.045,blush='#f29a9a',mouth='smile',eyeColor='#2a1f1f'}={}){
  const eyeMat=clay(eyeColor,{gloss:true}),shine=new THREE.MeshBasicMaterial({color:'#ffffff'});
  for(const s of [-1,1]){
    const e=mesh(head,ball(eye,20,14),eyeMat,s*spread,y,z);e.scale.set(1,1.25,.55);
    mesh(head,ball(eye*.32,10,8),shine,s*spread+eye*.35,y+eye*.45,z-eye*.45);
    if(blush){const b=mesh(head,ball(.05,16,10),clay(blush,{rough:.95}),s*(spread+.07),y-.07,z+.025);b.scale.set(1.2,.6,.3)}
  }
  if(mouth==='smile'){const m=mesh(head,new THREE.TorusGeometry(.035,.011,8,16,Math.PI),clay('#5a2b2b'),0,y-.075,z+.005);m.rotation.z=Math.PI}
  else if(mouth==='beak'){const b=mesh(head,new THREE.ConeGeometry(.045,.08,12),clay('#f5a623'),0,y-.05,z-.02);b.rotation.x=-Math.PI/2}
  else if(mouth==='cat'){for(const s of [-1,1]){const m=mesh(head,new THREE.TorusGeometry(.022,.008,8,12,Math.PI),clay('#5a2b2b'),s*.022,y-.07,z+.005);m.rotation.z=Math.PI}}
}

// ---------- heads ----------
// Each returns the head group; head radius ~.34 so bodies stay interchangeable.
const HEADS={
  human(h,o){const skin=clay(o.skin||'#f2c9a5');mesh(h,ball(.34),skin);
    if(o.noHair){face(h,{y:-.02,z:-.31});return}
    const hair=mesh(h,ball(.355,32,16),clay(o.hair||'#4a3426'),0,.06,.04);hair.scale.set(1,.85,1);
    const fringe=mesh(h,ball(.2),clay(o.hair||'#4a3426'),.08,.2,-.22);fringe.scale.set(1.3,.55,.6);
    face(h,{y:-.02,z:-.31})},
  bear(h,o){const fur=clay(o.color||'#a0714f');mesh(h,ball(.35),fur);
    for(const s of [-1,1]){mesh(h,ball(.11),fur,s*.24,.26,0);mesh(h,ball(.06),clay('#e8b8a0'),s*.24,.26,-.06).scale.z=.4}
    const snout=mesh(h,ball(.13),clay('#e9cfb4'),0,-.08,-.27);snout.scale.set(1.1,.8,.6);
    mesh(h,ball(.035),clay('#2a1f1f',{gloss:true}),0,-.04,-.35);face(h,{y:.05,z:-.315,spread:.13,mouth:null})},
  rabbit(h,o){const fur=clay(o.color||'#f4efe9');mesh(h,ball(.34),fur);
    for(const s of [-1,1]){const ear=mesh(h,pill(.075,.34),fur,s*.12,.46,.02);ear.rotation.z=-s*.18;
      const inner=mesh(h,pill(.04,.26),clay('#f3b3c0'),s*.12,.46,-.04);inner.rotation.z=-s*.18}
    face(h,{y:-.01,z:-.315,mouth:'cat'})},
  cat(h,o){const fur=clay(o.color||'#f0a35e');mesh(h,ball(.34),fur);
    for(const s of [-1,1]){const ear=mesh(h,new THREE.ConeGeometry(.11,.18,4),fur,s*.2,.32,0);ear.rotation.z=-s*.35;ear.rotation.y=Math.PI/4}
    for(const s of [-1,1])for(const t of [-1,1]){const w=mesh(h,new THREE.CylinderGeometry(.004,.004,.16),clay('#5a3a2a'),s*.2,-.06+t*.02,-.27);w.rotation.z=Math.PI/2+s*t*.15}
    face(h,{y:0,z:-.315,mouth:'cat'})},
  sheep(h,o){const wool=clay('#fbf7ef',{rough:.95});
    for(let i=0;i<14;i++){const a=i/14*Math.PI*2;mesh(h,ball(.13),wool,Math.cos(a)*.27,.12+Math.sin(a*2)*.04,Math.sin(a)*.2+.05)}
    const fc=mesh(h,ball(.26),clay('#f3d9c4'),0,-.05,-.08);fc.scale.set(1,1.05,.9);
    for(const s of [-1,1]){const ear=mesh(h,ball(.08),clay('#f3d9c4'),s*.3,0,0);ear.scale.set(1.6,.6,.8)}
    face(h,{y:-.05,z:-.31,spread:.09})},
  chick(h,o){const y=clay('#ffd84d');mesh(h,ball(.34),y);
    for(let i=0;i<3;i++){const f=mesh(h,pill(.025,.1),y,(i-1)*.05,.38,0);f.rotation.z=(i-1)*.4}
    face(h,{y:.02,z:-.315,mouth:'beak',spread:.12})},
  strawberry(h,o){const red=clay('#e8384f');const body=mesh(h,ball(.34),red);body.scale.set(1,1.08,1);
    const seed=clay('#ffe7a3',{gloss:true});for(let i=0;i<40;i++){const v=new THREE.Vector3().randomDirection();if(v.y>.65||v.z<-.55&&Math.abs(v.x)<.45&&v.y>-.5)continue;mesh(h,ball(.016,8,6),seed,v.x*.335,v.y*.365,v.z*.335).scale.set(1,1.6,.5)}
    const leaf=clay('#4caf50');for(let i=0;i<6;i++){const a=i/6*Math.PI*2;const l=mesh(h,ball(.12),leaf,Math.cos(a)*.13,.34,Math.sin(a)*.13);l.scale.set(.9,.25,.45);l.rotation.y=-a}
    mesh(h,pill(.025,.08),leaf,0,.45,0);face(h,{y:-.04,z:-.32,blush:'#ff9aa8'})},
  tangerine(h,o){const or=clay('#ff9a2e',{rough:.6});mesh(h,ball(.35),or).scale.set(1.05,.95,1.05);const pores=clay('#f08a1e');for(let i=0;i<30;i++){const v=new THREE.Vector3().randomDirection();if(v.z<-.5&&Math.abs(v.x)<.5&&v.y>-.5&&v.y<.4)continue;mesh(h,ball(.012,6,4),pores,v.x*.366,v.y*.33,v.z*.366)}
    const leaf=mesh(h,ball(.1),clay('#5cae4a'),.08,.36,0);leaf.scale.set(1.4,.25,.6);leaf.rotation.z=-.3;
    mesh(h,pill(.02,.05),clay('#6b4a2b'),0,.36,0);face(h,{y:-.02,z:-.365,blush:'#ff7a5c'})},
  grape(h,o){const p=clay('#7b4bb5',{gloss:true});
    const pts=[[0,0,0,.24],[-.2,.12,.05,.15],[.2,.12,.05,.15],[0,.22,.08,.15],[-.18,-.12,.06,.14],[.18,-.12,.06,.14],[0,-.25,.03,.13],[-.1,.26,.12,.12],[.1,.26,.12,.12]];
    for(const [x,y,z,r] of pts)mesh(h,ball(r),p,x,y,z);
    mesh(h,pill(.025,.12),clay('#6b8e23'),0,.4,.05);const leaf=mesh(h,ball(.12),clay('#6fb14a'),.1,.38,.05);leaf.scale.set(1.3,.2,.8);
    face(h,{y:0,z:-.23,spread:.08,eye:.04,blush:'#d98bd9'})},
};

// ---------- bodies & outfits ----------
// Biblical figures reuse the human head with robes and props.
const BIBLE={
  jesus:{skin:'#e0b48e',hair:'#5a3d29',robe:'#f6f1e6',sash:'#a8333c',beard:true,longHair:true},
  mary:{skin:'#f0c9a8',hair:'#4a3426',robe:'#3e64a8',veil:'#2f5597'},
  moses:{skin:'#d9a982',hair:'#d7d1c7',robe:'#8a6b4a',sash:'#e2d3b0',beard:true,beardColor:'#e9e4da',staff:true},
  peter:{skin:'#d4a27c',hair:'#8c857c',robe:'#7a5a3c',sash:'#d8c7a3',beard:true,net:true},
};

export const CLAY_KINDS=[
  {id:'boy',label:'사람(남)'},{id:'girl',label:'사람(여)'},
  {id:'bear',label:'곰'},{id:'rabbit',label:'토끼'},{id:'cat',label:'고양이'},{id:'sheep',label:'양'},{id:'chick',label:'병아리'},
  {id:'strawberry',label:'딸기'},{id:'tangerine',label:'귤'},{id:'grape',label:'포도'},
  {id:'jesus',label:'예수님'},{id:'mary',label:'마리아'},{id:'moses',label:'모세'},{id:'peter',label:'베드로'},
];

const BODY_COLORS={boy:'#5b8def',girl:'#f08bb4',bear:'#a0714f',rabbit:'#f4efe9',cat:'#f0a35e',sheep:'#fbf7ef',chick:'#ffd84d',strawberry:'#e8384f',tangerine:'#ff9a2e',grape:'#7b4bb5'};

export function createClayCharacter(kind='boy',opts={}){
  const root=new THREE.Group();root.name='clay-'+kind;
  const body=new THREE.Group();root.add(body);
  const bible=BIBLE[kind];
  const outfit=clay(opts.shirt||bible?.robe||BODY_COLORS[kind]||'#5b8def');
  const limb=bible?clay(bible.skin):clay(opts.limb||BODY_COLORS[kind]||'#f2c9a5');
  // torso: soft bean
  const torso=mesh(body,pill(.24,.2),outfit,0,.62,0);torso.scale.set(1,1,.85);
  if(bible){const robe=mesh(body,new THREE.CylinderGeometry(.22,.34,.42,24),outfit,0,.36,0);robe.scale.z=.85}
  // legs
  const legs=[],knees=[];
  for(const s of [-1,1]){const hip=new THREE.Group();hip.position.set(s*.1,.42,0);body.add(hip);
    const leg=mesh(hip,pill(.075,.12),bible?clay('#7b5b40'):clay(opts.pants||'#3d3550'),0,-.13,0);
    const foot=mesh(hip,ball(.09),clay('#3a2a24'),0,-.28,-.04);foot.scale.set(1,.6,1.3);legs.push(hip);knees.push(leg)}
  // arms
  const arms=[],hands=[];
  for(const s of [-1,1]){const sh=new THREE.Group();sh.position.set(s*.27,.78,0);body.add(sh);
    const arm=mesh(sh,pill(.065,.18),outfit,0,-.13,0);
    const hand=mesh(sh,ball(.075),limb,0,-.3,0);sh.rotation.z=s*.12;arms.push(sh);hands.push(hand)}
  // head
  const head=new THREE.Group();head.position.set(0,1.12,0);body.add(head);
  const headKind=bible||kind==='boy'||kind==='girl'?'human':kind;
  HEADS[headKind](head,{noHair:!!bible?.veil,skin:bible?.skin,hair:bible?.hair||(kind==='girl'?'#5a3826':'#3b2a20'),...opts});
  if(kind==='girl'){for(const s of [-1,1]){const tail=mesh(head,ball(.11),clay('#5a3826'),s*.33,-.05,.12);tail.scale.set(.8,1.3,.8)}
    const bow=mesh(head,new THREE.TorusGeometry(.06,.025,8,16),clay('#ff6f91'),.2,.27,-.12);bow.rotation.y=.6}
  if(bible){
    if(bible.longHair)for(const s of [-1,1]){const lh=mesh(head,pill(.09,.25),clay(bible.hair),s*.29,-.12,.08)}
    if(bible.beard){const b=mesh(head,ball(.2),clay(bible.beardColor||bible.hair),0,-.2,-.18);b.scale.set(1.05,.75,.6)}
    if(bible.veil){const vm=clay(bible.veil).clone();vm.side=THREE.DoubleSide;const v=mesh(head,new THREE.SphereGeometry(.385,32,20,Math.PI*.18,Math.PI*1.64,0,Math.PI*.7),vm,0,.01,.02);v.rotation.y=Math.PI/2+Math.PI;v.rotation.x=-.25;
      const drape=mesh(head,new THREE.CylinderGeometry(.33,.42,.55,24,1,true,-Math.PI*.55,Math.PI*1.1),vm,0,-.33,.06)}
    if(bible.sash){const sash=mesh(body,new THREE.TorusGeometry(.25,.04,10,32),clay(bible.sash),0,.5,0);sash.rotation.x=Math.PI/2;sash.scale.y=.85}
    // props
    if(kind==='moses'){const st=new THREE.Group();hands[1].add(st);mesh(st,new THREE.CylinderGeometry(.025,.03,1.5,10),clay('#6b4a2b'),0,.3,0);
      const crook=mesh(st,new THREE.TorusGeometry(.09,.025,8,18,Math.PI*1.2),clay('#6b4a2b'),.09,1.05,0)}
    if(kind==='jesus'){const cup=new THREE.Group();cup.position.set(0,.06,-.04);hands[1].add(cup);
      mesh(cup,new THREE.CylinderGeometry(.06,.02,.09,16),clay('#e2bd6a',{gloss:true}),0,.06,0);mesh(cup,ball(.05),clay('#6d1020',{gloss:true}),0,.1,0).scale.y=.2;
      const jar=new THREE.Group();jar.position.set(0,-.05,-.02);hands[0].add(jar);
      mesh(jar,new THREE.LatheGeometry([[0,0],[.07,0],[.1,.07],[.1,.14],[.07,.2],[.045,.24],[.05,.27],[0,.27]].map(([x,y])=>new THREE.Vector2(x,y)),20),clay('#c07a4f'),0,-.1,0)}
    if(kind==='peter'){const net=mesh(body,new THREE.CylinderGeometry(.27,.33,.5,18,8,true,-Math.PI*.9,Math.PI*.8),new THREE.MeshStandardMaterial({color:'#d8c39a',wireframe:true}),0,.62,0);net.rotation.z=-.4;
      const fish=new THREE.Group();fish.position.set(0,-.08,-.02);hands[1].add(fish);const f=mesh(fish,ball(.06),clay('#9fb4bf',{gloss:true}),0,-.05,0);f.scale.set(.5,1.5,.4);
      mesh(fish,new THREE.ConeGeometry(.05,.07,4),clay('#9fb4bf',{gloss:true}),0,-.17,0).rotation.z=Math.PI}
  }
  if(kind==='sheep'||kind==='bear'||kind==='rabbit'||kind==='cat'||kind==='chick'){const tail=mesh(body,ball(kind==='rabbit'?.08:.06),clay(BODY_COLORS[kind]),0,.45,.24)}
  root.userData={kind,body,head,arms,legs,hands};
  return root;
}

// Idle/walk animation shared by every kind.
export function animateClay(ch,t,{walk=false,wave=false}={}){
  const {body,head,arms,legs}=ch.userData;const k=walk?1:0;
  body.position.y=Math.abs(Math.sin(t*(walk?8:2)))*(walk?.06:.02);
  head.rotation.z=Math.sin(t*1.6)*.05;head.rotation.y=Math.sin(t*.9)*.12;
  legs[0].rotation.x=Math.sin(t*8)*.6*k;legs[1].rotation.x=-Math.sin(t*8)*.6*k;
  arms[0].rotation.x=-Math.sin(t*8)*.5*k;arms[1].rotation.x=wave?-2.6+Math.sin(t*10)*.3:Math.sin(t*8)*.5*k;
  arms[1].rotation.z=wave?-.4:-.12;
}

// ---------- clay layer on top of the shared avatar rig ----------
// The meeting hall animates one rig (body > arms > elbows, legs > knees, headPivot).
// This layer hangs clay shapes on those same joints, so walking, sitting, praying and
// dancing keep working for every clay kind without touching avatar-motion.js.
export const CLAY_OFFICES=new Set(['boy','girl','bear','rabbit','cat','chick','strawberry','tangerine','grape','sheep','jesus','mary','moses','peter','david','esther']);
const ANIMAL_FRUIT=new Set(['bear','rabbit','cat','chick','strawberry','tangerine','grape','sheep']);
const ROYAL={david:{skin:'#e3b48c',hair:'#6b3f22',robe:'#7a3b8f',sash:'#e6c35c',crown:true},esther:{skin:'#f0c9a8',hair:'#3a2418',robe:'#c74a6a',sash:'#e6c35c',crown:true,veil:'#f3d9e3'}};
function own(color){return new THREE.MeshPhysicalMaterial({color,roughness:.8,metalness:0,bumpMap:clayTexture(),bumpScale:.018,sheen:.5,sheenRoughness:.8,sheenColor:new THREE.Color('#ffffff')})}

export function attachClayLayer(rig){
  const {body,headPivot,arms,elbows,legs,knees}=rig;
  const layer=new Set(),hidden=[];
  const top=own('#5b8def'),pants=own('#3d3550'),hand=own('#f2c9a5'),shoe=clay('#4a3530');
  const mark=o=>{layer.add(o);return o};
  const add=(parent,geo,mat,x,y,z)=>mark(mesh(parent,geo,mat,x,y,z));
  // body shared by every kind (world units; joints: shoulders y1.21, hips y.59)
  const torso=add(body,pill(.26,.34),top,0,.98,0);torso.scale.z=.86;
  const robe=add(body,new THREE.CylinderGeometry(.27,.36,.5,24),top,0,.58,0);robe.scale.z=.86;
  const scarf=add(body,new THREE.TorusGeometry(.2,.07,10,24),own('#f2b950'),0,1.34,0);scarf.rotation.x=Math.PI/2;
  const sash=add(body,new THREE.TorusGeometry(.27,.045,10,28),own('#e2d3b0'),0,.78,0);sash.rotation.x=Math.PI/2;sash.scale.y=.86;
  for(let i=0;i<2;i++){
    add(arms[i],pill(.085,.13),top,0,-.11,0);
    add(elbows[i],pill(.078,.1),top,0,-.08,0);
    add(elbows[i],ball(.095),hand,0,-.25,0);
    add(legs[i],pill(.105,.12),pants,0,-.13,0);
    add(knees[i],pill(.095,.08),pants,0,-.1,0);
    const foot=add(knees[i],ball(.11),shoe,0,-.24,-.05);foot.scale.set(1,.6,1.35);
  }
  const tail=add(body,ball(.08),own('#ffffff'),0,.7,.3);
  // heads are built lazily, one group per kind, inside a counter-scaled holder
  const holder=mark(new THREE.Group());headPivot.add(holder);
  const s=1/headPivot.scale.x;holder.scale.setScalar(s*1.15);holder.position.y=.06*s;
  const heads=new Map();
  // props in hands / on the body
  const props=mark(new THREE.Group());body.add(props);
  const propsR=mark(new THREE.Group());elbows[1].add(propsR);propsR.position.y=-.25;
  const propsL=mark(new THREE.Group());elbows[0].add(propsL);propsL.position.y=-.25;
  const kitsMade={};
  function getKit(name){if(kitsMade[name])return kitsMade[name];const g=[new THREE.Group(),new THREE.Group(),new THREE.Group()];props.add(g[0]);propsR.add(g[1]);propsL.add(g[2]);
    const wood=clay('#6b4a2b'),gold=clay('#e2bd6a',{gloss:true});
    if(name==='moses'){mesh(g[1],new THREE.CylinderGeometry(.03,.035,2.0,10),wood,0,.55,0);const c=mesh(g[1],new THREE.TorusGeometry(.11,.03,8,18,Math.PI*1.2),wood,.11,1.55,0)}
    if(name==='jesus'){mesh(g[1],new THREE.CylinderGeometry(.08,.025,.12,16),gold,0,.08,-.05);mesh(g[1],ball(.07),clay('#6d1020',{gloss:true}),0,.13,-.05).scale.y=.2;
      mesh(g[2],new THREE.LatheGeometry([[0,0],[.09,0],[.13,.09],[.13,.18],[.09,.26],[.06,.31],[.065,.35],[0,.35]].map(([x,y])=>new THREE.Vector2(x,y)),20),clay('#c07a4f'),0,-.2,-.03)}
    if(name==='peter'){const net=mesh(g[0],new THREE.CylinderGeometry(.3,.37,.6,18,8,true,-Math.PI*.9,Math.PI*.8),new THREE.MeshStandardMaterial({color:'#d8c39a',wireframe:true}),0,1.0,0);net.rotation.z=-.4;
      const f=mesh(g[1],ball(.08),clay('#9fb4bf',{gloss:true}),0,-.08,-.03);f.scale.set(.5,1.5,.4);mesh(g[1],new THREE.ConeGeometry(.06,.09,4),clay('#9fb4bf',{gloss:true}),0,-.24,-.03).rotation.z=Math.PI}
    g.forEach(x=>x.traverse(o=>{if(o.isMesh||o.isGroup)layer.add(o)}));kitsMade[name]=g;return g}
  let current=null;
  function headFor(kind,look){
    const key=kind+'|'+(look.skin||'')+'|'+(look.hair||'');
    if(heads.has(key))return heads.get(key);
    const h=new THREE.Group();holder.add(h);
    const bible=BIBLE[kind]||ROYAL[kind];
    const headKind=bible||kind==='boy'||kind==='girl'?'human':kind;
    HEADS[headKind](h,{noHair:!!bible?.veil,skin:look.skin,hair:look.hair});
    if(kind==='girl'){for(const sd of [-1,1]){const t=mesh(h,ball(.11),clay(look.hair),sd*.33,-.05,.12);t.scale.set(.8,1.3,.8)}}
    if(bible){
      if(bible.longHair)for(const sd of [-1,1])mesh(h,pill(.09,.25),clay(bible.hair),sd*.29,-.12,.08);
      if(bible.beard){const b=mesh(h,ball(.2),clay(bible.beardColor||bible.hair),0,-.2,-.18);b.scale.set(1.05,.75,.6)}
      if(bible.veil){const vm=clay(bible.veil).clone();vm.side=THREE.DoubleSide;const v=mesh(h,new THREE.SphereGeometry(.385,32,20,Math.PI*.18,Math.PI*1.64,0,Math.PI*.7),vm,0,.01,.02);v.rotation.y=Math.PI*1.5;
        mesh(h,new THREE.CylinderGeometry(.33,.42,.55,24,1,true,-Math.PI*.55,Math.PI*1.1),vm,0,-.33,.06)}
      if(bible.crown){const gold=clay('#e6c35c',{gloss:true});const c=mesh(h,new THREE.CylinderGeometry(.2,.22,.12,10,1,true),gold,0,.36,0);c.material=gold.clone();c.material.side=THREE.DoubleSide;
        for(let i=0;i<5;i++){const a=i/5*Math.PI*2;mesh(h,new THREE.ConeGeometry(.04,.1,6),gold,Math.cos(a)*.2,.46,Math.sin(a)*.2)}}
    }
    h.traverse(o=>{if(o.isMesh||o.isGroup)layer.add(o)});layer.add(h);
    heads.set(key,h);return h;
  }
  const joints=new Set([body,headPivot,...arms,...elbows,...legs,...knees]);
  function hideLegacy(){
    for(const joint of joints)for(const child of joint.children){
      if(joints.has(child)||layer.has(child)||child===rig.phone||child===rig.lHand||child===rig.extras)continue;
      if(child.visible){child.visible=false;hidden.push(child)}
    }
  }
  function restore(){while(hidden.length)hidden.pop().visible=true}
  const layerRoots=[torso,robe,scarf,sash,tail,holder,props,propsR,propsL];
  for(let i=0;i<2;i++)for(const j of [arms[i],elbows[i],legs[i],knees[i]])for(const c of j.children)if(layer.has(c))layerRoots.push(c);
  function showLayer(on){for(const o of layerRoots)o.visible=on}
  showLayer(false);
  return {
    restore,
    apply(kind,appearance={}){
      if(!CLAY_OFFICES.has(kind)||appearance.facePhoto){showLayer(false);return false}
      hideLegacy();showLayer(true);
      const bible=BIBLE[kind]||ROYAL[kind];
      const species=ANIMAL_FRUIT.has(kind);
      const look={skin:bible?.skin||appearance.skin||'#f2c9a5',hair:bible?.hair||appearance.hair||(kind==='girl'?'#5a3826':'#3b2a20')};
      for(const h of heads.values())h.visible=false;
      headFor(kind,look).visible=true;
      const bodyColor=bible?.robe||(species?BODY_COLORS[kind]:appearance.shirt||BODY_COLORS[kind]||'#5b8def');
      top.color.set(bodyColor);
      hand.color.set(species?BODY_COLORS[kind]:look.skin);
      pants.color.set(bible?new THREE.Color(bodyColor).multiplyScalar(.6):species?new THREE.Color(BODY_COLORS[kind]).multiplyScalar(.82):'#3d3550');
      robe.visible=!!bible;
      sash.visible=!!bible?.sash;if(bible?.sash)sash.material.color.set(bible.sash);
      scarf.visible=species;if(species)scarf.material.color.set(appearance.shirt||'#f2b950');
      tail.visible=['bear','rabbit','cat','chick','sheep'].includes(kind);if(tail.visible)tail.material.color.set(BODY_COLORS[kind]);
      for(const [name,g] of Object.entries(kitsMade))g.forEach(x=>x.visible=name===kind);
      if(['moses','jesus','peter'].includes(kind))getKit(kind).forEach(x=>x.visible=true);
      current=kind;return true;
    }
  };
}
