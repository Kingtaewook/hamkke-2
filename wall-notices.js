// Only the meeting host publishes. Joining clients request the host's current notices.
window.wallNotices=(()=>{
  const names={
    front:'앞쪽',
    left:'왼쪽 하단',leftUpper:'왼쪽 상단',leftUpper2:'왼쪽 상단 2',
    right:'오른쪽 하단',rightUpper:'오른쪽 상단',rightUpper2:'오른쪽 상단 2',
    back:'뒤쪽 하단',backUpper:'뒤쪽 상단'
  };
  const storageKey='together-hall.host-wall-notices.v1';
  const boards=new Map();
  const host=()=>isAdmin&&role==='admin'&&!tour&&!ended;
  const capacity=key=>['front','left','right'].includes(key)?3:4;
  function normalize(key,value){
    if(!value||typeof value.text!=='string'||value.text.length>320)return null;
    const photos=value.photos??(typeof value.photo==='string'?(value.photo?[value.photo]:[]):null);
    if(!Array.isArray(photos)||photos.length>capacity(key)||!photos.every(p=>typeof p==='string'&&p.length<=250000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p)))return null;
    return {text:value.text,photos};
  }
  if(isAdmin)try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
    // Older side boards held four photos. Move their overflow into the new row.
    for(const side of ['left','right']){
      const previous=saved[side],upper=side+'Upper2';
      if(previous?.photos?.length===4&&!saved[upper]&&normalize(upper,previous)){
        saved[upper]={text:'',photos:previous.photos.slice(3)};
        saved[side]={text:previous.text,photos:previous.photos.slice(0,3)};
      }
    }
    for(const key of Object.keys(names)){const board=normalize(key,saved[key]);if(board)boards.set(key,board)}
  }catch{}
  const editor=$('wallEditor'),reader=$('wallReader'),location=$('wallLocation'),readLocation=$('wallReadLocation');
  for(const [key,name] of Object.entries(names))for(const select of [location,readLocation])select.add(new Option(name+' [사진 '+capacity(key)+'장]',key));
  function readContent(){
    const board=boards.get(readLocation.value);
    $('wallReadText').textContent=board?.text||(board?.photos.length?'':'등록된 공지가 없습니다.');
    const gallery=$('wallReadPhotos');gallery.replaceChildren();
    for(const [i,photo] of (board?.photos||[]).entries()){
      const img=new Image();img.alt='공지 사진 '+(i+1);img.src=photo;gallery.append(img);
    }
  }
  readLocation.onchange=readContent;
  function changed(key){readContent();window.dispatchEvent(new CustomEvent('wall-notice',{detail:key}))}
  function packet(key){return {type:'wall-notice',key,board:boards.get(key)||null}}
  const previousPublic=handlePublic;
  handlePublic=function(id,data){
    if(data?.type==='wall-notice')return;
    if(data?.type==='wall-notice-sync'){
      const member=members.get(id);if(host()&&member?.conn.open)for(const key of Object.keys(names))member.conn.send(packet(key));
      return;
    }
    previousPublic(id,data);
  };
  const previousReceive=receive;
  receive=function(data){
    if(data?.type==='wall-notice'){
      if(isAdmin||!Object.hasOwn(names,data.key)||ended)return;
      if(data.board===null)boards.delete(data.key);else {const board=normalize(data.key,data.board);if(!board)return;boards.set(data.key,board)}
      changed(data.key);return;
    }
    previousReceive(data);
    if(data?.type==='welcome'&&!isAdmin)send({type:'wall-notice-sync'});
  };
  let draftPhotos=[],generation=0;
  function preview(){
    const container=$('wallPreview');container.replaceChildren();
    draftPhotos.forEach((photo,i)=>{
      const item=document.createElement('div'),img=new Image(),remove=document.createElement('button');
      img.src=photo;img.alt='첨부 사진 '+(i+1);remove.type='button';remove.textContent=(i+1)+'번 사진 빼기';
      remove.onclick=()=>{if($('wallSave').disabled)return;draftPhotos.splice(i,1);preview()};
      item.append(img,remove);container.append(item);
    });
    const max=capacity(location.value);$('wallFile').multiple=max>1;
    $('wallFileLabel').textContent=max>1?'사진 첨부 ('+draftPhotos.length+'/'+max+'장)':'사진 첨부 (1장)';
    $('wallFile').disabled=max>1&&draftPhotos.length>=max;
  }
  function loadDraft(){
    generation++;const board=boards.get(location.value);
    $('wallText').value=board?.text||'';draftPhotos=[...(board?.photos||[])];preview();
    $('wallFile').value='';$('wallStatus').textContent='';$('wallSave').disabled=false;$('wallClear').disabled=!board;
  }
  location.onchange=loadDraft;
  editor.addEventListener('close',()=>generation++);
  async function encodePhoto(file){
    const url=URL.createObjectURL(file);
    try{
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error();
      const img=new Image();img.src=url;await img.decode();
      const scale=Math.min(1,1200/Math.max(img.width,img.height));
      const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
      let photo;
      do{const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
        photo=c.toDataURL('image/jpeg',.78);if(photo.length<=250000)break;
        c.width=Math.max(1,Math.floor(c.width*.75));c.height=Math.max(1,Math.floor(c.height*.75));
      }while(true);
      return photo;
    }finally{URL.revokeObjectURL(url)}
  }
  $('wallFile').onchange=async()=>{
    const files=Array.from($('wallFile').files);$('wallFile').value='';
    if(!files.length||!host())return;
    const max=capacity(location.value);
    if(files.length>(max===1?1:max-draftPhotos.length)){$('wallStatus').textContent='이 벽에는 최대 '+max+'장까지 게시할 수 있어요.';return}
    const seq=++generation;$('wallFile').disabled=true;$('wallSave').disabled=true;
    $('wallStatus').textContent='사진을 준비하고 있어요.';
    try{
      const added=[];for(const file of files){added.push(await encodePhoto(file));if(seq!==generation)return}
      draftPhotos=max===1?added:[...draftPhotos,...added];
      $('wallStatus').textContent='사진이 준비됐어요. 게시하기를 눌러 주세요.';
    }catch{if(seq===generation)$('wallStatus').textContent='20 MB 이하 JPG, PNG 또는 WebP 사진을 선택하세요.'}
    finally{if(seq===generation){preview();$('wallSave').disabled=false}}
  };
  function publish(board){
    if(!host())return;
    const key=location.value;const next=new Map(boards);
    if(board)next.set(key,board);else next.delete(key);
    try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(next)))}catch{$('wallStatus').textContent='브라우저에 저장할 수 없어 게시하지 못했어요.';return}
    if(board)boards.set(key,board);else boards.delete(key);
    changed(key);sendAll(packet(key));loadDraft();$('wallStatus').textContent=names[key]+(board?'에 게시했어요.':' 공지를 내렸어요.');
  }
  $('wallSave').onclick=()=>{const text=$('wallText').value.trim();if(text||draftPhotos.length)publish({text,photos:[...draftPhotos]});else $('wallStatus').textContent='안내문이나 사진을 추가하세요.'};
  $('wallClear').onclick=()=>publish(null);
  return {names,capacity,get:key=>boards.get(key),edit(){if(host()){loadDraft();editor.showModal()}},read(key){readLocation.value=key;readContent();reader.showModal()}};
})();
