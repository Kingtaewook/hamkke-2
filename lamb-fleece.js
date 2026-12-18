import * as THREE from './three.module.min.js';
// Cross-sections of the sculpted fleece cap: radii, height, tuft depth and phase.
const rings=[[0.00026,0.3,0.00022,0.00021,1.39997],[0.0346,0.29846,0.02898,0.01094,0.98978],[0.06835,0.29391,0.05726,0.02517,0.00791],[0.10094,0.28643,0.08456,0.02338,-0.97852],[0.13184,0.27614,0.11044,0.01596,-1.39979],[0.16051,0.26323,0.13446,0.0314,-1.01258],[0.18648,0.24789,0.15622,0.0508,-0.04054],[0.2093,0.2304,0.17534,0.03972,0.95492],[0.22859,0.21105,0.1915,0.0235,1.39885],[0.24404,0.19017,0.20444,0.04124,1.03484],[0.25536,0.1681,0.21393,0.06323,0.07314],[0.26239,0.14522,0.21981,0.04743,-0.9308],[0.26498,0.12192,0.22199,0.02616,-1.39714],[0.26312,0.09858,0.22042,0.04258,-1.05653],[0.25681,0.07561,0.21514,0.06337,-0.1057]];
export function fleeceGeometry(){
  const vertices=[],indices=[],segments=40;
  rings.forEach(([rx,y,rz,depth,phase],row)=>{
    for(let i=0;i<segments;i++){
      const angle=2*Math.PI*i/segments,tuft=1+depth*(.5+.5*Math.cos(8*angle+phase));
      vertices.push(rx*tuft*Math.cos(angle),y,.018+rz*tuft*Math.sin(angle));
      const a=row*segments+i,b=row*segments+(i+1)%segments;
      if(row<rings.length-1)indices.push(a,b,a+segments,b,b+segments,a+segments);
    }
  });
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));mesh.setIndex(indices);mesh.computeVertexNormals();return mesh;
}
