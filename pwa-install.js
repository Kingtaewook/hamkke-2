// 앱 설치(PWA): 서비스워커 등록 + 입장 화면의 "앱으로 설치" 버튼.
// Android·PC(Chrome, Edge, 삼성 인터넷)는 바로 설치 창을 띄우고,
// iPhone(Safari)과 카카오톡 같은 앱 안 브라우저에서는 설치 방법을 안내합니다.
(() => {
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(() => {}));
  }

  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return;

  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
  let deferred = null;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tourBtn pwaInstallBtn';
  button.textContent = '📲 앱으로 설치';
  button.hidden = true;

  const dialog = document.createElement('dialog');
  dialog.className = 'pwaInstallGuide';
  dialog.setAttribute('aria-labelledby', 'pwaGuideTitle');
  dialog.innerHTML = '<h2 id="pwaGuideTitle">함께하장을 앱으로 설치하기</h2><div class="pwaGuideBody"></div><button type="button" class="pwaGuideClose">확인</button>';
  const body = dialog.querySelector('.pwaGuideBody');
  dialog.querySelector('.pwaGuideClose').onclick = () => dialog.close();

  const style = document.createElement('style');
  style.textContent = `.pwaInstallBtn{display:block;margin-top:6px}
.pwaInstallGuide{max-width:min(380px,92vw);border:1px solid #ffe9d95c;border-radius:22px;padding:24px;background:#312538;color:#fff4e9;font:15px/1.65 system-ui,sans-serif}
.pwaInstallGuide::backdrop{background:#1b1320b3}
.pwaInstallGuide h2{margin:0 0 12px;font-size:19px}
.pwaInstallGuide ol{margin:0;padding-left:20px}.pwaInstallGuide li{margin:6px 0}
.pwaInstallGuide b{color:#f9d8a4}
.pwaGuideClose{margin-top:18px;width:100%;padding:11px;border-radius:999px;border:1px solid #ffe5c7;background:linear-gradient(145deg,#f9d8a4,#edab8c);color:#422c38;font:600 15px system-ui,sans-serif;cursor:pointer}`;
  document.head.append(style);

  function guide() {
    if (inApp) {
      body.innerHTML = '<p>카카오톡 같은 앱 안에서 연 화면에서는 설치할 수 없어요.</p><ol><li>오른쪽 위 <b>⋮</b> 또는 <b>공유</b> 메뉴를 누르세요.</li><li><b>다른 브라우저로 열기</b>(Chrome 또는 Safari)를 고르세요.</li><li>열린 화면에서 다시 <b>📲 앱으로 설치</b>를 누르세요.</li></ol>';
    } else if (isIOS) {
      body.innerHTML = '<ol><li>Safari 아래(또는 위)의 <b>공유 버튼</b>(네모에 화살표)을 누르세요.</li><li>목록에서 <b>홈 화면에 추가</b>를 고르세요.</li><li>오른쪽 위 <b>추가</b>를 누르면 홈 화면에 함께하장 아이콘이 생겨요.</li></ol>';
    } else {
      body.innerHTML = '<ol><li>브라우저 주소창 오른쪽의 <b>설치</b> 아이콘이나 메뉴(<b>⋮</b>)를 여세요.</li><li><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고르세요.</li></ol>';
    }
    dialog.showModal();
  }

  button.onclick = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      return;
    }
    guide();
  };

  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    button.hidden = false;
  });
  addEventListener('appinstalled', () => { button.hidden = true; deferred = null; });

  function mount() {
    const anchor = document.getElementById('tourBtn');
    if (!anchor) return;
    anchor.parentElement.insertBefore(button, anchor);
    document.body.append(dialog);
    // 설치 창을 직접 띄울 수 없는 환경(iPhone, 앱 안 브라우저)에서는 안내용으로 바로 보여 줍니다.
    if (isIOS || inApp) button.hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
