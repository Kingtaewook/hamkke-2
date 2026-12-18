// World units are metres. Heights here are relative to the playing surface.
export const centre=35, endLine=10, radius=.29;
export const sports={soccer:'축구',dodge:'피구',basket:'농구'};
export function newBall(){return {x:0,y:radius,z:centre,vx:0,vy:0,vz:0,holder:''}}
export function advanceBall(b,dt,mode){
  if(b.holder||!(b.vx||b.vy||b.vz))return false;
  const lastX=b.x,lastY=b.y,lastZ=b.z;
  b.vy-=12*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  for(const side of [-1,1]){
    if(mode==='soccer'&&lastX*side<endLine&&b.x*side>=endLine){
      const t=(side*endLine-lastX)/(b.x-lastX);
      if(Math.abs(lastZ+(b.z-lastZ)*t-centre)<1.82&&lastY+(b.y-lastY)*t<1.97)return true;
    }
    if(mode==='basket'&&lastY>=2.6&&b.y<2.6){
      const t=(2.6-lastY)/(b.y-lastY);
      if(Math.hypot(lastX+(b.x-lastX)*t-side*9.5,lastZ+(b.z-lastZ)*t-centre)<.47)return true;
    }
  }
  if(b.y<=radius){
    b.y=radius;b.vy=b.vy < -1.05 ? -b.vy*.64 : 0;
    const drag=Math.exp(-(b.vy?.65:1.9)*dt);
    b.vx*=drag;b.vz*=drag;
    if(Math.hypot(b.vx,b.vz)<.12){b.vx=0;b.vz=0}
  }
  if(Math.abs(b.x)>11.7){b.x=Math.sign(b.x)*11.7;b.vx*=-.74}
  if(Math.abs(b.z-centre)>7){b.z=centre+Math.sign(b.z-centre)*7;b.vz*=-.74}
  return false;
}
export function launch(b,mode,dx,dz,power,aim){
  const len=Math.hypot(dx,dz)||1, strength=Math.min(1,Math.max(0,power||0));
  b.holder='';
  if(mode==='basket'){
    const x=aim?.x??(b.x+dx/len*7),z=aim?.z??(b.z+dz/len*7);
    const dist=Math.hypot(x-b.x,z-b.z),flight=Math.min(2.05,Math.max(.95,.8+dist*.073));
    b.vx=(x-b.x)/flight;b.vz=(z-b.z)/flight;b.vy=((aim?.y??1)-b.y)/flight+6*flight;
  }else{
    const speed=mode==='soccer'?9+10*strength:13+9*strength;
    b.vx=dx/len*speed;b.vz=dz/len*speed;b.vy=mode==='soccer'?2.7+strength*2.3:3.6+strength*3;
  }
}

// Distance to an upright avatar capsule across an entire simulation step.
export function flightHitsPlayer(from,to,p,reach=.46){
  const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y;
  const t=Math.min(1,Math.max(0,((p.x-from.x)*dx+(p.z-from.z)*dz)/(dx*dx+dz*dz||1)));
  const y=from.y+t*dy,base=p.y||0;
  return y>=base+.15&&y<=base+1.83&&Math.hypot(from.x+t*dx-p.x,from.z+t*dz-p.z)<=reach;
}
export function basketTarget(ball,side,make){
  // Displace ordinary misses beyond the rim while keeping the arc visible.
  const distance=Math.abs(ball.x-side*9.5);
  return {x:side*9.5,y:2.6,z:centre+(make?0:(ball.z>=centre?1:-1)*(.95+Math.min(.45,.025*distance)))};
}
export function ordinaryShot(shooter,chances,random=Math.random){
  let turn=chances.get(shooter);
  if(!turn||turn.count===5){turn={count:0,winning:Math.floor(random()*5)};chances.set(shooter,turn)}
  return turn.count++===turn.winning;
}
