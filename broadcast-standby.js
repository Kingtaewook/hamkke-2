// 송출 대기: the admin arms one of four sources (대기화면 이미지 · 강연자 · 참여자 · 카메라)
// and the booth "송출" plaque switches the program to it. Pressing again flips back.
(() => {
  if (!isAdmin) return;
  const KINDS = [
    ['standby', '대기화면 이미지'],
    ['presenter', '강연자 공유화면'],
    ['member', '참여자 공유화면'],
    ['camera', '카메라'],
  ];
  const NAME = Object.fromEntries(KINDS);
  let armed = 'standby', lastLive = 'presenter', memberId = '';
  let standbyImage = null;

  // ---------- 대기화면 이미지 ----------
  function loadImage(src) {
    const img = new Image();
    img.onload = () => { standbyImage = img; if (chosen === 'notice') updateOutput(); render(); };
    img.src = src;
  }
  try { const saved = localStorage.getItem('hall-standby-image'); if (saved) loadImage(saved); } catch {}
  function cover(g, el, w, h) {
    const sw = el.naturalWidth || el.videoWidth || el.width, sh = el.naturalHeight || el.videoHeight || el.height;
    if (!sw || !sh) return false;
    const f = Math.max(w / sw, h / sh);
    g.drawImage(el, (w - sw * f) / 2, (h - sh * f) / 2, sw * f, sh * f);
    return true;
  }
  function contain(g, el, w, h) {
    if (el instanceof HTMLVideoElement && el.readyState < 2) return false;
    const sw = el.videoWidth || el.width, sh = el.videoHeight || el.height;
    if (!sw || !sh) return false;
    const f = Math.min(w / sw, h / sh);
    g.drawImage(el, (w - sw * f) / 2, (h - sh * f) / 2, sw * f, sh * f);
    return true;
  }
  const previousDraw = drawNotice;
  drawNotice = function () {
    if (chosen === 'notice' && standbyImage?.naturalWidth) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720);
      cover(ctx, standbyImage, 1280, 720);
      return;
    }
    previousDraw();
  };
  const fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.accept = 'image/*'; fileInput.hidden = true;
  fileInput.onchange = async () => {
    const file = fileInput.files[0]; fileInput.value = '';
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720);
      const f = Math.max(1280 / bitmap.width, 720 / bitmap.height);
      g.drawImage(bitmap, (1280 - bitmap.width * f) / 2, (720 - bitmap.height * f) / 2, bitmap.width * f, bitmap.height * f);
      bitmap.close();
      const url = c.toDataURL('image/jpeg', .86);
      try { localStorage.setItem('hall-standby-image', url); } catch {}
      loadImage(url); arm('standby');
      toast('대기화면 이미지를 넣었어요. 송출을 누르면 화면에 나가요.');
    } catch { toast('이미지를 읽을 수 없어요.'); }
  };

  // ---------- 소스 찾기 ----------
  const live = s => !!s?.getVideoTracks().some(t => t.readyState === 'live');
  const videoCache = new Map();
  function videoFor(stream) {
    if (!live(stream)) return null;
    let v = videoCache.get(stream);
    if (!v) {
      v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true;
      v.srcObject = stream; v.play().catch(() => {}); videoCache.set(stream, v);
    }
    return v;
  }
  function presenterKey() {
    const take = typeof currentPresenterTake === 'function' ? currentPresenterTake() : null;
    if (take && take.base !== 'camera') return take.base;
    return ['slides', 'broadcast', 'presenterVideo'].find(k => live(sources[k]?.stream)) || '';
  }
  function members() {
    return roster.filter(p => p.role === 'viewer').map(p => {
      const input = hallSession.inputFor(p.id, 'screen');
      const pending = hallSession.rights.get(p.id + '/screen') === 'pending';
      return { id: p.id, name: p.name, video: input?.video || null, ready: live(input?.stream), pending };
    }).filter(m => m.ready || m.pending);
  }
  function memberNow() {
    const list = members();
    if (!list.some(m => m.id === memberId)) memberId = (list.find(m => m.pending) || list[0])?.id || '';
    return list.find(m => m.id === memberId) || null;
  }
  function elementFor(kind) {
    if (kind === 'standby') return standbyImage;
    if (kind === 'presenter') { const k = presenterKey(); return k ? videoFor(sources[k].stream) : null; }
    if (kind === 'member') return memberNow()?.video || null;
    if (kind === 'camera') return videoFor(sources.camera?.stream);
    return null;
  }
  function statusFor(kind) {
    if (kind === 'standby') return standbyImage ? '이미지 준비됨' : '이미지 없음 · 안내 화면으로 나가요';
    if (kind === 'presenter') return presenterKey() ? '강연자 화면 연결됨' : '강연자가 아직 공유하지 않았어요';
    if (kind === 'member') {
      const m = memberNow();
      return m ? m.name + (m.ready ? ' 화면 준비됨' : ' · 공유 요청') : '공유한 참여자가 없어요';
    }
    if (kind === 'camera') return live(sources.camera?.stream) ? '강연자 카메라 연결됨' : '없으면 관리자 카메라로 연결해요';
    return '';
  }
  function programKind() {
    if (chosen === 'notice' || chosen === 'blank') return 'standby';
    if (chosen === 'camera' || chosen === 'adminCamera') return 'camera';
    if (chosen === 'readyGallery' || chosen === 'memberScreen') return 'member';
    if (['slides', 'broadcast', 'presenterVideo', 'combo'].includes(chosen)) return 'presenter';
    return '';
  }

  // ---------- 그리기 ----------
  function paint(g, kind, w, h, banner) {
    g.fillStyle = '#132c22'; g.fillRect(0, 0, w, h);
    const el = elementFor(kind);
    const ok = el && (kind === 'standby' ? cover(g, el, w, h) : contain(g, el, w, h));
    if (!ok) {
      g.textAlign = 'center'; g.fillStyle = '#c0d1bf'; g.font = '600 ' + Math.round(h * .09) + 'px sans-serif';
      g.fillText(kind === 'standby' ? (title || '함께하장') : NAME[kind], w / 2, h * .47, w * .9);
      g.font = '400 ' + Math.round(h * .06) + 'px sans-serif'; g.fillStyle = '#88a593';
      g.fillText(statusFor(kind), w / 2, h * .62, w * .9);
    }
    if (banner) {
      g.fillStyle = 'rgba(16,34,26,.78)'; g.fillRect(0, 0, w, h * .14);
      g.textAlign = 'left'; g.fillStyle = '#ffd9a8'; g.font = '700 ' + Math.round(h * .085) + 'px sans-serif';
      g.fillText('송출 대기 · ' + NAME[kind], w * .03, h * .105, w * .94);
    }
  }
  const monitor = document.createElement('canvas'); monitor.width = 640; monitor.height = 360;
  const mg = monitor.getContext('2d');

  // ---------- 화면 (간단한 UI) ----------
  const panel = document.createElement('dialog');
  panel.id = 'standbyPanel';
  panel.innerHTML = '<h2>송출 대기</h2><p class="sbHint">화면을 고르고 <b>송출</b>을 누르면 바로 바뀌어요.</p>' +
    '<div class="sbGrid"></div><p class="sbNow"></p>' +
    '<div class="sbFoot"><button type="button" class="sbTake">▶ 송출</button><button type="button" class="sbClose">닫기</button></div>';
  panel.append(fileInput);
  document.body.append(panel);
  const grid = panel.querySelector('.sbGrid'), cards = new Map();
  for (const [kind, label] of KINDS) {
    const card = document.createElement('div'); card.className = 'sbCard'; card.dataset.kind = kind;
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'sbPick';
    const thumb = document.createElement('canvas'); thumb.width = 320; thumb.height = 180;
    const name = document.createElement('b'); name.textContent = label;
    const status = document.createElement('small');
    pick.append(thumb, name, status); pick.onclick = () => arm(kind);
    const tools = document.createElement('div'); tools.className = 'sbTools';
    card.append(pick, tools); grid.append(card);
    cards.set(kind, { card, thumb, g: thumb.getContext('2d'), status, tools });
  }
  const tool = (kind, text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = fn; cards.get(kind).tools.append(b); return b; };
  tool('standby', '🖼 이미지 넣기', () => fileInput.click());
  const clearBtn = tool('standby', '지우기', () => {
    standbyImage = null; try { localStorage.removeItem('hall-standby-image'); } catch {}
    if (chosen === 'notice') updateOutput(); render();
  });
  const memberSelect = document.createElement('select'); memberSelect.setAttribute('aria-label', '참여자 고르기');
  memberSelect.onchange = () => { memberId = memberSelect.value; arm('member'); };
  cards.get('member').tools.append(memberSelect);
  tool('member', '노트북 목록', () => window.openHallGallery?.('screen'));
  panel.querySelector('.sbTake').onclick = () => take();
  panel.querySelector('.sbClose').onclick = () => panel.close();

  function render() {
    for (const [kind, c] of cards) {
      c.card.classList.toggle('armed', kind === armed);
      c.card.classList.toggle('onAir', kind === programKind());
      c.status.textContent = (kind === programKind() ? '🔴 송출 중 · ' : '') + statusFor(kind);
    }
    clearBtn.hidden = !standbyImage;
    const list = members(), sig = list.map(m => m.id + m.ready + m.pending).join();
    if (memberSelect.dataset.sig !== sig) {
      memberSelect.dataset.sig = sig; memberSelect.replaceChildren();
      if (!list.length) memberSelect.append(new Option('공유한 참여자 없음', ''));
      for (const m of list) memberSelect.append(new Option(m.name + (m.ready ? '' : ' (요청)'), m.id));
    }
    memberSelect.value = memberNow()?.id || '';
    memberSelect.disabled = !list.length;
    const pending = list.filter(m => m.pending).length;
    cards.get('member').card.dataset.badge = pending ? '요청 ' + pending : '';
    const now = programKind();
    panel.querySelector('.sbNow').textContent = '지금 송출: ' + (now ? NAME[now] : (labels[chosen] || chosen)) + '  ·  대기: ' + NAME[armed];
    window.dispatchEvent(new CustomEvent('hall-desk-state', { detail: { standbyElement: monitor, armed } }));
  }
  function tick() {
    if (ended) return;
    paint(mg, armed, 640, 360, true);
    if (panel.open) for (const [kind, c] of cards) paint(c.g, kind, 320, 180, false);
  }

  // ---------- 대기 / 송출 ----------
  function arm(kind) {
    if (!NAME[kind]) return;
    armed = kind; tick(); render();
  }
  async function take(kind = armed) {
    if (role !== 'admin' || tour || ended) return;
    const before = programKind();
    if (kind === 'standby') {
      chosen = 'notice'; await updateOutput();
    } else if (kind === 'presenter') {
      const t = typeof currentPresenterTake === 'function' ? currentPresenterTake() : null;
      if (t && t.base !== 'camera' && typeof routePresenterTake === 'function') routePresenterTake(false);
      else { const k = presenterKey(); if (!k) { toast('강연자가 아직 화면을 공유하지 않았어요.'); return; } chosen = k; await updateOutput(); }
    } else if (kind === 'member') {
      const m = memberNow();
      if (!m) { toast('화면을 공유한 참여자가 없어요. 참여자가 노트북에서 공유를 누르면 여기에 나와요.'); return; }
      send({ type: 'session-decision', id: m.id, kind: 'screen', allow: true });
      if (!m.ready) toast(m.name + '님에게 공유 승인을 요청했어요.');
    } else if (kind === 'camera') {
      if (live(sources.camera?.stream)) { chosen = 'camera'; await updateOutput(); }
      else window.hallStudio?.select('camera');
    }
    // 다음 송출은 대기화면 ↔ 방금 화면으로 번갈아 전환
    if (kind === 'standby') armed = before && before !== 'standby' ? before : lastLive;
    else { lastLive = kind; armed = 'standby'; }
    tick(); render();
  }
  function open() { if (role !== 'admin' || tour || ended) return; render(); tick(); if (!panel.open) panel.showModal(); }

  window.addEventListener('hall-desk-action', e => {
    const action = typeof e.detail === 'string' ? e.detail : e.detail?.action;
    if (action === 'admin-preview') open();
    else if (action === 'admin-take') take();
    else if (typeof action === 'string' && action.startsWith('admin-arm-')) arm(action.slice(10));
  });
  const drawTimer = setInterval(tick, 120), stateTimer = setInterval(render, 1000);
  const oldCleanup = cleanup;
  cleanup = function () {
    clearInterval(drawTimer); clearInterval(stateTimer);
    for (const v of videoCache.values()) v.srcObject = null;
    videoCache.clear(); if (panel.open) panel.close();
    oldCleanup();
  };
  window.hallStandby = { open, arm, take, get armed() { return armed; } };
})();
