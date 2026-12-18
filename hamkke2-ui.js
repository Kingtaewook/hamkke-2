/* 함께하장 2.0 — 로비 히어로 + 강당 HUD(하단 독 · 모션 시트 · 도구 드로어) */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const onReady = fn => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());

  onReady(() => {
    buildLobby();
    buildHallUI();
  });

  /* ------------------------------ 로비 ------------------------------ */
  function buildLobby() {
    const lobby = $('lobby');
    if (!lobby) return;
    const card = lobby.querySelector('.card');
    if (card && !card.querySelector('.hk2-chips')) {
      const chips = document.createElement('div');
      chips.className = 'hk2-chips';
      chips.innerHTML = [
        '🏛 50석 3D 강당', '✨ 고퀄 3D 소품 3종', '🧑‍🤝‍🧑 캐릭터·모션',
        '📋 칠판·방명록', '📖 말씀카드', '📱 모바일 최적화'
      ].map(t => `<span>${t}</span>`).join('');
      const note = card.querySelector('.artworkNote');
      if (note) note.before(chips); else card.append(chips);
    }
    if (!lobby.querySelector('.hk2-lobby-hero')) {
      const hero = document.createElement('div');
      hero.className = 'hk2-lobby-hero';
      hero.setAttribute('aria-hidden', 'true');
      hero.innerHTML = `
        <div class="hk2-hero-card">
          <img src="./chapel-entry.webp" alt="" loading="lazy" decoding="async">
          <div class="hk2-hero-caption">
            <b>함께 있는 3D 예배당</b>
            <p>고퀄 3D 강단·조명·의자가 놓인 50석 강당에서 아바타로 함께 모입니다.</p>
          </div>
        </div>
        <div class="hk2-hero-badges">
          <span><b>50석</b>객석 · 5개 단</span>
          <span><b>3D 소품</b>강단 · 조명 · 의자</span>
          <span><b>칠판</b>방명록 · 말씀카드</span>
        </div>`;
      lobby.append(hero);
    }
  }

  /* ------------------------------ 강당 HUD ------------------------------ */
  function buildHallUI() {
    const stage = document.querySelector('#room .stage');
    if (!stage || $('hk2Dock')) return;

    const toast = text => {
      if (typeof window.toast === 'function') return window.toast(text);
      const t = $('toast');
      if (!t) return;
      t.textContent = text; t.classList.add('show');
      clearTimeout(toast.timer);
      toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
    };
    const click = id => { const el = $(id); if (el) { el.click(); return true; } return false; };

    /* ---------- 하단 독 ---------- */
    const dock = document.createElement('nav');
    dock.id = 'hk2Dock';
    dock.setAttribute('aria-label', '빠른 도구');
    dock.innerHTML = `
      <button type="button" data-act="seat"><span class="ic">🪑</span>좌석·이동</button>
      <button type="button" data-act="chat" aria-pressed="false"><span class="ic">💬</span>채팅</button>
      <button type="button" data-act="motion" aria-pressed="false"><span class="ic">🙌</span>모션·손들기</button>
      <button type="button" data-act="mic" aria-pressed="false"><span class="ic">🎤</span>마이크</button>
      <span class="hk2-dock-sep" aria-hidden="true"></span>
      <button type="button" data-act="board"><span class="ic">📋</span>칠판·방명록</button>
      <button type="button" data-act="verse"><span class="ic">📖</span>말씀카드</button>
      <button type="button" data-act="tools" aria-pressed="false"><span class="ic">⚙️</span>도구</button>`;

    /* ---------- 모션 시트 ---------- */
    const sheet = document.createElement('section');
    sheet.id = 'hk2Sheet';
    sheet.setAttribute('aria-label', '모션과 손들기');
    sheet.innerHTML = `
      <h3>🙌 동작 · 손들기 · 반응</h3>
      <div class="hk2-sheet-grid">
        <button type="button" data-motion="wave"><b>👋</b>인사</button>
        <button type="button" data-motion="cheer"><b>🙌</b>응원</button>
        <button type="button" data-motion="prayer"><b>🙏</b>기도</button>
        <button type="button" data-motion="earnest"><b>🕯️</b>간절히 기도</button>
        <button type="button" data-motion="hand"><b>✋</b>손들기</button>
        <button type="button" data-motion="jump"><b>🦘</b>점프</button>
        <button type="button" data-motion="dance"><b>🎵</b>댄스</button>
        <button type="button" data-motion="dress"><b>🧥</b>꾸미기</button>
      </div>
      <h3 style="margin-top:12px">이모지 반응</h3>
      <div class="hk2-sheet-grid" style="grid-template-columns:repeat(6,minmax(0,1fr))">
        ${['🙏', '❤️', '👍', '😄', '👏', '🔥'].map(e => `<button type="button" data-react="${e}" aria-label="반응 ${e}"><b>${e}</b></button>`).join('')}
      </div>`;

    /* ---------- 도구 드로어 ---------- */
    const drawer = document.createElement('div');
    drawer.id = 'hk2Drawer';
    drawer.setAttribute('aria-label', '강당 도구');
    drawer.innerHTML = `
      <div class="hk2-drawer-head">
        <div><b>⚙️ 강당 도구</b><small>시야 · 소리 · 고급 메뉴</small></div>
        <button type="button" id="hk2DrawerClose" aria-label="도구 닫기">✕</button>
      </div>
      <div class="hk2-drawer-body">
        <section class="hk2-section">
          <h3>👀 시야 · 자리</h3>
          <div class="hk2-grid">
            <button type="button" data-tool="watchPlace">잘 보이는 시야</button>
            <button type="button" data-tool="rearBtn">뒤쪽 보기</button>
            <button type="button" data-tool="frontBtn">계단에서 보기</button>
            <button type="button" data-tool="viewBtn">시점 전환</button>
            <button type="button" data-tool="standBtn">일어서기</button>
            <button type="button" data-tool="largeBtn">화면 크게 보기</button>
          </div>
        </section>
        <section class="hk2-section">
          <h3>🎚 소리 · 카메라</h3>
          <div class="hk2-grid">
            <button type="button" data-tool="mediaSettingsBtn">음향 · 카메라 배경</button>
            <button type="button" data-tool="soundEnable">소리 켜기 / 끄기</button>
            <button type="button" data-tool="personalMic">내 마이크</button>
            <button type="button" data-tool="fullBtn">전체 화면</button>
          </div>
        </section>
        <section class="hk2-section">
          <h3>🕊 모임</h3>
          <div class="hk2-grid">
            <button type="button" data-tool="prayerTab">기도제목</button>
            <button type="button" data-tool="hall-staff">캐릭터 꾸미기</button>
            <button type="button" data-tool="bible">성경 검색</button>
            <button type="button" data-tool="feedback">개발자에게 한마디</button>
          </div>
        </section>
        <section class="hk2-section">
          <h3>🎛 고급 도구 <span style="font-weight:500;color:var(--hk2-muted);letter-spacing:0">· 회의 콘솔</span></h3>
          <div id="hk2Advanced"></div>
          <p class="hk2-note">참가자 · 내 장치 · 동작 · 송출 등 세부 메뉴는 여기에서 열립니다.</p>
        </section>
      </div>`;

    stage.append(dock, sheet, drawer);

    // v72의 회의 콘솔 바와 관리자 레일을 드로어 안으로 이동 (기능은 그대로 유지)
    const adv = drawer.querySelector('#hk2Advanced');
    const meetingBar = $('meetingBar'), adminRail = $('adminRail');
    if (adminRail) adv.append(adminRail);
    if (meetingBar) adv.append(meetingBar);

    /* ---------- 상태 ---------- */
    const aside = document.querySelector('#room > aside');
    const chatBtn = dock.querySelector('[data-act="chat"]');
    const toolsBtn = dock.querySelector('[data-act="tools"]');
    const motionBtn = dock.querySelector('[data-act="motion"]');
    const micBtn = dock.querySelector('[data-act="mic"]');
    const personalMic = $('personalMic');

    const syncChat = () => {
      const open = aside && !aside.classList.contains('collapsed');
      chatBtn.setAttribute('aria-pressed', String(!!open));
      chatBtn.classList.toggle('hk2-on', !!open);
    };
    if (aside) new MutationObserver(syncChat).observe(aside, { attributes: true, attributeFilter: ['class'] });
    syncChat();

    const syncMic = () => {
      const text = personalMic?.textContent || '';
      const on = text.includes('끄기');
      micBtn.setAttribute('aria-pressed', String(on));
      micBtn.classList.toggle('hk2-on', on);
    };
    if (personalMic) new MutationObserver(syncMic).observe(personalMic, { childList: true, characterData: true, subtree: true });
    syncMic();

    const openSheet = () => { closeDrawer(); sheet.classList.add('open'); motionBtn.setAttribute('aria-pressed', 'true'); motionBtn.classList.add('hk2-on'); };
    const closeSheet = () => { sheet.classList.remove('open'); motionBtn.setAttribute('aria-pressed', 'false'); motionBtn.classList.remove('hk2-on'); };
    const openDrawer = () => { closeSheet(); drawer.classList.add('open'); toolsBtn.setAttribute('aria-pressed', 'true'); toolsBtn.classList.add('hk2-on'); };
    const closeDrawer = () => { drawer.classList.remove('open'); toolsBtn.setAttribute('aria-pressed', 'false'); toolsBtn.classList.remove('hk2-on'); };

    /* ---------- 독 동작 ---------- */
    dock.addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'seat') {
        closeSheet(); closeDrawer();
        window.dispatchEvent(new Event('hall-select-seat'));
      } else if (act === 'chat') {
        closeSheet(); closeDrawer();
        if (aside?.classList.contains('collapsed')) click('toggleChat');
        else if (aside) { click('toggleChat'); }
        setTimeout(syncChat, 30);
      } else if (act === 'motion') {
        if (sheet.classList.contains('open')) closeSheet(); else openSheet();
      } else if (act === 'mic') {
        if (personalMic) personalMic.click(); else toast('마이크를 찾을 수 없어요.');
        setTimeout(syncMic, 80);
      } else if (act === 'board') {
        closeSheet(); closeDrawer();
        window.dispatchEvent(new Event('hall-guestbook-open'));
      } else if (act === 'verse') {
        closeSheet(); closeDrawer();
        if (typeof window.openVerseCard === 'function') window.openVerseCard();
        else toast('말씀 카드를 여는 중이에요.');
      } else if (act === 'tools') {
        if (drawer.classList.contains('open')) closeDrawer(); else openDrawer();
      }
    });

    /* ---------- 모션 시트 ---------- */
    sheet.addEventListener('click', e => {
      const m = e.target.closest('[data-motion]');
      const r = e.target.closest('[data-react]');
      if (r) {
        const target = document.querySelector(`.reacts button[data-emoji="${r.dataset.react}"]`);
        if (target) target.click();
        return;
      }
      if (!m) return;
      const act = m.dataset.motion;
      if (act === 'wave' || act === 'cheer') {
        const b = document.querySelector(`#chatGestures [data-action="${act}"]`);
        if (b) b.click();
      } else if (act === 'prayer' || act === 'earnest') {
        const b = document.querySelector(`#sceneControlsMount [data-sc="${act}"]`);
        if (b) b.click(); else toast('동작 준비 중이에요. 잠시 후 다시 눌러 주세요.');
      } else if (act === 'hand') {
        const b = $('raiseHandBtn');
        if (b && !b.classList.contains('hidden')) b.click();
        else toast('손들기는 모임에 입장하면 사용할 수 있어요.');
      } else if (act === 'jump') {
        const b = $('sceneJump');
        if (b) b.click();
        else document.querySelector('#world canvas')?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
      } else if (act === 'dance') {
        closeSheet();
        const bar = $('meetingBar');
        const mb = bar?.querySelector('[data-menu="movement"]');
        if (mb) { mb.click(); } else {
          const d = document.querySelector('#sceneControlsMount [data-sc="dance"]');
          if (d) d.click();
        }
      } else if (act === 'dress') {
        closeSheet();
        window.dispatchEvent(new Event('hall-staff'));
      }
    });

    /* ---------- 드로어 버튼 ---------- */
    drawer.addEventListener('click', e => {
      if (e.target.closest('#hk2DrawerClose')) { closeDrawer(); return; }
      const b = e.target.closest('[data-tool]');
      if (!b) return;
      const t = b.dataset.tool;
      if (t === 'hall-staff') { window.dispatchEvent(new Event('hall-staff')); closeDrawer(); }
      else if (t === 'bible') { document.querySelector('[data-open-bible]')?.click(); closeDrawer(); }
      else if (t === 'feedback') { if (typeof window.showPanel === 'function') window.showPanel('feedbackDialog'); closeDrawer(); }
      else if (t === 'prayerTab') { click('prayerTab'); closeDrawer(); }
      else click(t);
    });
    // 회의 콘솔 버튼을 누르면 드로어를 닫아 메뉴 창이 잘 보이게 함
    adv.addEventListener('click', e => {
      if (e.target.closest('button')) setTimeout(closeDrawer, 90);
    });

    document.addEventListener('pointerdown', e => {
      if (drawer.classList.contains('open') && !drawer.contains(e.target) && !e.target.closest('#hk2Dock')) closeDrawer();
      if (sheet.classList.contains('open') && !sheet.contains(e.target) && !e.target.closest('#hk2Dock')) closeSheet();
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (drawer.classList.contains('open')) closeDrawer();
      if (sheet.classList.contains('open')) closeSheet();
    });

    // 입장(둘러보기 포함) 시 채팅·도크 상태 동기화
    window.addEventListener('hall-enter', () => setTimeout(() => {
      // 첫 화면이 복잡하지 않도록 채팅은 접어 두고, 하단 독으로 열 수 있게 합니다.
      if (typeof window.setChatCollapsed === 'function' && aside) window.setChatCollapsed(true, false);
      closeDrawer(); closeSheet();
      syncChat(); syncMic();
    }, 80));
    // 드로어의 버튼 문구 동기화(시야 버튼 라벨은 역할마다 바뀜)
    const watchBtn = drawer.querySelector('[data-tool="watchPlace"]');
    if (watchBtn) window.addEventListener('hall-enter', () => {
      setTimeout(() => {
        const real = $('watchPlace')?.textContent?.replace(/^[^\w가-힣]+/g, '').trim();
        if (real) watchBtn.textContent = real;
      }, 120);
    });
  }
})();
