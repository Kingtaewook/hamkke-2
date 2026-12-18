import {roundedPanel} from './chapel-finish.js';

export function mountStageSpeakers(THREE,scene,pickables) {
  const finish=color=>new THREE.MeshStandardMaterial({color,roughness:.76});
  const walnut=finish(0x855a51), fabric=finish(0x39323b), rubber=finish(0x292631);
  const cone=finish(0x685967), brass=finish(0xe0b78c);
  const pilot=new THREE.MeshStandardMaterial({color:0xa9b9a2,emissive:0x8fc6a2,emissiveIntensity:0});
  const movable=[];
  for(const x of [-10.7,10.7]){
    const cabinet=new THREE.Group();
    cabinet.position.set(x,7.75,-17.05);
    cabinet.rotation.y=x<0?.13:-.13;
    scene.add(cabinet);
    function part(geometry,material,y,z){
      const mesh=new THREE.Mesh(geometry,material);
      mesh.position.set(0,y,z);
      cabinet.add(mesh);
      return mesh;
    }
    const shell=part(roundedPanel(THREE,1.57,2.75,.56,.18),walnut,0,0);
    shell.userData.speaker=true;
    pickables.push(shell);
    part(roundedPanel(THREE,1.40,2.57,.08,.15),fabric,0,.31);
    for(const [radius,y] of [[.50,-.43],[.29,.64]]){
      part(new THREE.TorusGeometry(radius,.052,10,36),brass,y,.392);
      part(new THREE.TorusGeometry(radius*.83,.067,10,36),rubber,y,.403);
      const diaphragm=part(new THREE.SphereGeometry(radius*.81,24,14),cone,y,.399);
      diaphragm.scale.z=.19;
      const cap=part(new THREE.SphereGeometry(radius*.35,20,12),rubber,y,.46);
      cap.scale.z=.45;
      movable.push([diaphragm,.399],[cap,.46]);
    }
    part(new THREE.SphereGeometry(.044,12,8),pilot,-1.1,.38);
  }
  let envelope=0;
  return function update(level,dt,time){
    const input=Number.isFinite(level)?Math.min(1,Math.max(0,level)):0;
    envelope+=(input-envelope)*(1-Math.exp(-dt*(input>envelope?25:10)));
    const travel=envelope*(.06+.075*Math.sin(time*.075));
    for(const [mesh,rest] of movable)mesh.position.z=rest+travel;
    pilot.emissiveIntensity=envelope*2;
  };
}
