export function mountWallNotices(THREE,scene,pickables,notices){
  const positions={
    front:[0,2.4,-17.45,0],
    left:[-14.92,5.4,1.5,Math.PI/2],leftUpper:[-14.92,11.4,1.5,Math.PI/2],leftUpper2:[-14.92,17.4,1.5,Math.PI/2],
    right:[14.92,5.4,1.5,-Math.PI/2],rightUpper:[14.92,11.4,1.5,-Math.PI/2],rightUpper2:[14.92,17.4,1.5,-Math.PI/2],
    back:[0,9.6,47.35,Math.PI],backUpper:[0,15.6,47.35,Math.PI]
  };
  for(const [key,[x,y,z,rotation]] of Object.entries(positions)){
    const panelWidth=notices.capacity(key)*6.9125;
    const panelHeight=key==='front'?3.6:5.4;
    const canvas=document.createElement('canvas');canvas.height=500;
    canvas.width=Math.round(canvas.height*panelWidth/panelHeight);
    const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(panelWidth,panelHeight),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));
    mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.userData.wallNotice=key;scene.add(mesh);
    let revision=0;
    function render(){
      const ticket=++revision,board=notices.get(key);
      mesh.visible=!!board;const index=pickables.indexOf(mesh);
      if(!board){if(index>=0)pickables.splice(index,1);return}
      if(index<0)pickables.push(mesh);
      const width=canvas.width,contentWidth=width-88;
      ctx.fillStyle='#ba9165';ctx.fillRect(0,0,width,500);
      ctx.fillStyle='#fff1d5';ctx.fillRect(7,7,width-14,486);
      ctx.fillStyle='#2c4940';ctx.fillRect(13,13,width-26,474);
      ctx.fillStyle='#edc58c';ctx.fillRect(40,37,8,28);
      ctx.fillStyle='#fff1d5';ctx.font='bold 24px sans-serif';ctx.textAlign='left';ctx.fillText('모임 공지',62,60);
      const available=board.photos.length?Math.floor(contentWidth/(board.photos.length+1)):contentWidth;
      if(board.text){
        let size=78,lines=[];
        for(;size>=16;size-=2){
          ctx.font='bold '+size+'px sans-serif';lines=[];
          for(const paragraph of board.text.split('\n')){
            let line='';for(const ch of paragraph){if(line&&ctx.measureText(line+ch).width>available){lines.push(line);line=''}line+=ch}lines.push(line);
          }
          if(lines.length*size*1.35<366||size===16)break;
        }
        ctx.fillStyle='#fff6e5';const limit=Math.floor(366/(size*1.35));
        const top=90+(366-Math.min(limit,lines.length)*size*1.35)/2+size;
        lines.slice(0,limit).forEach((line,i)=>ctx.fillText(i===limit-1&&lines.length>limit?line+'…':line,44,top+i*size*1.35,available));
      }
      texture.needsUpdate=true;
      const start=board.text?44+available+20:36;
      const slot=(width-28-start)/Math.max(1,board.photos.length);
      board.photos.forEach((photo,i)=>{
        const img=new Image();img.onload=()=>{
          if(ticket!==revision)return;
          const w=slot-10,h=364,scale=Math.min(w/img.width,h/img.height);
          const dw=scale*img.width,dh=scale*img.height;
          ctx.drawImage(img,start+i*slot+(slot-dw)/2,90+(364-dh)/2,dw,dh);texture.needsUpdate=true;
        };img.src=photo;
      });
    }
    window.addEventListener('wall-notice',e=>{if(e.detail===key)render()});render();
  }
}
