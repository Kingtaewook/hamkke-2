import * as THREE from './three.module.min.js';
import {reactionDuration} from './auditorium.js';
// Each move runs on the shared action start time so the pose is consistent for late arrivals.
function dance(person,action,seconds) {
  const {body,arms,legs,elbows,headPivot,phone,lHand}=person;
  const tempo=[128,144,118,154,92][Number(action.slice(-1))-1]||120;
  const angle=seconds*tempo*Math.PI/60;
  const swing=Math.sin(angle),shift=Math.cos(angle),bounce=Math.abs(swing);
  switch(action){
    case 'dance1':
      // Hold the left fingertip at the lips and the right palm on the belt.
      lHand.visible=true;
      arms[0].rotation.set(1.450,-.385,-.390);elbows[0].rotation.set(1.121,.864,.994);
      arms[1].scale.setScalar(1.22);
      arms[1].rotation.set(.208,.002,-.011);elbows[1].rotation.set(.107,-.040,-.423);
      legs[0].rotation.x=.32+Math.max(0,swing)*.90; legs[1].rotation.x=.32+Math.max(0,-swing)*.90;
      body.position.set(shift*.085,bounce*.10,0);body.rotation.z=-shift*.10;
      break;
    case 'dance2':
      // Upbeat side-to-side sway and alternating raised hands.
      arms[0].rotation.z=-1.52-.71*swing; arms[1].rotation.z=1.52-.71*swing;
      elbows[0].rotation.x=.55+.3*shift;elbows[1].rotation.x=.55-.3*shift;
      legs[0].rotation.z=-.20+.13*swing;legs[1].rotation.z=.20+.13*swing;
      body.position.set(swing*.19,.058*bounce,0);body.rotation.z=-.21*swing;
      headPivot.rotation.z=.12*swing;
      break;
    case 'dance3': {
      // Spring from an open stance into a crossed step, swapping the leading foot.
      const close=(Math.cos(2*angle)+1)*.5;
      legs[0].rotation.z=-.38+.98*close;legs[1].rotation.z=.38-.98*close;
      legs[0].rotation.x=.42*close*shift;legs[1].rotation.x=-.42*close*shift;
      arms[0].rotation.set(.85,0,-.65+.99*close);arms[1].rotation.set(.85,0,.65-.99*close);
      elbows[0].rotation.x=.36;elbows[1].rotation.x=.46;
      body.position.y=.12*Math.abs(Math.sin(2*angle));break;
    }
    case 'dance4':
      // March, then present each palm in turn on the vegetable dance's brisk beat.
      for(let i=0;i<2;i++){
        const side=i?1:-1,accent=side*swing;
        arms[i].rotation.set(.82+.64*accent,0,side*(.27+.22*accent));
        elbows[i].rotation.x=1.04-.42*accent;
        legs[i].rotation.x=.72*Math.max(0,-accent);
      }
      body.position.x=.13*swing;body.position.y=.06*bounce;body.rotation.z=-.11*swing;
      headPivot.rotation.y=.16*shift;
      break;
    case 'dance5':
      // Phone extended forward, changing between two held photo poses.
      phone.visible=true;arms[1].rotation.set(1.83,-.15,.40+.09*swing);
      elbows[1].rotation.x=.25;phone.rotation.x=-1.96;
      arms[0].rotation.set(.92+.25*swing,0,-.56);elbows[0].rotation.x=1.66;
      headPivot.rotation.set(.035,-.26,.15*Math.tanh(3*swing));
      body.rotation.z=.07*swing;legs[0].rotation.z=-.17;legs[1].rotation.x=.14*shift;
      break;
  }
}

const heldPrayer = a => a==='prayer' || a==='earnest';
const empty = {};
export function pose(person,t,walk,paired) {
  const state=person.target.scene||empty;
  const {body,legs,arms}=person, since=(Date.now()-(state.since||0))/1000;
  let action=state.action||'idle';
  if(action==='shake' && since>3)action='idle';
  if(paired && action==='idle')action='shake';
  const w=t*.007, beat=Math.sin(w),step=Math.sin(t*.012);
  body.position.set(0,walk?Math.abs(step)*.035:person.target.sit?-.24:0,0);
  body.rotation.x=0;body.rotation.z=0;
  arms[1].scale.setScalar(1);
  person.headPivot.rotation.set(0,0,0);person.phone.visible=false;person.lHand.visible=false;
  for(const elbow of person.elbows)elbow.rotation.set(0,0,0);
  for(const leg of legs)leg.rotation.set(0,0,0);
  legs[0].rotation.x=walk?step*.45:person.target.sit?1.48:0;
  legs[1].rotation.x=walk?-step*.45:person.target.sit?1.48:0;
  for(let i=0;i<2;i++){arms[i].rotation.set(walk?(i?1:-1)*step*.24:0,0,i?.14:-.14);}
  for(const knee of person.knees)knee.rotation.x=person.target.sit&&!walk?-1.48:0;
  const duration=reactionDuration[action];
  if(duration && since>=0 && since*1000<duration) {
    const phase=since*1000/duration;
    const ease=v=>{const x=Math.min(1,Math.max(0,v));return x*x*(3-2*x)};
    const weight=ease(phase/.18)*ease((1-phase)/.22);
    const swing=Math.sin(phase*Math.PI*6),hop=(1-Math.cos(phase*Math.PI*4))/2;
    const seated=person.target.sit;
    if(action==='wave'){
      arms[1].rotation.z+=weight*(2.16+.13*swing);
      arms[1].rotation.x=.23*weight;
      person.elbows[1].rotation.z=weight*(.46+.39*swing);
      person.headPivot.rotation.z=-.13*weight;
      body.rotation.z=-weight*(.045+.025*swing);
      if(!seated)body.position.y+=weight*.045*hop;
    }else{
      for(let i=0;i<2;i++){
        arms[i].rotation.z+=(i?1:-1)*weight*(1.42+.74*hop);
        person.elbows[i].rotation.x=weight*.48;
        if(!seated)person.knees[i].rotation.x=-weight*.25*(1-hop);
      }
      person.headPivot.rotation.x=.11*weight*(1-hop);
      if(!seated)body.position.y+=weight*.15*hop;
    }
  }else if(heldPrayer(action)) {
    const earnest=action==='earnest';body.position.y=earnest?-.30:-.29;
    body.rotation.x=earnest?-.16-.025*beat:-.07;person.headPivot.rotation.x=earnest?-.25:-.14;
    for(let i=0;i<2;i++){
      arms[i].rotation.set(earnest?1.86:1.25,0,i?-.73:.73);
      legs[i].rotation.x=earnest?.36:.24;person.knees[i].rotation.x=-1.57-legs[i].rotation.x;
      person.elbows[i].rotation.x=.92;
    }
  }else if(action==='shake') {
    arms[1].rotation.x=1.32+beat*.20;arms[1].rotation.y=-.22;
  }else if(action.startsWith('dance')){
    dance(person,action,Math.max(0,since));
  }
  person.extras.rotation.copy(person.headPivot.rotation);
  return heldPrayer(action)?Math.max(0,Math.floor(since)):-1;
}
// Two separate landings, followed by a wave and a small bow.
export function summitPose(person,seconds){
  const {body,arms,elbows,headPivot}=person;
  if(seconds<1.55){
    const cycle=Math.max(0,seconds-.12)/.68;
    const hop=cycle<2?Math.sin(Math.PI*(cycle%1)):0;
    body.position.y+=.54*hop;
    for(let i=0;i<2;i++){
      arms[i].rotation.set(.12,0,(i?1:-1)*(.15+1.85*hop));
      person.knees[i].rotation.x=-.42*hop;
    }
  }else{
    const wave= Math.min(1,(seconds-1.55)/.28,Math.max(0,(3.8-seconds)/.32));
    arms[1].rotation.z=.14+2.22*wave;
    elbows[1].rotation.z=wave*(.32+.32*Math.sin((seconds-1.55)*11));
    headPivot.rotation.z=-.12*wave;
    body.rotation.x=-.20*wave*Math.sin(Math.PI*Math.min(1,(seconds-1.55)/1.6));
  }
}
export function prayerTimer(person,seconds,label,camera) {
  if(seconds<0){if(person.timer)person.timer.visible=false;return;}
  const text='기도 '+String(Math.floor(seconds/60)).padStart(2,'0')+'분 '+String(seconds%60).padStart(2,'0')+'초';
  if(!person.timer) {
    person.timer=label(text,1.9,.34,'#ffe7ad','#49361cec');
    person.group.add(person.timer);
  }else if(person.timerText!==text){
    const tex=person.timer.material.map,ctx=tex.image.getContext('2d');
    ctx.clearRect(0,0,768,128);ctx.fillStyle='#49361cec';ctx.beginPath();ctx.roundRect(0,0,768,128,32);ctx.fill();
    ctx.fillStyle='#ffe7ad';ctx.fillText(text,384,67,730);tex.needsUpdate=true;
  }
  person.timerText=text;person.timer.visible=true;person.timer.position.y=2.52;person.timer.quaternion.copy(camera.quaternion);
}
export function createPrayerLight(scene) {
  // The stable, ordered chain keeps the light network legible even in a full room.
  const positions=new Float32Array(150*6),geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const material=new THREE.LineBasicMaterial({color:0xffdb87,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false});
  const lines=new THREE.LineSegments(geometry,material);lines.frustumCulled=false;scene.add(lines);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),halo=ctx.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,'#fffbe2');halo.addColorStop(.3,'#ffe4a0');halo.addColorStop(1,'rgba(255,209,100,0)');
  ctx.fillStyle=halo;ctx.fillRect(0,0,64,64);ctx.fillStyle='#fffceb';ctx.beginPath();
  for(let i=0;i<8;i++){const angle=i*Math.PI/4,r=i%2?5:28;ctx.lineTo(32+r*Math.cos(angle),32+r*Math.sin(angle))}
  ctx.closePath();ctx.fill();
  const starGeometry=new THREE.BufferGeometry(),anchors=new Float32Array(150*3);
  starGeometry.setAttribute('position',new THREE.BufferAttribute(anchors,3).setUsage(THREE.DynamicDrawUsage));
  starGeometry.setDrawRange(0,0);
  const stars=new THREE.Points(starGeometry,new THREE.PointsMaterial({map:new THREE.CanvasTexture(canvas),size:.6,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  stars.frustumCulled=false;scene.add(stars);
  return (people,t)=>{
    const praying=[...people.entries()].filter(([,p])=>heldPrayer(p.target.scene?.action)).sort(([a],[b])=>a.localeCompare(b));
    for(let i=0;i<praying.length;i++){
      const pos=praying[i][1].group.position;
      anchors.set([pos.x,pos.y+2.89,pos.z],i*3);
      if(i)positions.set(anchors.subarray((i-1)*3,(i+1)*3),(i-1)*6);
    }
    starGeometry.attributes.position.needsUpdate=true;starGeometry.setDrawRange(0,praying.length);
    stars.material.size=.58+.08*Math.sin(t*.003);
    geometry.attributes.position.needsUpdate=true;geometry.setDrawRange(0,Math.max(0,praying.length-1)*2);material.opacity=.76+.22*Math.sin(t*.002);
  };
}
