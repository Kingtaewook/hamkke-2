// The room keeps its original mix for recording. Each viewer can independently
// balance room music, computer playback and the lecturer without changing another listener's audio.
(() => {
  const listeningMixes = new Map();
  let musicLevel = levelValue(mediaPreferences.music), lecturerLevel = 1, lastSent = '';
  try {
    const saved = localStorage.getItem('hall-lecturer-level');
    if (saved !== null) lecturerLevel = levelValue(saved);
  } catch {}

  function disposeMix(id) {
    const mix = listeningMixes.get(id);
    if (!mix) return;
    for (const [bus,gain] of mix.channels) {
      bus.disconnect(gain);
      gain.disconnect();
    }
    mix.destination.stream.getTracks().forEach(track => track.stop());
    listeningMixes.delete(id);
  }
  function listenerMix(id) {
    const presenter = id === presenterId;
    let mix = listeningMixes.get(id);
    if (mix && mix.presenter !== presenter) {disposeMix(id);mix = null;}
    if (!mix) {
      // The lecturer's return excludes their own computer and microphone.
      const destination = audioContext.createMediaStreamDestination();
      function channel(bus) {
        const gain = audioContext.createGain();
        bus.connect(gain).connect(destination);
        return [bus,gain];
      }
      const channels = [channel(hallMusicBus), channel(presenter ? hallPresenterPcBus : hallScreenBus), channel(hallAdminVoiceBus)];
      if (!presenter) channels.push(channel(hallLecturerBus));
      mix = {destination,channels,presenter};
      listeningMixes.set(id, mix);
    }
    return mix;
  }
  const priorProgram = programAudioFor;
  programAudioFor = function(id, regular) {
    if (!hallMusicBus || !members.has(id)) return priorProgram(id,regular);
    // Select the receiver's stable track before its first SDP offer. Adjusting
    // volume later changes only gains, including while no screen is shared.
    return listenerMix(id).destination.stream.getAudioTracks()[0];
  };
  const priorPublic = handlePublic;
  handlePublic = function(id,data) {
    if (data?.type !== 'listener-balance') return priorPublic(id,data);
    if (!isAdmin || !members.has(id) || !hallMusicBus) return;
    const mix=listenerMix(id);
    mix.channels[0][1].gain.value = levelValue(data.music);
    mix.channels[1][1].gain.value = levelValue(data.screen);
    if (!mix.presenter) mix.channels[3][1].gain.value = levelValue(data.mic);
  };
  window.addEventListener('hall-roster', () => {
    for (const id of listeningMixes.keys()) if (!members.has(id) || listeningMixes.get(id).presenter !== (id===presenterId)) disposeMix(id);
  });
  const previousReceive = receive;
  receive = function(data) {
    previousReceive(data);
    if (data?.type === 'welcome' || data?.type === 'session-role') {lastSent = ''; applyAudioGains();}
  };

  const priorGains = applyAudioGains;
  applyAudioGains = function() {
    priorGains();
    const balance = [role,musicLevel,programLevel,lecturerLevel].join('/');
    if (!isAdmin && conn?.open && balance !== lastSent) {
      lastSent = balance;
      conn.send({type:'listener-balance',music:musicLevel,screen:programLevel,mic:lecturerLevel});
    }
    for (const [key, route] of audioRoutes) {
      let value;
      if (key === 'program') value = masterLevel;
      if (key === 'cd-monitor') value = masterLevel * musicLevel;
      if (key === 'presenter-monitor' || (presenterId && key === 'voice:'+presenterId)) {
        value = micAllowed(presenterId) ? masterLevel * lecturerLevel * (personalLevels.get(presenterId) ?? 1) * (broadcastLevels.get(presenterId) ?? 1) : 0;
      }
      if (value === undefined) continue;
      if (!soundEnabled) value = 0;
      if (route.gain) route.gain.gain.value = value;
      if (route.element) {route.element.volume = Math.min(1,value); route.element.muted = !value;}
    }
  };

  // Each tap uses its own route's AudioContext. Music and remote media can
  // originate in different contexts when the host is monitoring the room.
  let sampledAt = -100, lastLevel = 0;
  window.hallSoundLevel = function() {
    if (!soundEnabled || !masterLevel) return 0;
    const now = performance.now();
    if (now - sampledAt < 40) return lastLevel;
    sampledAt = now;
    let peak = 0;
    for (const route of audioRoutes.values()) {
      if (!route.gain?.gain.value || route.gain.context.state !== 'running') continue;
      if (!route.hallAnalyser) {
        route.hallAnalyser = route.gain.context.createAnalyser();
        route.hallAnalyser.fftSize = 256;
        route.hallSamples = new Float32Array(256);
        route.gain.connect(route.hallAnalyser);
      }
      route.hallAnalyser.getFloatTimeDomainData(route.hallSamples);
      let squares = 0;
      for (const sample of route.hallSamples) squares += sample * sample;
      peak = Math.max(peak, Math.sqrt(squares / route.hallSamples.length));
    }
    lastLevel = Math.min(1, peak * 5);
    return lastLevel;
  };

  const panel = document.createElement('dialog');
  panel.className = 'hallMixer';
  panel.setAttribute('aria-labelledby','hallMixerTitle');
  panel.innerHTML = '<header><div><small>강당 스피커</small><h2 id="hallMixerTitle">소리 조절</h2></div><button type="button" aria-label="소리 조절 닫기">×</button></header><div class="hallMixerRows"></div><footer><span>내 기기에서 듣는 음량</span><button type="button" class="hallListenToggle"></button></footer>';
  document.body.append(panel);
  panel.querySelector('header button').onclick = () => panel.close();
  const toggle = panel.querySelector('footer button');
  function refreshToggle() {
    const on = soundEnabled && listenContext?.state === 'running' && !audioNeedsGesture;
    toggle.textContent = on ? '🔊 소리 켜짐' : '🔈 소리 켜기';
    toggle.setAttribute('aria-pressed', String(!!on));
  }
  toggle.onclick = () => {$('soundEnable').click();refreshToggle();};
  const prevUI = refreshSoundUI;
  refreshSoundUI = function(){prevUI();refreshToggle();};
  function syncPreviousSliders() {
    for (const [id,level] of [['masterLevel',masterLevel],['programLevel',programLevel]]) {
      const slider = $(id).querySelector('input'), out = $(id).querySelector('output');
      if (slider) slider.value = Math.round(level*100);
      if (out) out.textContent = slider.value+'%';
    }
  }
  window.addEventListener('hall-sound-panel', () => {
    const rows = panel.querySelector('.hallMixerRows');
    rows.replaceChildren();
    const types = [
      ['전체 소리','🔊',masterLevel, value => {masterLevel=value;}],
      ['본당 소리 · 배경음과 CD','🎵',musicLevel, value => {musicLevel=value;mediaPreferences.music=value;}],
      ['스크린 소리 · 공유 PC','🖥️',programLevel, value => {programLevel=value;}],
      ['강연 마이크 소리','🎙️',lecturerLevel, value => {
        lecturerLevel=value;
        try {localStorage.setItem('hall-lecturer-level', String(value));} catch {}
      }]
    ];
    for (const [label, icon, level, change] of types) {
      const row = volumeSlider(label,level,value => {
        change(value); saveMediaPreferences();syncPreviousSliders();applyAudioGains();
      });
      const badge = document.createElement('i');
      badge.setAttribute('aria-hidden','true'); badge.textContent = icon; row.prepend(badge);
      rows.append(row);
    }
    if (soundEnabled) activateAudio(false);
    refreshToggle();
    if (!panel.open) panel.showModal();
  });

  const large = $('largePanel');
  const frame = document.createElement('div');
  frame.className = 'hallCinemaFrame';
  frame.append(...large.childNodes);
  large.append(frame);
  function resetScreen() {
    large.classList.remove('viewportFull');
    $('largeFull').textContent = '⛶ 전체 화면';
  }
  async function expandScreen() {
    large.classList.add('viewportFull');
    $('largeFull').textContent = '⛶ 전체 화면 종료';
    if (!document.fullscreenElement) try {await frame.requestFullscreen?.();} catch {}
  }
  $('largeFull').onclick = async () => {
    if (!large.classList.contains('viewportFull')) return expandScreen();
    if (document.fullscreenElement === frame) await document.exitFullscreen().catch(()=>{});
    resetScreen();
  };
  document.addEventListener('fullscreenchange',() => {
    if (!document.fullscreenElement && large.open && frame.dataset.native === 'true') resetScreen();
    frame.dataset.native = String(document.fullscreenElement === frame);
  });
  large.addEventListener('close',() => {
    if (document.fullscreenElement === frame) document.exitFullscreen().catch(()=>{});
    resetScreen();
  });
  window.addEventListener('hall-full-screen', () => {
    if (!large.open) openLarge();
    expandScreen();
  });
  const priorCleanup = cleanup;
  cleanup = function() {
    for (const id of listeningMixes.keys()) disposeMix(id);
    if (panel.open) panel.close();
    priorCleanup();
  };
})();
