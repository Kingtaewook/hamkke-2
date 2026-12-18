// Distances are in room units. Draw every face at its physical aspect ratio.
const styles = {
  soccer:['#f1f5d9','#d3e4b7','#273d2c','#547644','M39 24 A15 15 0 1 1 9 24 A15 15 0 1 1 39 24 M24 17 L31 22 L28 30 H20 L17 22 Z M24 17 V10 M31 22 L38 20 M28 30 L32 36 M20 30 L16 36 M17 22 L10 20'],
  dodge:['#e5f7f1','#bbdfd6','#24483e','#337d70','M38 24 A14 14 0 1 1 10 24 A14 14 0 1 1 38 24 M13 16 Q25 22 35 15 M11 28 Q23 36 37 26'],
  basket:['#fff1d4','#f3d0a1','#50301f','#a95c34','M39 24 A15 15 0 1 1 9 24 A15 15 0 1 1 39 24 M10 24 H38 M24 10 V38 M13 14 Q25 24 13 34 M35 14 Q23 24 35 34'],
  stairs:['#fff0d3','#edcca3','#4e392b','#8d6745','M8 35 H18 V27 H26 V19 H34 V11 H40 M10 22 L21 11 M12 11 H21 V20'],
  door: ['#e8f3dd','#c7dfc5','#193c35','#437360','M14 11 L28 11 L28 33 L14 33 Z M19 26 L22 26 M30 23 L40 23 M36 19 L40 23 L36 27'],
  book: ['#fff1cc','#f2cf9f','#512f21','#a95136','M7 12 Q15 9 24 15 Q33 9 41 12 V34 Q32 31 24 36 Q16 31 7 34 Z M24 15 V35'],
  booth:['#eaf0fa','#ccdbef','#27384e','#506d8b','M10 13 H38 M10 23 H38 M10 33 H38 M18 9 V17 M30 19 V27 M22 29 V37'],
  board:['#f1e9fe','#d8c9ec','#3d3350','#755b8f','M9 12 H39 V33 H9 Z M16 20 H32 M16 26 H27'],
  chat: ['#fff2d9','#f3d5a9','#493326','#985a37','M9 12 Q9 9 13 9 H35 Q39 9 39 14 V28 Q39 32 35 32 H23 L15 39 V32 H13 Q9 32 9 28 Z M16 20 H32']
};

export function plaqueTexture(THREE,text,width,height,style,anisotropy=1){
  const [top,bottom,ink,accent,icon]=styles[style];
  const canvas=document.createElement('canvas');
  canvas.height=176;canvas.width=Math.round(176*width/height);
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const rect=(x,y,b,d,r,fill)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,b,d,r);c.fill()};
  rect(1,5,w-2,h-6,36,accent);
  const enamel=c.createLinearGradient(0,0,0,h);enamel.addColorStop(0,top);enamel.addColorStop(1,bottom);
  rect(4,2,w-8,h-17,33,enamel);
  c.save();c.translate(24,27);c.scale(2.32,2.32);
  c.shadowColor='#59391f48';c.shadowBlur=4;c.shadowOffsetY=3;
  rect(0,0,48,48,15,accent);c.shadowColor='transparent';
  c.strokeStyle='#fffbec';c.lineWidth=3.4;c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(icon));c.restore();
  const left=156,space=w-left-24;
  let size=89;c.font='bold '+size+'px sans-serif';
  size=Math.min(size,Math.floor(size*space/Math.max(1,c.measureText(text).width)));
  c.font='bold '+size+'px sans-serif';c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
  c.fillText(text,left+space/2,h*.47);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=anisotropy;
  return texture;
}

export function lobbyPlaque(THREE,text,width,height,style,anisotropy=1){
  const texture=plaqueTexture(THREE,text,width,height,style,anisotropy);
  const accent=styles[style][3];
  const face=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.1,toneMapped:false}));
  // A rounded clay edge stays visible as visitors approach from the side.
  const a=width/2-.014,b=height/2-.014,r=Math.min(.1,b*.44),shape=new THREE.Shape();
  shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r);
  shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);shape.lineTo(-a+r,b);
  shape.quadraticCurveTo(-a,b,-a,b-r);shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);
  const edge=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.04,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:5}),new THREE.MeshStandardMaterial({color:accent,roughness:.85}));
  edge.position.z=-.055;face.add(edge);return face;
}
