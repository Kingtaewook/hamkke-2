// Load the full Bible only when requested, keeping meeting entry lightweight.
(()=>{
  const dialog=document.createElement('dialog');dialog.id='bibleLibrary';
  dialog.setAttribute('aria-labelledby','bibleLibraryTitle');
  dialog.innerHTML='<header><h2 id="bibleLibraryTitle">성경 검색 · 말씀 뽑기</h2><button type="button" aria-label="성경 검색 닫기">닫기</button></header><iframe title="개역한글 성경 전체 검색과 말씀 뽑기" allow="clipboard-write"></iframe>';
  const style=document.createElement('style');style.textContent=`#bibleLibrary{padding:0;border:1px solid #baac8e;border-radius:18px;width:min(1050px,96vw);height:92dvh;max-height:96dvh;overflow:hidden;background:#f5f3ec;color:#243d36}#bibleLibrary::backdrop{background:#15231ece}#bibleLibrary header{position:static;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;background:#294f43;color:#fff;height:65px;border:0}#bibleLibrary h2{font:700 18px system-ui;margin:0}#bibleLibrary button{font:inherit;padding:8px 15px;border-radius:9px;border:1px solid #d4e0d4;background:#fff;color:#294f43;cursor:pointer}#bibleLibrary iframe{border:0;display:block;width:100%;height:calc(100% - 65px);background:#f5f3ec}#bibleLibrary button:focus-visible{outline:3px solid #e3c98f;outline-offset:2px}`;
  document.head.append(style);document.body.append(dialog);
  const frame=dialog.querySelector('iframe'),close=dialog.querySelector('button');let opener;
  document.querySelectorAll('[data-open-bible]').forEach(button=>button.addEventListener('click',()=>{opener=button;if(!frame.getAttribute('src'))frame.src='./bible.html';dialog.showModal();close.focus()}));
  close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>opener?.focus());
})();
