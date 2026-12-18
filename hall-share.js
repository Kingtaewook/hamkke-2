// Presenter and director control one deck maintained by the room host.
(() => {
  const dialog=document.createElement('dialog');
  dialog.className='hallDialog';
  dialog.innerHTML=`<div class="dialogHead"><h2>공유송출</h2><button data-done>닫기</button></div>
    <div class="shareTools"><button data-screen>내 화면 · PowerPoint 창</button>
    <section data-operator><label>이미지 · 이미지형 PPTX 추가 <input type="file" accept="image/png,image/jpeg,image/webp,.pptx" multiple></label>
    <p>이미지 또는 장마다 사진 한 장으로 구성된 PPTX를 추가하세요. 애니메이션이나 영상이 있다면 PowerPoint 슬라이드 쇼를 시작한 후 [내 PC 화면 공유]에서 슬라이드 쇼 창을 선택하세요.</p>
    <button data-prev>이전 장</button> <output>0 / 0</output> <button data-next>다음 장</button>
    <button data-air>슬라이드 송출</button></section><button data-direct>관리자 송출 화면 선택</button></div>`;
  document.body.append(dialog);
  const operator=dialog.querySelector('[data-operator]');
  const get=s=>dialog.querySelector(s)||operator.querySelector(s),deck=[],canvas=document.createElement('canvas');
  canvas.width=1280;canvas.height=720;
  const paint=canvas.getContext('2d');
  let page=0,stream=null,pending=0,knownCount=0;
  function status(){
    const state={type:'hall-deck-state',page,count:deck.length,preview:deck[page]?.src||''};
    display(state);if(presenterId)members.get(presenterId)?.conn.send(state);
  }
  function display(s){window.dispatchEvent(new CustomEvent('hall-deck-preview',{detail:s}));knownCount=s.count;get('output').textContent=(s.count?s.page+1:0)+' / '+s.count;get('[data-prev]').disabled=s.page<=0;get('[data-next]').disabled=s.page+1>=s.count;get('[data-air]').disabled=!s.count}
  function draw(){
    const img=deck[page];if(!img)return;
    paint.fillStyle='#171c1e';paint.fillRect(0,0,1280,720);
    const scale=Math.min(1280/img.width,720/img.height),w=img.width*scale,h=img.height*scale;
    paint.drawImage(img,(1280-w)/2,(720-h)/2,w,h);
  }
  function air(id){if(!deck.length)return;draw();if(!stream)stream=canvas.captureStream(5);sources.adminSlides={id:peer.id,stream};rememberPresenterTake(id,'adminSlides');chosen='adminSlides';updateOutput()}
  const oldHandle=handlePublic;
  let queue=Promise.resolve();
  handlePublic=function(id,d){
    if(!d||!['hall-deck-query','hall-deck-image','hall-deck-turn','hall-deck-air'].includes(d.type))return oldHandle(id,d);
    if(!isAdmin||ended||(id!==peer?.id&&(id!==presenterId||members.get(id)?.role!=='presenter')))return;
    if(d.type==='hall-deck-query'){status();return}
    if(d.type==='hall-deck-air'){air(id);return}
    if(d.type==='hall-deck-turn'){if(d.step!==1&&d.step!==-1)return;page=Math.max(0,Math.min(deck.length-1,page+d.step));draw();status();return}
    if(deck.length+pending>=40||typeof d.image!=='string'||d.image.length>280000||!d.image.startsWith('data:image/jpeg;base64,'))return;
    pending++;
    queue=queue.then(async()=>{const img=new Image();img.src=d.image;await img.decode();
      if(!ended&&(id===peer?.id||id===presenterId)){deck.push(img);draw();status()}
    }).catch(()=>toast('슬라이드를 읽을 수 없어요.')).finally(()=>pending--);
  };
  const oldReceive=receive;receive=function(d){if(d?.type==='hall-deck-state'){if(role==='presenter')display(d);return}oldReceive(d)};
  const presenterPanel=$('presenterPanel');
  const shareTools=dialog.querySelector('.shareTools');
  new MutationObserver(()=>{
    if(presenterPanel.open && role==='presenter'){
      $('presenterDeck').append(operator);operator.hidden=false;
      send({type:'hall-deck-query'});
    }else if(!dialog.open)shareTools.insertBefore(operator,get('[data-direct]'));
  }).observe(presenterPanel,{attributes:true,attributeFilter:['open']});
  window.turnPresenterSlide=step=>{
    if(role!=='presenter'||ended||tour||![-1,1].includes(step))return;
    send({type:'hall-deck-turn',step});
  };
  window.openHallShare=()=>{if(ended||tour)return;shareTools.insertBefore(operator,get('[data-direct]'));operator.hidden=role==='viewer';get('[data-direct]').hidden=true;get('[data-screen]').hidden=role!=='viewer';dialog.querySelector('h2').textContent=role==='viewer'?'내 화면 공유':'이미지·PPT 설정';
    if(role!=='viewer')send({type:'hall-deck-query'});if(!dialog.open)dialog.showModal()};
  get('[data-screen]').onclick=()=>{dialog.close();$(isAdmin?'adminOwnShare':role==='presenter'?'share-slides':'lapShare').click()};
  get('[data-direct]').onclick=()=>{dialog.close();if(!$('adminPanel').open)$('adminOpen').click()};
  get('[data-done]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(presenterPanel.open&&role==='presenter')$('presenterDeck').append(operator)});
  display({count:0,page:0});
  get('[data-prev]').onclick=()=>send({type:'hall-deck-turn',step:-1});
  get('[data-next]').onclick=()=>send({type:'hall-deck-turn',step:1});
  get('[data-air]').onclick=()=>send({type:'hall-deck-air'});
  async function pictureSlides(file){
    if(file.size>30*1024*1024)throw Error('PPTX는 30MB까지 선택해 주세요.');
    const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
    const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true),decoder=new TextDecoder();
    let end=bytes.length-22;
    while(end>=0&&end>=bytes.length-65557&&u32(end)!==0x06054b50)end--;
    if(end<0||u32(end)!==0x06054b50)throw Error('PPTX 파일을 읽지 못했어요.');
    const entries=new Map();let offset=u32(end+16);
    for(let i=0;i<u16(end+10);i++){
      if(u32(offset)!==0x02014b50)throw Error('PPTX 파일 구조를 확인해 주세요.');
      const n=u16(offset+28),name=decoder.decode(bytes.subarray(offset+46,offset+46+n));
      entries.set(name,{method:u16(offset+10),size:u32(offset+20),raw:u32(offset+24),at:u32(offset+42)});
      offset+=46+n+u16(offset+30)+u16(offset+32);
    }
    async function part(path){
      const e=entries.get(path);
      if(!e||e.raw>20*1024*1024||![0,8].includes(e.method))throw Error('지원하지 않는 PPTX 구성입니다.');
      const start=e.at+30+u16(e.at+26)+u16(e.at+28),blob=new Blob([bytes.subarray(start,start+e.size)]);
      if(!e.method)return blob;
      const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let total=0;
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>e.raw){await reader.cancel();throw Error('PPTX 압축 정보를 확인해 주세요.')}chunks.push(value)}
      return new Blob(chunks);
    }
    const xml=async p=>new DOMParser().parseFromString(await (await part(p)).text(),'application/xml');
    const tags=(doc,name)=>Array.from(doc.getElementsByTagNameNS('*',name));
    async function relations(p){
      const k=p.lastIndexOf('/')+1,doc=await xml(p.slice(0,k)+'_rels/'+p.slice(k)+'.rels');
      return new Map(tags(doc,'Relationship').filter(e=>e.getAttribute('TargetMode')!=='External').map(e=>[e.getAttribute('Id'),new URL(e.getAttribute('Target'),'https://package.invalid/'+p).pathname.slice(1)]));
    }
    const rel=await relations('ppt/presentation.xml'),order=tags(await xml('ppt/presentation.xml'),'sldId');
    if(!order.length||order.length>40)throw Error('PPTX는 1~40장까지 지원해요.');
    const pictures=[];
    for(const el of order){
      const path=rel.get(el.getAttribute('r:id')),slide=await xml(path),blips=tags(slide,'blip');
      if(blips.length!==1||['sp','graphicFrame','cxnSp','grpSp','timing'].some(t=>tags(slide,t).length))throw Error('이 PPT는 텍스트·도형이 포함돼 있어요. PowerPoint 창을 공유해 주세요.');
      const target=(await relations(path)).get(blips[0].getAttribute('r:embed'));
      if(!target||!/[.](?:jpe?g|png|webp)$/i.test(target))throw Error('PPT 안의 이미지 형식을 확인해 주세요.');
      pictures.push(target);
    }
    return pictures.map(path=>()=>part(path));
  }
  get('input').onchange=async e=>{
    const input=e.target,files=Array.from(input.files);input.disabled=true;
    try{const pages=[];for(const file of files){if(/[.]pptx$/i.test(file.name))pages.push(...await pictureSlides(file));else pages.push(()=>file)}if(pages.length+knownCount>40)throw Error('이미지 슬라이드는 40장까지 추가할 수 있어요.');
      for(const read of pages){
        const file=await read();if(file.size>20*1024*1024)throw Error('이미지 한 장은 20MB까지 선택해 주세요.');
        const bitmap=await createImageBitmap(file),frame=document.createElement('canvas');
        let scale=Math.min(1,1280/bitmap.width,720/bitmap.height),image;
        do{frame.width=Math.max(1,Math.round(bitmap.width*scale));frame.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=frame.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,frame.width,frame.height);ctx.drawImage(bitmap,0,0,frame.width,frame.height);image=frame.toDataURL('image/jpeg',.8);scale*=.75}while(image.length>280000);
        bitmap.close();send({type:'hall-deck-image',image});
      }
    }catch(error){toast(error.message||'이미지를 읽을 수 없어요.')}finally{input.value='';input.disabled=false}
  };
  window.hallDeck={
    open:()=>window.openHallShare(),
    turn:step=>send({type:'hall-deck-turn',step}),
    air:()=>send({type:'hall-deck-air'}),
    get count(){return knownCount}
  };
  const baseCleanup=cleanup;
  cleanup=function(){
    deck.length=0;
    stream?.getTracks().forEach(track=>track.stop());
    baseCleanup();
  };
})();
