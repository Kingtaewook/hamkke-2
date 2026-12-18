// Shared clay forms for the stage surround and the fifty audience chairs.
export function roundedPanel(THREE, width, height, depth, radius) {
  const x = width / 2, y = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius);
  shape.quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y);
  shape.quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius);
  shape.quadraticCurveTo(-x, -y, -x + radius, -y);
  const bevel = Math.min(depth / 3, radius / 3);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled:true, bevelSegments:3, steps:1,
    bevelSize:bevel, bevelThickness:bevel, curveSegments:8
  });
  return geometry.translate(0, 0, -depth / 2);
}

export function finishChapel({THREE,scene,seats,floorAt,centreZ,skipChairRows=[]}) {
  const clay = color => new THREE.MeshStandardMaterial({color,roughness:.89,metalness:0});
  const wood = clay('#bd8d75'), ivory = clay('#fff0d9');
  const blush = clay('#f4bfd1'), apricot = clay('#efbba7');
  const back = roundedPanel(THREE,.69,.57,.11,.18);
  const pad = roundedPanel(THREE,.69,.51,.095,.15);
  const leg = new THREE.CylinderGeometry(.039,.046,.28,8);
  // Batch the repeated furniture so adding rounded silhouettes stays inexpensive.
  // 앞쪽 단(skipChairRows)은 함께하장 2.0 GLB 의자가 대신하므로 여기서는 건너뜁니다.
  const keptSeats = seats.filter(seat => !skipChairRows.includes(seat.row));
  const backs = new THREE.InstancedMesh(back,ivory,Math.max(1,keptSeats.length));
  const cushions = [blush,apricot].map(m => new THREE.InstancedMesh(pad,m,Math.max(1,keptSeats.length)));
  const legs = new THREE.InstancedMesh(leg,wood,Math.max(1,keptSeats.length * 4));
  const counts = [0,0];
  const chair = new THREE.Object3D(), part = new THREE.Object3D();
  function place(batch,index,x,y,z,tilt=0) {
    part.position.set(x,y,z);
    part.rotation.x=tilt;
    part.updateMatrix();
    batch.setMatrixAt(index,new THREE.Matrix4().multiplyMatrices(chair.matrix,part.matrix));
  }
  for(const [i,seat] of keptSeats.entries()) {
    chair.position.set(seat.x,floorAt(seat.x,seat.z),seat.z);
    chair.rotation.y=Math.atan2(seat.x,seat.z-centreZ);
    chair.updateMatrix();
    const colorIndex=(seat.number+seat.row)%2;
    place(backs,i,0,.60,.33,-.09);
    place(cushions[colorIndex],counts[colorIndex]++,0,.32,.07,-Math.PI/2);
    let index=i*4;
    for(const x of [-.26,.26]) for(const z of [-.12,.26]) place(legs,index++,x,.14,z);
  }
  backs.count=keptSeats.length;
  cushions.forEach((mesh,i)=>mesh.count=counts[i]);
  legs.count=keptSeats.length * 4;
  for(const mesh of [backs,...cushions,legs]) {
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
  const floor=clay('#e8c8be');
  return {marble:floor,lobbyMarble:floor,stageMarble:wood,stepMarble:ivory,
    stone:ivory,runner:clay('#f4dcae'),seatMark:clay('#d5b2a9')};
}

// Idle artwork is only attached while the stage has no live video.
export function clayLandscape(THREE) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=576;
  const ctx=canvas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,900,576);
  sky.addColorStop(0,'#92d7fa');sky.addColorStop(.58,'#e0d1ef');sky.addColorStop(1,'#ffe1b8');
  ctx.fillStyle=sky;ctx.fillRect(0,0,1024,576);
  const oval=(x,y,rx,ry,color)=>{
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  };
  oval(785,115,48,48,'#ffdf91');
  for(const [x,y] of [[115,135],[327,90],[820,195]]) {
    oval(x,y,52,14,'#fff6ec');oval(x-9,y-10,23,17,'#fff6ec');oval(x+14,y-6,20,14,'#fff6ec');
  }
  oval(160,625,520,236,'#a4c6c6');oval(920,630,540,270,'#a4b9ce');
  oval(386,675,600,222,'#b8cea8');oval(945,690,490,229,'#edc3b0');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
}

// Recessed garden windows on the two side walls, clear of the stage and its monitors.
export function addGardenWindows(THREE,scene) {
  const mural=document.createElement('canvas');mural.width=768;mural.height=640;
  const g=mural.getContext('2d'),sky=g.createLinearGradient(0,0,0,640);
  sky.addColorStop(0,'#77b8ef');sky.addColorStop(.65,'#cfe8f4');sky.addColorStop(1,'#ffdfa9');
  g.fillStyle=sky;g.fillRect(0,0,768,640);
  function oval(x,y,rx,ry,color){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fill();
  }
  for(const [x,y] of [[130,200],[380,100],[655,178]]){
    oval(x,y,58,11,'#f9f6ed');oval(x-14,y-8,24,14,'#fff8ee');oval(x+10,y-11,19,17,'#fff8ee');
  }
  for(const [offset,y,color] of [[0,405,'#9cb7d6'],[76,452,'#829ec3'],[154,496,'#759ca9']]){
    g.fillStyle=color;g.beginPath();g.moveTo(-130,640);
    for(let i=-1;i<8;i++){
      const x=i*142+offset;
      g.lineTo(x,y+20);g.quadraticCurveTo(x+68,y-106+(i%3)*15,x+78,y-86+(i%3)*15);
      g.lineTo(x+142,y+20);
    }
    g.lineTo(950,640);g.closePath();g.fill();
  }
  oval(125,630,450,175,'#9dbe91');oval(650,658,410,180,'#94b583');
  for(let i=0;i<14;i++){
    const x=(i*167)%780,y=490+(i*37)%140,r=10+(y-490)*.16;
    g.fillStyle='#a58161';g.fillRect(x-2,y,4,r*1.24);
    oval(x,y,r,r*1.18,i%2?'#79a777':'#a6bc78');
    oval(x-r*.24,y-r*.30,r*.65,r*.68,i%2?'#99bc84':'#c1ce89');
  }
  const texture=new THREE.CanvasTexture(mural);texture.colorSpace=THREE.SRGBColorSpace;
  const glass=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
  const rim=new THREE.MeshStandardMaterial({color:'#f0c39e',roughness:.82});
  const inset=new THREE.MeshStandardMaterial({color:'#af826e',roughness:.92});
  function arch(width,height){
    const r=width/2,shape=new THREE.Shape();
    shape.moveTo(-r,0);shape.lineTo(r,0);shape.lineTo(r,height-r);
    shape.absarc(0,height-r,r,0,Math.PI,false);shape.closePath();
    const geo=new THREE.ShapeGeometry(shape,32),p=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/width+.5,p.getY(i)/height);
    return geo;
  }
  const outer=arch(8.6,9.3),inner=arch(8.22,9.03),view=arch(7.95,8.8);
  const mullion=new THREE.BoxGeometry(.09,8.65,.13);
  const sill=new THREE.BoxGeometry(8.8,.24,.52);
  for(const side of [-1,1])for(const z of [-8.5,3.5]){
    const window=new THREE.Group();scene.add(window);
    window.position.set(side*15.77,5,z);window.rotation.y=-side*Math.PI/2;
    for(const [geo,mat,y,depth] of [[outer,rim,0,0],[inner,inset,.12,.03],[view,glass,.22,.06],
      [mullion,rim,4.54,.13],[sill,rim,.12,.18]]){
      const mesh=new THREE.Mesh(geo,mat);mesh.position.set(0,y,depth);window.add(mesh);
    }
  }
}
