// Both the wooden lobby board and its flat preview show the same board coordinates.
const W=1440,H=900;
const faces={chalk:'ChalkErase',heejoy:'ChalkHeejoy',busan:'ChalkBusan',sun:'ChalkSun'};
const chalk={ivory:'#fff3d5',yellow:'#ffcd64',pink:'#ffb2b7',blue:'#9adfe6'};
const bound=(value,min,max)=>Math.max(min,Math.min(max,value));

function unpack(post){
  let data={};
  try{const body=JSON.parse(post.body);if(body&&typeof body==='object')data=body}catch{}
  const slot=Math.max(0,(Number(post.sequence)||1)-1)%24;
  return {post,data,
    x:bound(post.x??data.x??(25+slot%6*227),0,1200),
    y:bound(post.y??data.y??(28+Math.floor(slot/6)*212),0,680)};
}
function wrap(ctx,value,width){
  const lines=[];
  for(const paragraph of String(value??'').split('\n')){
    let line='';
    for(const ch of paragraph){
      if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line=''}
      line+=ch;
    }
    lines.push(line);
  }
  return lines;
}
function ink(ctx,data){
  const points=data.points;
  if(!Array.isArray(points)||!points.length)return;
  ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.strokeStyle=chalk[data.color]||chalk.ivory;
  ctx.beginPath();ctx.moveTo(...points[0]);
  if(points.length===1)ctx.lineTo(points[0][0]+.15,points[0][1]);
  for(const pt of points.slice(1))ctx.lineTo(...pt);
  ctx.stroke();
}
function feature(ctx,{post,data}){
  ctx.fillStyle='#f7efdc';ctx.fillRect(94,62,1252,776);
  ctx.fillStyle='#315549';ctx.fillRect(94,62,1252,155);
  ctx.save();
  ctx.scale(2,2);
  ctx.font='bold 18px ChalkBusan, serif';
  ctx.fillStyle='#fff1d3';
  ctx.fillText(post.title,78,59,555);
  ctx.font='18px ChalkBusan, serif';
  ctx.fillStyle='#233d32';
  let y=126;
  for(const line of wrap(ctx,data.text??post.body,555)){
    ctx.fillText(line,78,y);
    y+=line?25:10;
  }
  ctx.restore();
}

export function mountBoardSlides(canvas,onPaint=()=>{}){
  const ctx=canvas.getContext('2d');
  let slides=[],index=0,interval=null,frame=null,disposed=false;
  const images=new Map(),fonts=new Set();
  function refresh(){
    if(!disposed&&frame===null)frame=requestAnimationFrame(()=>{frame=null;paint()});
  }
  document.fonts?.load('18px ChalkBusan','말씀').then(refresh,()=>{});
  function getImage(url){
    if(!url)return null;
    if(!images.has(url)){
      const image=new Image();
      image.onload=refresh;images.set(url,image);image.src=url;
    }
    const image=images.get(url);
    return image.complete&&image.naturalWidth?image:null;
  }
  function note({post,data,x,y}){
    const size=bound(Number(data.size)||18,12,20);
    const family=Object.hasOwn(faces,data.font)?faces[data.font]:faces.chalk;
    if(!fonts.has(family)&&document.fonts){
      fonts.add(family);document.fonts.load('18px '+family,'함께').then(refresh,()=>{});
    }
    ctx.fillStyle=/^#[\da-f]{6}$/i.test(data.color)?data.color:chalk.ivory;
    ctx.save();ctx.beginPath();ctx.rect(x,y,224,210);ctx.clip();
    let top=y+4;
    const words=(s,bold)=>{
      ctx.font=(bold?'bold ':'')+size+'px '+family+', serif';
      for(const line of wrap(ctx,s,212)){ctx.fillText(line,x+6,top);top+=size*1.35}
    };
    if(data.heading!==false&&post.title)words(post.title,true);
    words(data.text??post.body,false);

    ctx.restore();
  }
  function card({post,data,x,y}){
    const imagePost=post.kind==='image';
    ctx.fillStyle=imagePost?'#fff8e9':'#e9dbf1';
    ctx.fillRect(x,y,209,202);ctx.fillStyle='#b66050';
    ctx.beginPath();ctx.arc(x+104,y+8,4,0,2*Math.PI);ctx.fill();
    ctx.save();ctx.beginPath();ctx.rect(x+10,y+15,189,178);ctx.clip();
    let top=y+16;
    if(imagePost){
      const image=getImage(post.imageURL||post.localURL);
      if(image){
        const scale=Math.min(183/image.naturalWidth,106/image.naturalHeight);
        const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
        ctx.drawImage(image,x+(209-w)/2,top+(106-h)/2,w,h);
      }
      top+=109;
    }
    ctx.fillStyle='#43382d';ctx.font='bold 18px ChalkBusan, serif';
    for(const line of wrap(ctx,post.title,181)){ctx.fillText(line,x+13,top);top+=19}
    if(!imagePost){
      ctx.font='18px ChalkBusan, serif';top+=4;
      for(const line of wrap(ctx,data.text??post.body,181)){ctx.fillText(line,x+13,top);top+=19}
    }
    if(imagePost){ctx.font='11px sans-serif';ctx.fillText(post.author||'',x+13,top+4)}
    ctx.restore();
  }
  function paint(){
    if(disposed)return;
    ctx.save();ctx.fillStyle='#28483d';ctx.fillRect(0,0,canvas.width,canvas.height);
    const scale=Math.min(canvas.width/W,canvas.height/H);
    ctx.translate((canvas.width-W*scale)/2,(canvas.height-H*scale)/2);ctx.scale(scale,scale);
    const surface=ctx.createRadialGradient(505,210,12,505,210,1130);
    surface.addColorStop(0,'#3b6256');surface.addColorStop(1,'#264439');
    ctx.fillStyle=surface;ctx.fillRect(0,0,W,H);ctx.textBaseline='top';
    const slide=slides[index];
    if(!slide){
      ctx.fillStyle='#fff3d5';ctx.font='48px serif';ctx.textAlign='center';
      ctx.fillText('칠판에 그림과 말씀을 남겨요',W/2,415);
    }else if(slide.verse)feature(ctx,slide.verse);
    else{
      for(const item of slide.items){
        if(item.post.kind==='note')note(item);
        else if(item.post.kind!=='stroke')card(item);
      }
      for(const item of slide.items)if(item.post.kind==='stroke')ink(ctx,item.data);
    }
    ctx.restore();onPaint();
  }
  function setPosts(posts){
    const current=slides[index]?.id,pages=new Map(),verses=[],urls=new Set();
    for(const post of [...posts].sort((a,b)=>a.sequence-b.sequence)){
      if(!['note','image','stroke','verse'].includes(post.kind))continue;
      const page=Number(post.page)||0,item=unpack(post);
      if(!pages.has(page))pages.set(page,[]);
      pages.get(page).push(item);
      if(post.kind==='verse')verses.push({id:'verse:'+post.post_id,verse:item});
      if(post.kind==='image')urls.add(post.imageURL||post.localURL);
    }
    for(const [url,image] of images)if(!urls.has(url)){image.onload=null;images.delete(url)}
    slides=[...pages.entries()].sort(([a],[b])=>a-b).map(([page,items])=>({id:'page:'+page,items})).concat(verses);
    index=Math.max(0,slides.findIndex(s=>s.id===current));
    if(slides.length>1&&interval===null)interval=setInterval(()=>{index=(index+1)%slides.length;paint()},5000);
    if(slides.length<2&&interval!==null){clearInterval(interval);interval=null}
    paint();
  }
  paint();
  return {setPosts,dispose(){
    disposed=true;clearInterval(interval);if(frame!==null)cancelAnimationFrame(frame);
    for(const image of images.values())image.onload=null;
    images.clear();
  }};
}
