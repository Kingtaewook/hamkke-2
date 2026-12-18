// Personal reflections stay in this page. Each reading keeps its published verse separate from the prayer and reflection.
(()=>{
  const moods={
    rest:['오늘의 내 기분은..','불안','슬픔','지침','두려움'],joy:['기쁨','희락','감사'],
    peace:['화평','온유','오래 참음','분노','혐오','미움'],love:['사랑','자비','양선'],
    steady:['충성','절제','시기','질투','탐심','교만','거짓말']
  };
  const cues={rest:/불안|두렵|무섭|걱정|외롭|지쳤|지친|힘들|우울|슬프|속상|피곤/,joy:/기쁘|기쁨|감사|즐거|행복/,peace:/분노|화가|화났|혐오|미워|미움|갈등|다툼|화평|온유|참기/,love:/사랑|자비|친절|양선|돕고|도움/,steady:/질투|부럽|부러|비교|시기|탐심|교만|거짓|절제|충성/};
  const cards={
    rest:[
      ['마태복음 11장 28절',{
        "nkrv": "수고하고 무거운 짐 진 자들아 다 내게로 오라 내가 너희를 쉬게 하리라",
        "woori": "“수고하고 무거운 짐을 진 모든 사람은 다 내게로 오라. 내가 너희를 쉬게 할 것이다.",
        "rnksv": "“수고하며 무거운 짐을 진 사람은 모두 내게로 오너라. 내가 너희를 쉬게 하겠다.",
        "kjv": "Come unto me, all ye that labour and are heavy laden, and I will give you rest."
},'예수님, 혼자 지려 했던 짐을 주님께 가져갑니다. 오늘 주님 곁에서 쉬게 해 주세요.','해야 할 일을 다 마쳐야만 쉴 수 있는 것은 아닙니다. 지금 가장 무거운 일 하나를 주님께 말씀드리고, 잠시 어깨의 힘을 풀어 보세요.'],
      ['시편 56편 3절',{
        "nkrv": "내가 두려워하는 날에는 내가 주를 의지하리이다",
        "woori": "내가 두려울 때 주를 의지하겠습니다.",
        "rnksv": "두려움이 온통 나를 휩싸는 날에도, 나는 오히려 주님을 의지합니다.",
        "kjv": "What time I am afraid, I will trust in thee."
},'하나님, 두려운 일이 생길 때 주님을 의지하게 해 주세요. 떨리는 마음 그대로 주님께 나아갑니다.','마음을 설명할 말이 부족한 날도 있습니다. 오늘은 “저는 지금 두려워요”라는 한 문장으로 기도를 시작해 보세요.']],
    joy:[
      ['시편 126편 3절',{
        "nkrv": "여호와께서 우리를 위하여 큰 일을 행하셨으니 우리는 기쁘도다",
        "woori": "여호와께서 우리를 위해 큰일을 하셨으니 우리가 정말 기쁩니다.",
        "rnksv": "주님께서 우리 편이 되시어 큰 일을 하셨을 때에, 우리는 얼마나 기뻤던가!",
        "kjv": "The LORD hath done great things for us; Whereof we are glad."
},'하나님, 우리에게 베푸신 큰일을 기억합니다. 오늘 그 기쁨을 곁에 있는 이와 나누게 해 주세요.','퇴근길에 떠오른 다정한 말 한마디도 오늘의 선물입니다. 그 말을 건넨 사람에게 짧은 감사 인사를 보내 보세요.'],
      ['빌립보서 1장 3절',{
        "nkrv": "내가 너희를 생각할 때마다 나의 하나님께 감사하며",
        "woori": "나는 여러분을 생각할 때마다 내 하나님께 감사를 드립니다.",
        "rnksv": "나는 여러분을 생각할 때마다, 나의 하나님께 감사를 드립니다.",
        "kjv": "I thank my God upon every remembrance of you"
},'하나님, 지금 떠오르는 그 사람을 제 곁에 보내 주셔서 감사합니다. 오늘 제 고마움을 전하게 해 주세요.','기쁜 일을 가장 먼저 알려 주고 싶은 사람은 누구인가요? 함께 웃어 줄 얼굴을 떠올리며 그 사람을 위해 한 줄 기도해 보세요.']],
    peace:[
      ['야고보서 1장 19절',{
        "nkrv": "내 사랑하는 형제들아 너희가 알지니 사람마다 듣기는 속히 하고 말하기는 더디 하며 성내기도 더디 하라",
        "woori": "내 사랑하는 형제들이여, 이것을 명심하십시오. 사람마다 듣기는 빨리 하고 말하기는 천천히 하며 노하기도 천천히 하십시오.",
        "rnksv": "사랑하는 형제자매 여러분, 여러분은 이것을 알아두십시오. 누구든지 듣기는 빨리 하고, 말하기는 더디 하고, 노하기도 더디 하십시오.",
        "kjv": "Wherefore, my beloved brethren, let every man be swift to hear, slow to speak, slow to wrath"
},'주님, 오늘 누군가 이야기할 때 끝까지 듣게 해 주세요. 화가 날 때에는 잠시 멈추고 대답하게 해 주세요.','보내려던 답장을 잠시 내려놓아도 괜찮습니다. 무엇 때문에 마음이 상했는지 먼저 이름 붙여 보면 다음 한마디를 고르기가 쉬워집니다.'],
      ['잠언 15장 1절',{
        "nkrv": "유순한 대답은 분노를 쉬게 하여도 과격한 말은 노를 격동하느니라",
        "woori": "온유한 대답은 진노를 가라앉히지만 과격한 말은 분노를 일으킨다.",
        "rnksv": "부드러운 대답은 분노를 가라앉히지만, 거친 말은 화를 돋운다.",
        "kjv": "A soft answer turneth away wrath: But grievous words stir up anger."
},'주님, 날카로운 말이 입에 맴돌 때 제 마음을 붙들어 주세요. 부드러운 한마디로 대답하게 해 주세요.','온유하게 말하면서도 내 마음의 경계를 지킬 수 있습니다. “그 말에 마음이 아팠어요”라고 차분히 전할 때를 골라 보세요.']],
    love:[
      ['로마서 12장 15절',{
        "nkrv": "즐거워하는 자들과 함께 즐거워하고 우는 자들과 함께 울라",
        "woori": "기뻐하는 사람들과 함께 기뻐하고 우는 사람들과 함께 우십시오.",
        "rnksv": "기뻐하는 사람들과 함께 기뻐하고, 우는 사람들과 함께 우십시오.",
        "kjv": "Rejoice with them that do rejoice, and weep with them that weep."
},'주님, 기쁜 소식에는 함께 웃고, 슬픔 앞에서는 서둘러 말하기보다 곁에 앉아 있게 해 주세요.','어떤 날에는 좋은 대답보다 빈 의자 하나가 더 반갑습니다. 오늘 누군가에게 “잠깐 같이 앉아 있을까?” 하고 물어 보세요.'],
      ['갈라디아서 6장 9절',{
        "nkrv": "우리가 선을 행하되 낙심하지 말지니 포기하지 아니하면 때가 이르매 거두리라",
        "woori": "선한 일을 하다가 낙심하지 맙시다. 포기하지 않으면 때가 이르면 거두게 될 것입니다.",
        "rnksv": "선한 일을 하다가, 낙심하지 맙시다. 지쳐서 넘어지지 아니하면, 때가 이를 때에 거두게 될 것입니다.",
        "kjv": "And let us not be weary in well doing: for in due season we shall reap, if we faint not."
},'하나님, 좋은 일을 하고도 낙심하는 제 마음을 아십니다. 열매는 주님께 맡기고 오늘도 선을 행하게 해 주세요.','이름 없이 정리한 의자 하나 덕분에 누군가는 편히 앉습니다. 오늘 당신이 건넨 작은 돌봄에도 그런 자리가 있습니다.']],
    steady:[
      ['갈라디아서 6장 4절',{
        "nkrv": "각각 자기의 일을 살피라 그리하면 자랑할 것이 자기에게는 있어도 남에게는 있지 아니하리니",
        "woori": "각 사람은 자기의 행위를 돌아보십시오. 그러면 자랑할 것이 자기 자신에게는 있어도 남에게까지 할 것은 없을 것입니다.",
        "rnksv": "각 사람은 자기 일을 살펴보십시오. 그러면 자기에게는 자랑거리가 있더라도, 남에게까지 자랑할 것은 없을 것입니다.",
        "kjv": "But let every man prove his own work, and then shall he have rejoicing in himself alone, and not in another."
},'주님, 남과 견주느라 놓친 제 모습을 돌아봅니다. 오늘 제게 맡기신 일에 마음을 다하게 해 주세요.','다른 사람의 좋은 소식에 마음이 복잡해질 수 있습니다. 잠시 화면을 덮고 어제보다 조금 나아진 내 모습 하나를 떠올려 보세요.'],
      ['시편 51편 10절',{
        "nkrv": "하나님이여 내 속에 정한 마음을 창조하시고 내 안에 정직한 영을 새롭게 하소서",
        "woori": "오 하나님이여, 내 속에 정결한 마음을 창조하소서. 내 안에 정직한 영을 새롭게 하소서.",
        "rnksv": "아, 하나님, 내 속에 깨끗한 마음을 창조하여 주시고 내 속을 견고한 심령으로 새롭게 하여 주십시오.",
        "kjv": "Create in me a clean heart, O God; And renew a right spirit within me."
},'하나님, 제 안에 깨끗한 마음을 지어 주세요. 흔들린 마음을 새롭게 하시고 오늘 정직하게 살아가게 해 주세요.','마음에 품은 것을 정확히 알아차리는 순간부터 새로운 선택이 열립니다. 오늘 바로잡고 싶은 작은 일 하나를 기도로 가져가 보세요.']]
  };
  const el=id=>document.getElementById(id),desk=el('verseDesk'),select=el('verseMood'),note=el('verseNote'),canvas=el('verseArtwork');
  for(const mood of Object.values(moods).flat())select.add(new Option(mood,mood));
  const publish=document.createElement('button');
  publish.type='button';publish.textContent='게시판에 걸기';
  desk.querySelector('.verseActions').append(publish);
  const edition=el('verseEdition');
  let previous,displayed,downloadUrl,generation=0,postId,cardDate;
  const finder=el('verseFinder'),query=el('verseQuery'),matches=el('verseMatches');
  const books={'마태복음':['마','Matthew','Matt'],'시편':['시','Psalm','Psalms','Ps'],'빌립보서':['빌','Philippians','Phil'],'야고보서':['약','James','Jas'],'잠언':['잠','Proverbs','Prov'],'로마서':['롬','Romans','Rom'],'갈라디아서':['갈','Galatians','Gal']};
  const normalize=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const catalog=Object.values(cards).flat();
  function matchesQuery(card,input){
    const q=normalize(input);
    if(!q)return true;
    const [ref,text]=card;
    const [,book,chapter,verse]=ref.match(/^(\S+) (\d+)[장편] (\d+)절$/);
    const names=[book,...books[book]].map(normalize);
    const passage=q.match(/^([^0-9]+)(\d+)(?:[:장편](\d+)절?|[장편])?$/);
    if(passage)return names.includes(passage[1])&&chapter===passage[2]&&(!passage[3]||verse===passage[3]);
    return names.includes(q)||normalize(ref).includes(q)||normalize(text[edition.value]).includes(q);
  }
  function search(){
    const found=catalog.filter(card=>matchesQuery(card,query.value));
    el('verseMatchCount').textContent=found.length?'수록 말씀 '+catalog.length+'개 중 '+found.length+'개':'일치하는 말씀이 없어요. 다른 장절이나 단어를 입력해 주세요.';
    matches.replaceChildren();
    for(const card of found){
      const button=document.createElement('button'),heading=document.createElement('strong'),line=document.createElement('span');
      button.type='button';heading.textContent=card[0];line.textContent=card[1][edition.value];
      button.append(heading,line);button.onclick=()=>{finder.open=false;draw(false,card)};
      matches.append(button);
    }
  }
  query.oninput=search;finder.ontoggle=()=>{if(finder.open)search()};
  function translatedCard(){
    const [reference,translations,prayer,essay]=previous;
    const version=edition.selectedOptions[0].textContent;
    return [reference+' · '+version,translations[edition.value],prayer,essay];
  }
  publish.onclick=async()=>{
    if(!displayed || publish.disabled)return;
    const ticket=generation;
    publish.disabled=true;
    const [ref,verse,prayer,essay]=displayed;
    try {
      await window.hallGuestbook.writeEntry({id:postId,kind:'verse',title:(name||'참여자')+'의 말씀카드',
        body:ref+'\n'+verse+'\n\n오늘의 기도\n'+prayer+'\n\n오늘의 에세이\n'+essay});
      if(ticket===generation)publish.textContent='게시판에 걸었어요';
    } catch(error) {
      if(ticket===generation){publish.disabled=false;toast(error.message)}
    }
  };
  function pick(){
    const selected=Object.keys(moods).find(k=>moods[k].includes(select.value));
    const matched=Object.keys(cues).filter(k=>cues[k].test(note.value));
    const groups=new Set([...(select.value==='오늘의 내 기분은..'&&matched.length?[]:[selected]),...matched]);
    const pool=[...groups].flatMap(k=>cards[k]).filter(c=>c!==previous);
    previous=pool[Math.floor(Math.random()*pool.length)];return previous;
  }
  function paint(card,date){
    const g=canvas.getContext('2d'),[ref,verse,prayer,essay]=card;
    g.fillStyle='#f8f3e7';g.fillRect(0,0,1080,1440);g.fillStyle='#264b3c';g.fillRect(0,0,1080,275);g.fillStyle='#f6e7c7';
    g.fillStyle='#e3c98f';g.fillRect(82,124,90,5);g.font='bold 32px ChalkBusan, serif';g.fillText(date,82,92);g.font='bold 75px ChalkBusan, serif';g.fillText('오늘의 말씀 카드',78,208);
    let y=365;
    for(const [title,copy] of [['오늘의 말씀',verse],['오늘의 기도',prayer],['오늘의 에세이',essay]]){
      g.fillStyle='#657452';g.font='bold 30px sans-serif';g.fillText(title,82,y);y+=65;
      g.fillStyle='#253b32';g.font=title==='오늘의 말씀'?'bold 48px ChalkBusan, serif':'bold 43px ChalkBusan, serif';
      let line='';for(const word of copy.split(' ')){const next=line?line+' '+word:word;if(line&&g.measureText(next).width>910){g.fillText(line,82,y);y+=64;line=word}else line=next}
      g.fillText(line,82,y);y+=57;
      if(title==='오늘의 말씀'){g.font='bold 31px ChalkBusan, serif';g.fillText(ref,82,y);y+=45}y+=58;
    }
    const sharedBy='나눔 · '+(name||'방문자');
    g.save();g.font='32px sans-serif';g.fillStyle='#f6e7c7';g.textAlign='right';g.fillText(sharedBy,998,92,590);g.restore();
    canvas.setAttribute('aria-label',[date,sharedBy,'오늘의 말씀',verse,ref,'오늘의 기도',prayer,'오늘의 에세이',essay].join('. '));
  }
  function release(){if(downloadUrl)URL.revokeObjectURL(downloadUrl);downloadUrl=null;el('verseDownload').removeAttribute('href')}
  async function draw(changeEdition=false,chosen=null){
    const ticket=++generation;
    if(!changeEdition){
      if(chosen)previous=chosen;else pick();
      cardDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
    }
    const date=cardDate;
    displayed=translatedCard();
    postId=crypto.randomUUID();publish.disabled=false;publish.textContent='게시판에 걸기';
    release();
    await document.fonts?.load('bold 18px ChalkBusan','오늘의 말씀').catch(()=>{});
    if(ticket!==generation)return;
    paint(displayed,date);el('verseDraw').hidden=true;el('verseResult').hidden=false;desk.scrollTop=0;
    canvas.toBlob(blob=>{if(ticket!==generation)return;const link=el('verseDownload');link.href=blob?(downloadUrl=URL.createObjectURL(blob)):canvas.toDataURL('image/png');link.download='오늘의-말씀-'+date+'-'+edition.value+'.png'},'image/png');
  }
  edition.onchange=()=>{if(finder.open)search();if(displayed)draw(true)};
  function reset(){finder.open=false;query.value='';displayed=null;generation++;release();el('verseDraw').hidden=false;el('verseResult').hidden=true;desk.scrollTop=0}
  el('verseDraw').onsubmit=e=>{e.preventDefault();draw()};el('verseAgain').onclick=()=>{reset();select.focus()};el('verseClose').onclick=()=>desk.close();desk.addEventListener('close',reset);
  window.openVerseCard=()=>{reset();desk.showModal();select.focus()};
})();
