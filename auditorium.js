import {lobbyPlaque} from './lobby-signs.js';
// The plan is shared by the built geometry, seat picker and ground-height calculation.
export const centreZ = -17.5;
const rowRise = .34;
const rowDepth = 3.55;
export const tiers = Array.from({length:5}, (_, i) => {
  const inner = 10 + i * rowDepth, outer = inner + rowDepth;
  return {row:i,inner,outer,angle:Math.min(1.03,Math.asin(13.8 / Math.max(13.8,outer))),height:rowRise*(i+1)};
});
export const seats = tiers.flatMap(tier => Array.from({length:10}, (_, i) => {
  const angle = (i-4.5) * tier.angle / 5.2, radius = tier.inner + rowDepth*.52;
  return {index:tier.row*10+i, row:tier.row, number:i+1,
    x:radius*Math.sin(angle), z:centreZ + radius*Math.cos(angle), sit:true};
}));
export const lobbyHeight=tiers[tiers.length-1].height;
export const ledges = Array.from({length:8}, (_,i) => ({
  x:-6.5 + i*1.65 + .072*i*(i-1), z:45.85 - (i%2)*.52, y:lobbyHeight+.58*(i+1), width:1.65-.11*i, depth:1.65-.10*i
}));
export function onSummit(x,y,z) {
  const top=ledges[ledges.length-1];
  return Math.abs(x-top.x)<=top.width/2 && Math.abs(z-top.z)<=top.depth/2 && Math.abs(y-top.y)<.015;
}
const aisleAngle = .039;
const halfRise = rowRise / 2;
const treadDepth = .48;
const lastTier = tiers[tiers.length-1];
export function floorAt(x,z) {
  if (z <= -13) return .12;
  if (z <= -12.4) return .06;
  const radius=Math.hypot(x,z-centreZ), angle=Math.abs(Math.atan2(x,z-centreZ));
  const tier=tiers.find(t=>radius>=t.inner && radius<t.outer && angle<=t.angle);
  if (tier) return angle<=aisleAngle && radius<tier.inner+treadDepth ? tier.height-halfRise : tier.height;
  if(z>=centreZ && radius>=lastTier.outer)return lobbyHeight;
  return 0;
}
export function supportAt(x,z,previousY) {
  const supports = ledges.filter(p => Math.abs(x-p.x)<=p.width/2 && Math.abs(z-p.z)<=p.depth/2 && p.y<=previousY+.025);
  return Math.max(floorAt(x,z), ...supports.map(p=>p.y));
}
export const danceNames = ['L을 가져가','크림치즈 허니','크리스 크로스','야채','셀카'];
export const reactionDuration = {wave:2100,cheer:1750};
export const actions = [...Object.keys(reactionDuration),'idle','shake','prayer','earnest',...danceNames.map((_,i)=>'dance'+(i+1))];
export function sanitize(value) {
  if (!value || typeof value !== 'object') return undefined;
  return {
    action:actions.includes(value.action) ? value.action : 'idle',
    since:Number.isSafeInteger(value.since) ? Math.max(0,Math.min(value.since,Date.now()+5000)) : 0,
    partner:typeof value.partner === 'string' ? value.partner.slice(0,150) : '',
    y:Number.isFinite(value.y) ? Math.min(8,Math.max(0,value.y)) : 0,
    warp:Number.isSafeInteger(value.warp) ? Math.max(0,value.warp) : 0,
    seq:Number.isSafeInteger(value.seq) ? Math.max(0,value.seq) : 0
  };
}
export function makeAuditorium(THREE,scene,box,mat,pickables,label,finish={}) {
  const wood=mat(0xc79e86), edge=new THREE.MeshBasicMaterial({color:0xe7be73});
  const carpet=finish.floor||mat(0x716b67), runner=finish.runner||mat(0x534d4b);
  function slab(inner,outer,left,right,height,surface) {
    const segments=Math.max(2,Math.ceil((right-left)*48));
    const points=[],triangles=[],faces=[],sideIndices=[];
    function vertex(r,a,y){return [Math.sin(a)*r,y,centreZ+Math.cos(a)*r]}
    function face(a,b) {
      const n=faces.length/3;
      faces.push(...a,...b,b[0],0,b[2],a[0],0,a[2]);
      sideIndices.push(n,n+1,n+2,n,n+2,n+3);
    }
    for(let i=0;i<=segments;i++){
      const angle=left+(right-left)*i/segments;
      const near=vertex(inner,angle,height),far=vertex(outer,angle,height);
      points.push(...near,...far);
      if(i){const n=i*2;triangles.push(n-2,n-1,n,n,n-1,n+1);
        const prev=left+(right-left)*(i-1)/segments;
        face(near,vertex(inner,prev,height));face(vertex(outer,prev,height),far);
      }
      if(i===0 || i===segments)face(near,far);
    }
    function mesh(coords,indices,material) {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.setIndex(indices);g.computeVertexNormals();
      const uv=[];for(let i=0;i<coords.length;i+=3)uv.push(coords[i]/4,coords[i+2]/4);
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      material.side=THREE.DoubleSide;
      const obj=new THREE.Mesh(g,material);scene.add(obj);obj.receiveShadow=true;return obj;
    }
    const top=mesh(points,triangles,surface);top.userData.floor=true;pickables.push(top);
    mesh(faces,sideIndices,wood);
  }
  for(const tier of tiers){
    const {inner,outer,angle,height}=tier;
    slab(inner,outer,-angle,-aisleAngle,height,carpet);
    slab(inner,outer,aisleAngle,angle,height,carpet);
    slab(inner,inner+treadDepth,-aisleAngle,aisleAngle,height-halfRise,runner);
    slab(inner+treadDepth,outer,-aisleAngle,aisleAngle,height,runner);
  }
  // Join the curved back row to the level lobby across the full hall width.
  const lobbyVertices=[],lobbyIndices=[];
  for(let i=0;i<=96;i++){
    const x=-16+i/3,front=centreZ+Math.sqrt(lastTier.outer**2-x*x);
    lobbyVertices.push(x,lobbyHeight,front,x,lobbyHeight,48);
    if(i){const n=i*2;lobbyIndices.push(n-2,n-1,n,n,n-1,n+1)}
  }
  const lobbyGeometry=new THREE.BufferGeometry();
  lobbyGeometry.setAttribute('position',new THREE.Float32BufferAttribute(lobbyVertices,3));lobbyGeometry.setIndex(lobbyIndices);lobbyGeometry.computeVertexNormals();
  const lobbyUv=[];for(let i=0;i<lobbyVertices.length;i+=3)lobbyUv.push(lobbyVertices[i]/4,lobbyVertices[i+2]/4);
  lobbyGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(lobbyUv,2));
  const lobby=new THREE.Mesh(lobbyGeometry,finish.floor||mat(0xa18a72));lobby.receiveShadow=true;lobby.userData.floor=true;scene.add(lobby);pickables.push(lobby);
  const stone=finish.seat||mat(0x4c453e);
  for(const s of seats) {
    const tile=new THREE.Mesh(new THREE.CircleGeometry(.83,32),stone);
    tile.rotation.x=-Math.PI/2;tile.position.set(s.x,floorAt(s.x,s.z)+.009,s.z);
    tile.userData.seat=s;scene.add(tile);pickables.push(tile);
  }
  for(const p of ledges) {
    box(p.width,.18,p.depth,p.x,p.y-.09,p.z,wood);
    box(p.width-.08,.032,.035,p.x,p.y-.03,p.z-p.depth/2,edge);
    box(.16,.18,48-p.z,p.x,p.y-.22,(p.z+48)/2,wood);
  }
  const sign=lobbyPlaque(THREE,'계단 오르기',2.85,.54,'stairs');
  sign.position.set(-6.5,lobbyHeight+2.15,47.55);sign.rotation.y=Math.PI;scene.add(sign);
}
