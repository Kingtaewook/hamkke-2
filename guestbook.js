// All channels in a meeting share one D1 board. Channel departure never clears it.
(() => {
  const dialog = document.createElement('dialog');
  dialog.id = 'lobbyGuestbook';
  dialog.className = 'hallDialog';
  dialog.setAttribute('aria-labelledby', 'guestbookTitle');
  dialog.innerHTML = `
    <div class="chalkHeader"><div><h2 id="guestbookTitle">우리들의 칠판</h2><p>함께 쓴 내용은 모임이 끝날 때까지 남아요.</p></div><button type="button" data-close-board aria-label="칠판 닫기">닫기</button></div>
    <nav class="chalkPages" aria-label="칠판 장 선택"><span>칠판</span><div data-pages></div><button type="button" data-slideshow>▷ 미리보기</button></nav>
    <div class="chalkTools" role="toolbar" aria-label="칠판 도구">
      <button type="button" data-mode="pan" aria-pressed="true">✥ 이동</button>
      <button type="button" data-mode="pen" aria-pressed="false">✎ 손글씨</button>
      <button type="button" data-mode="erase" aria-pressed="false">▱ 지우개</button><button type="button" data-clear hidden>이 장 지우기</button>
      <div data-colors hidden aria-label="분필 색상"></div>
      <button type="button" data-note>＋ 메모</button><button type="button" data-image>▧ 이미지</button>
      <button type="button" data-verse>✧ 말씀카드</button>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file hidden>
    </div>
    <div class="chalkPort"><div class="chalkSurface" tabindex="0" aria-label="공동 칠판. 손글씨 도구로 그리거나 메모와 이미지를 놓으세요">
      <div class="chalkPins"></div><svg class="chalkInk" viewBox="0 0 1440 900" aria-hidden="true"></svg>
    </div></div>
    <form hidden class="chalkComposer" aria-label="칠판 글쓰기">
      <div class="chalkComposerTop"><h3>칠판에 글쓰기</h3><button type="button" data-cancel-note aria-label="글쓰기 닫기">닫기</button></div>
      <label>제목 <small>(선택)</small><input name="subject" maxlength="80"></label>
      <label>글<textarea name="body" maxlength="1600" rows="3"></textarea></label>
      <div class="chalkTypeControls">
        <label>글꼴<select name="typeface"><option value="chalk">학교안심 칠판지우개</option><option value="heejoy">히조이체</option><option value="busan">부산단디명조</option><option value="sun">순바탕</option></select></label>
        <label>크기<select name="typeSize"><option>12</option><option>14</option><option>16</option><option selected>18</option><option>20</option></select></label>
        <label>글자색<input type="color" name="typeColor" value="#fff3d5"></label>
      </div>
      <div class="chalkSample" aria-label="글 미리보기"><strong></strong><p></p></div>
      <div><button type="submit">칠판에 쓰기</button></div>
    </form>
    <footer class="chalkFoot"><span data-status role="status"></span><button type="button" data-place hidden>보이는 곳에 놓기</button><button type="button" data-retry hidden>저장 다시 시도</button></footer>`;
  document.body.append(dialog);
  const find=q=>dialog.querySelector(q),form=find('form'),status=find('[data-status]');
  const port=find('.chalkPort'),surface=find('.chalkSurface'),pins=find('.chalkPins'),ink=find('.chalkInk');
  let generation='',started=false,starting=null,interval=null,closing=false,lastPreview=null;
  let after=0,reading=null,timer=null,mode='pan',color='ivory',activeStroke=null,placement=null,notePoint=null;
  const pending=new Map(),rendered=new Map(),palette={ivory:'#fff3d5',yellow:'#ffcd64',pink:'#ffb2b7',blue:'#9adfe6'};
  const localPosts=[];
  let selectedPage=1,cardDrag=null,slidesQueued=false,slidePlayer=null;
  const slideDialog=document.createElement('dialog');slideDialog.className='chalkShow';
  slideDialog.setAttribute('aria-label','칠판 슬라이드 미리보기');
  slideDialog.innerHTML='<header><strong>칠판 미리보기</strong><button type="button">닫기</button></header><canvas width="1440" height="900" aria-label="칠판과 말씀카드 미리보기"></canvas>';
  document.body.append(slideDialog);
  slideDialog.querySelector('button').onclick=()=>slideDialog.close();
  slideDialog.onclose=()=>{slidePlayer?.dispose();slidePlayer=null};
  find('[data-slideshow]').onclick=async()=>{
    try{
      const {mountBoardSlides}=await import('./board-slides.js');
      if(!dialog.open||slideDialog.open)return;
      slideDialog.showModal();
      slidePlayer=mountBoardSlides(slideDialog.querySelector('canvas'));
      slidePlayer.setPosts([...posts.values()]);
    }catch{if(slideDialog.open)slideDialog.close();status.textContent='미리보기를 불러오지 못했어요. 다시 눌러 주세요.'}
  };
  const posts=new Map();
  function sendSlides(){
    slidesQueued=false;slidePlayer?.setPosts([...posts.values()]);
    window.dispatchEvent(new CustomEvent('hall-board-slides',{detail:{posts:[...posts.values()]}}));
  }
  function slidesChanged(){if(!slidesQueued){slidesQueued=true;queueMicrotask(sendSlides)}}
  window.addEventListener('hall-board-slides-request',slidesChanged);
  function tagPage(node,page){
    node.dataset.page=page;node.toggleAttribute('hidden',page!==selectedPage);
  }
  function changePage(page){
    if(activeStroke||cardDrag)return;
    selectedPage=page;
    for(const b of find('[data-pages]').children)b.setAttribute('aria-pressed',String(Number(b.dataset.page)===page));
    for(const node of rendered.values())tagPage(node,Number(node.dataset.page)||1);
    form.hidden=true;setMode('pan');port.scrollTo(0,0);
    status.textContent=page+'장';
  }
  for(let page=1;page<=5;page++){
    const b=document.createElement('button');b.type='button';b.textContent=page+'장';b.dataset.page=page;
    b.setAttribute('aria-pressed',String(page===1));b.onclick=()=>changePage(page);find('[data-pages]').append(b);
  }
  const current = () => !tour && !ended && !!code && (isAdmin ? !!peer?.open : !!conn?.open);
  const context = () => roomPlan.guestbookContext();
  function versePost(post){
    if(post.kind!=='verse')return post;
    const prefix='오늘의 말씀카드 · ';
    const reference=post.title?.startsWith(prefix)?post.title.slice(prefix.length):'';
    return {...post,title:(post.author||'참여자')+'의 말씀카드',
      body:reference?reference+'\n'+post.body:post.body};
  }
  function preview(data) {
    const titles=data.posts.slice(0,3).map(p=>versePost(p).title);
    event('hall-guestbook-preview',{titles});
    if (isAdmin && JSON.stringify(titles)!==lastPreview) {
      lastPreview=JSON.stringify(titles);
      sendAll({type:'guestbook-preview',titles});
    }
  }
  function finishLocal() {
    if (ended) return;
    if (isAdmin) sendAll({type:'end'});
    if (dialog.open) dialog.close();
    window.setTimeout(() => {if (!ended) cleanup()},180);
  }
  function accept(g) {
    if (generation && generation !== g) {finishLocal(); throw Error('이 모임은 종료됐어요.')}
    generation = g;
  }
  async function post(data) {
    const res = await fetch('/api/guestbook',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
    if (res.status === 410) {finishLocal(); throw Error('모임이 종료됐어요.')}
    if (!res.ok) throw Error('처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return res.json();
  }
  async function initialize() {
    if (generation || !current()) return;
    if (!starting && isAdmin) {
      const {rooms,token,size} = context();
      starting = post({action:'open',rooms,token,size}).then(data => accept(data.generation))
        .finally(() => {starting=null});
    }
    if (starting) await starting;
  }
  async function read(extra={}) {
    const query = new URLSearchParams({rooms:context().rooms.join(','),...extra});
    const res = await fetch('/api/guestbook?'+query,{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if (res.status === 410 && generation) finishLocal();
    if (!res.ok) throw Error(res.status===404?'방명록이 열리기를 기다리는 중이에요.':res.status===410?'모임이 종료됐어요.':'방명록을 불러오지 못했어요.');
    const data = await res.json(); accept(data.generation); return data;
  }
  const bound=(n,max)=>Math.min(max,Math.max(0,n));
  function imageURL(id,download=false){
    const query=new URLSearchParams({rooms:context().rooms.join(','),generation,id});
    if(download)query.set('download','1');
    // GitHub Pages(정적 호스팅)에서는 저장해 둔 그림을 data URL로 보여 줍니다.
    if(window.HAMKKE_API?.isLocal && generation){
      return window.HAMKKE_API.imageDataURL(generation,id)||'';
    }
    return '/api/board-image?'+query;
  }
  function line(points,tint){
    const node=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    node.setAttribute('stroke',palette[tint]||palette.ivory);
    ink.append(node);plot(node,points);return node;
  }
  function plot(node,points){
    const coords=points.map(p=>p.join(','));
    if(coords.length===1)coords.push((points[0][0]+.15)+','+points[0][1]);
    node.setAttribute('points',coords.join(' '));
  }
  const chalkFaces={chalk:'ChalkErase',heejoy:'ChalkHeejoy',busan:'ChalkBusan',sun:'ChalkSun'};
  function styleNote(node,style={}){
    const family=Object.hasOwn(chalkFaces,style.font)?chalkFaces[style.font]:chalkFaces.chalk;
    node.style.fontFamily=family+', serif';
    node.style.fontSize=Math.min(20,Math.max(12,parseInt(style.size,10)||18))+'px';
    node.style.color=typeof style.color==='string'&&/^#[0-9a-f]{6}$/i.test(style.color)?style.color:'#fff3d5';
  }
  function noteStyle(){
    return {font:form.elements.typeface.value,size:Number(form.elements.typeSize.value),color:form.elements.typeColor.value};
  }
  function previewNote(){
    const sample=find('.chalkSample');
    const heading=form.elements.subject.value.trim(),text=form.elements.body.value.trim();
    sample.querySelector('strong').textContent=heading;
    sample.querySelector('p').textContent=text||(!heading?'칠판에 남길 글을 써 보세요.':'');
    styleNote(sample,noteStyle());
  }
  form.addEventListener('input',()=>{form.elements.body.setCustomValidity('');previewNote()});
  function render(raw){
    const p=versePost(raw);
    const page=Number(p.page)||1;
    if(p.kind==='move'){
      const {target,x,y}=JSON.parse(p.body);const card=rendered.get(target),entry=posts.get(target);
      if(card&&entry){card.style.left=x+'px';card.style.top=y+'px';entry.x=x;entry.y=y;slidesChanged()}
      return;
    }
    if(p.kind==='erase'){if(Number(rendered.get(p.body)?.dataset.page)===page)removeItem(p.body);return}
    if(p.kind==='clear'){clearThrough(Number(p.body),page);return}
    posts.set(p.post_id,{...p,page,...(p.kind==='image'?{imageURL:p.localURL||imageURL(p.post_id)}:{})});slidesChanged();
    if(rendered.has(p.post_id)){rendered.get(p.post_id).dataset.sequence=p.sequence;return}
    let data={};try{data=JSON.parse(p.body)||{}}catch{}
    if(p.kind==='stroke'){
      if(!Array.isArray(data.points))return;
      const node=line(data.points,data.color);node.dataset.postId=p.post_id;node.dataset.sequence=p.sequence;
      tagPage(node,page);rendered.set(p.post_id,node);return;
    }
    const card=document.createElement('article');card.className='chalkCard '+p.kind;
    const slot=(p.sequence-1)%24;
    card.style.left=bound(Number.isFinite(data.x)?data.x:25+slot%6*227,1200)+'px';
    card.style.top=bound(Number.isFinite(data.y)?data.y:28+Math.floor(slot/6)*212,680)+'px';
    const title=document.createElement('strong'),author=document.createElement('small');
    title.textContent=p.title;author.textContent=p.author;
    if(p.kind==='image'){
      const img=new Image();img.alt=p.title;img.loading='lazy';img.src=p.localURL||imageURL(p.post_id);
      const link=document.createElement('a');link.textContent='원본 다운로드';link.download=data.file||p.title;
      link.href=p.localURL||imageURL(p.post_id,true);card.append(img,title,link,author);
    }else{
      const body=document.createElement('p');body.textContent=typeof data.text==='string'?data.text:p.body;
      if(p.kind==='note'){
        styleNote(card,data);
        if(data.heading!==false)card.append(title);
        if(body.textContent)card.append(body);
        card.title=p.author;
      }else{card.append(title,body)}
    }
    if(p.kind==='verse'){
      const handle=document.createElement('button');handle.type='button';handle.className='verseGrip';handle.textContent='⠿ 이동';handle.title='끌어 옮기기 · 방향키로 옮기기';
      handle.onkeydown=e=>{
        const step=e.shiftKey?30:10,dirs={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
        if(!dirs[e.key])return;e.preventDefault();
        saveMove(card,bound(card.offsetLeft+dirs[e.key][0],1200),bound(card.offsetTop+dirs[e.key][1],680));
      };
      card.prepend(handle);
    }
    tagPage(card,page);card.dataset.postId=p.post_id;card.dataset.sequence=p.sequence;pins.append(card);rendered.set(p.post_id,card);
  }
  async function sync(){
    if(reading||tour||!current())return reading;
    reading=(async()=>{
      await initialize();
      let page;
      do{
        page=await read({after:String(after)});
        for(const p of page.posts){render(p);after=p.sequence}
      }while(page.more&&current());
    })().catch(e=>{status.textContent=e.message}).finally(()=>{reading=null});
    return reading;
  }
  function open(){
    find('[data-clear]').hidden=!(isAdmin||tour);
    if(!dialog.open)dialog.showModal();
    status.textContent=tour?'둘러보기에서 그린 내용은 이 기기에서만 보여요.':'';
    sync();clearInterval(timer);timer=setInterval(sync,2000);
  }
  dialog.addEventListener('close',()=>{clearInterval(timer);timer=null});
  function center(){
    return {x:bound(Math.round(port.scrollLeft+port.clientWidth*.45-70),1200),
            y:bound(Math.round(port.scrollTop+port.clientHeight*.4),680)};
  }
  async function writeEntry(entry){
    entry={page:selectedPage,...entry};
    if(!tour&&!current())throw Error('모임에 입장한 뒤 게시해 주세요.');
    if(tour){
      const item={...entry,author:name||'방문자',post_id:entry.id,sequence:localPosts.length+1};
      localPosts.push(item);render(item);return;
    }
    await initialize();if(!generation)await read({peek:'1'});
    await post({...entry,rooms:context().rooms,action:'post',generation,author:name||'참여자'});
    if(dialog.open)await sync();
    if(entry.kind!=='stroke')read({peek:'1'}).then(preview).catch(()=>{});
  }
  function setMode(next){
    mode=next;surface.classList.toggle('erasing',mode==='erase');surface.classList.toggle('drawing',mode==='pen');
    for(const b of dialog.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    find('[data-colors]').hidden=mode!=='pen';
    if(next!=='place'){placement=null;find('[data-place]').hidden=true}
  }
  async function persist(id,save){
    pending.set(id,save);
    try{await save();pending.delete(id);status.textContent='칠판에 저장했어요.'}
    catch(e){status.textContent=e.message||'저장하지 못했어요.'}
    find('[data-retry]').hidden=!pending.size;
  }
  for(const b of dialog.querySelectorAll('[data-mode]'))b.onclick=()=>{setMode(b.dataset.mode);status.textContent=mode==='pen'?'손가락이나 마우스로 칠판에 그려 주세요.':mode==='erase'?'지울 선이나 카드를 눌러 주세요.':''};
  for(const [key,label] of Object.entries({ivory:'아이보리',yellow:'노랑',pink:'분홍',blue:'하늘'})){
    const b=document.createElement('button');b.type='button';b.title=b.ariaLabel=label+' 분필';b.style.background=palette[key];
    b.setAttribute('aria-pressed',String(key===color));b.onclick=()=>{color=key;for(const child of b.parentNode.children)child.setAttribute('aria-pressed',String(child===b))};
    find('[data-colors]').append(b);
  }
  const point=e=>{const r=surface.getBoundingClientRect();return [bound(Math.round((e.clientX-r.left)/r.width*1440),1440),bound(Math.round((e.clientY-r.top)/r.height*900),900)]};
  function placeAt(p){
    const action=placement;setMode('pan');if(action)action(p);
  }
  function selectSpot(action){
    setMode('place');placement=action;find('[data-place]').hidden=false;
    status.textContent='칠판에서 붙일 위치를 눌러 주세요.';
  }
  find('[data-place]').onclick=()=>placeAt(center());
  function removeItem(id){
    const node=rendered.get(id);
    if(!node)return;
    const url=node.querySelector('img')?.src;
    if(url?.startsWith('blob:'))URL.revokeObjectURL(url);
    node.remove();rendered.delete(id);posts.delete(id);slidesChanged();
  }
  function clearThrough(limit,page){
    for(const [id,node] of rendered)if(Number(node.dataset.page)===page&&Number(node.dataset.sequence)<=limit)removeItem(id);
  }
  async function erase(action,params){
    try{
      if(!tour){
        await initialize();if(!generation)await read({peek:'1'});
        const {rooms,token,size}=context();
        await post({rooms,generation,id:crypto.randomUUID(),action,...params,...(action==='clear'?{token,size}:{})});
        read({peek:'1'}).then(preview).catch(()=>{});
      }
      if(action==='clear')clearThrough(params.through,params.page);else removeItem(params.target);
      status.textContent='칠판에서 지웠어요.';
    }catch(error){status.textContent=error.message}
  }
  find('[data-clear]').onclick=()=>{
    const through=tour?localPosts.length:after;
    if(through && confirm(selectedPage+'장의 그림과 카드를 모두 지울까요?'))erase('clear',{through,page:selectedPage});
  };
  surface.addEventListener('click',e=>{if(mode==='erase'){e.preventDefault();e.stopPropagation()}},true);
  async function saveMove(card,x,y){
    const target=card.dataset.postId,page=Number(card.dataset.page),id=crypto.randomUUID();
    if(tour){render({kind:'move',page,body:JSON.stringify({target,x,y})});return}
    try{
      await post({action:'move',id,target,page,x,y,rooms:context().rooms,generation});
      if(reading)await reading;
      await sync();
    }catch(error){
      const entry=posts.get(target),slot=(Number(card.dataset.sequence)-1)%24;
      if(entry){card.style.left=(entry.x??25+slot%6*227)+'px';card.style.top=(entry.y??28+Math.floor(slot/6)*212)+'px'}
      status.textContent=error.message;
    }
  }
  let dragging=null;
  surface.onpointerdown=e=>{
    const verse=e.target.closest('.chalkCard.verse');
    if(mode==='pan'&&verse&&!cardDrag&&e.button===0&&(e.pointerType==='mouse'||e.target.closest('.verseGrip,strong'))){
      cardDrag={id:e.pointerId,card:verse,x:e.clientX,y:e.clientY,left:verse.offsetLeft,top:verse.offsetTop};
      surface.setPointerCapture(e.pointerId);e.preventDefault();return;
    }
    if(mode==='erase'){
      e.preventDefault();
      const offsets=[[0,0],[-4,0],[4,0],[0,-4],[0,4]];
      for(const [dx,dy] of offsets){
        const node=document.elementFromPoint(e.clientX+dx,e.clientY+dy)?.closest('[data-post-id]');
        if(node&&surface.contains(node)){if(!pending.has(node.dataset.postId))erase('erase',{target:node.dataset.postId,page:Number(node.dataset.page)||1});break}
      }
      return;
    }
    if(mode==='pan'&&e.pointerType==='mouse'&&e.button===0&&!e.target.closest('.chalkCard')){
      dragging={id:e.pointerId,x:e.clientX,y:e.clientY,left:port.scrollLeft,top:port.scrollTop};
      surface.setPointerCapture(e.pointerId);e.preventDefault();return;
    }
    if(mode==='place'){const [x,y]=point(e);e.preventDefault();placeAt({x:bound(x,1200),y:bound(y,680)});return}
    if(mode!=='pen'||activeStroke||e.button!==0)return;
    const points=[point(e)];activeStroke={pointer:e.pointerId,points,color,node:line(points,color)};
    surface.setPointerCapture(e.pointerId);e.preventDefault();
  };
  surface.onpointermove=e=>{
    if(cardDrag?.id===e.pointerId){
      const d=cardDrag;d.card.style.left=bound(Math.round(d.left+e.clientX-d.x),1200)+'px';d.card.style.top=bound(Math.round(d.top+e.clientY-d.y),680)+'px';return;
    }
    if(dragging?.id===e.pointerId){port.scrollTo(dragging.left+dragging.x-e.clientX,dragging.top+dragging.y-e.clientY);return}
    if(activeStroke?.pointer!==e.pointerId)return;
    const points=activeStroke.points,p=point(e),last=points.at(-1);
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<2)return;
    if(points.length>=1200)activeStroke.points=points.filter((_,i)=>i%2===0);
    activeStroke.points.push(p);plot(activeStroke.node,activeStroke.points);
  };
  function finishStroke(e){
    if(cardDrag?.id===e.pointerId){
      const d=cardDrag;cardDrag=null;
      if(e.type==='pointerup'&&(d.left!==d.card.offsetLeft||d.top!==d.card.offsetTop))saveMove(d.card,d.card.offsetLeft,d.card.offsetTop);
      else{d.card.style.left=d.left+'px';d.card.style.top=d.top+'px'}
      return;
    }
    if(dragging?.id===e.pointerId)dragging=null;
    if(activeStroke?.pointer!==e.pointerId)return;
    const stroke=activeStroke;activeStroke=null;
    const id=crypto.randomUUID();tagPage(stroke.node,selectedPage);stroke.node.dataset.postId=id;rendered.set(id,stroke.node);
    const entry={id,page:selectedPage,kind:'stroke',title:'손글씨',body:JSON.stringify({points:stroke.points,color:stroke.color})};
    persist(id,()=>writeEntry(entry));
  }
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=finishStroke;
  find('[data-note]').onclick=()=>selectSpot(p=>{notePoint=p;form.hidden=false;previewNote();form.elements.body.focus()});
  find('[data-cancel-note]').onclick=()=>{form.hidden=true};
  form.onsubmit=e=>{
    e.preventDefault();const title=form.elements.subject.value.trim(),text=form.elements.body.value.trim();
    if(!title&&!text){
      form.elements.body.setCustomValidity('칠판에 쓸 제목이나 글을 입력해 주세요.');
      form.elements.body.reportValidity();return;
    }
    const id=crypto.randomUUID(),body=JSON.stringify({...notePoint,text,heading:!!title,...noteStyle()});
    const listing=title||text.slice(0,64);
    form.hidden=true;form.elements.subject.value='';form.elements.body.value='';
    const page=selectedPage;persist(id,()=>writeEntry({id,page,kind:'note',title:listing,body}));
  };
  const picker=find('[data-file]');find('[data-image]').onclick=()=>picker.click();
  picker.onchange=()=>{
    const file=picker.files?.[0];picker.value='';if(!file)return;
    if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>12*1024*1024){
      status.textContent='12MB 이하의 JPG·PNG·WebP·GIF 이미지를 선택해 주세요.';return;
    }
    selectSpot(p=>{
      const id=crypto.randomUUID(),page=selectedPage;
      persist(id,async()=>{
        if(tour){await writeEntry({id,page,title:file.name,kind:'image',body:JSON.stringify({...p,file:file.name}),localURL:URL.createObjectURL(file)});return}
        if(!current())throw Error('모임에 입장한 뒤 첨부해 주세요.');
        await initialize();if(!generation)await read({peek:'1'});
        const url=new URL('/api/board-image?'+new URLSearchParams({rooms:context().rooms.join(','),generation,id}),location.origin);
        for(const [k,v] of Object.entries({...p,page,file:file.name,author:name||'참여자'}))url.searchParams.set(k,v);
        const res=await fetch(url,{method:'POST',headers:{'Content-Type':file.type},body:file});
        if(!res.ok)throw Error('이미지를 저장하지 못했어요.');
        await sync();read({peek:'1'}).then(preview).catch(()=>{});
      });
    });
  };
  find('[data-verse]').onclick=()=>window.openVerseCard();
  find('[data-retry]').onclick=async()=>{for(const [id,save] of [...pending])await persist(id,save)};
  find('[data-close-board]').onclick=()=>dialog.close();
  async function endMeeting() {
    if (!current() || !isAdmin || closing ||
        !confirm('모든 채널의 모임을 종료하고 이 모임의 방명록과 말씀카드를 지울까요?')) return;
    closing=true;
    try {
      await initialize();
      const {rooms,token,size}=context();
      await post({action:'end',rooms,token,size,generation});
      finishLocal();
    } catch(e) {toast(e.message)}
    finally {closing=false}
  }
  async function poll() {
    if (!current()) return;
    try {
      await initialize();
      const data = await read({peek:'1'}); preview(data);
    } catch {}
  }
  function start() {
    if (started || tour || !current()) return;
    started=true;
    sync();setInterval(()=>{if(current()&&!dialog.open)sync()},4500);
    poll();
    // Hosts observe a meeting-wide close, including across separate channels.
    if (isAdmin) interval=setInterval(poll,12000);
  }
  window.addEventListener('hall-guestbook-open',open);
  window.addEventListener('hall-enter',start);window.addEventListener('hall-roster',start);
  const baseReceive=receive;
  receive=function(data){
    if(data?.type==='guestbook-preview'){
      if(!isAdmin && !ended && Array.isArray(data.titles)) {
        event('hall-guestbook-preview',{titles:data.titles.slice(0,3).filter(v=>typeof v==='string').map(v=>v.slice(0,80))});
      }
      return;
    }
    return baseReceive(data);
  };
  const baseCleanup=cleanup;
  cleanup=function(){clearInterval(interval);if(slideDialog.open)slideDialog.close();if(dialog.open)dialog.close();return baseCleanup()};
  window.hallGuestbook={open,writeEntry,endMeeting};
})();
