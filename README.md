# 함께하장 2.0 (Together Hall 2.0)

온라인 예배·모임 공간 웹사이트입니다. 브라우저에서 3D 예배당에 입장해 캐릭터로 자리에 앉고, 음성·영상·채팅·기도제목·강연 송출을 함께 사용합니다.

- 라이브(데스크톱·모바일): https://kingtaewook.github.io/hamkke-2/
- 기반: 함께하장 v72 전체 기능 이식 + 함께하장 2.0 3D 소품(GLB) + 새로운 글래스 UI/UX
- 3D: Three.js r160 (`three.module.min.js`, 로컬 포함) + `GLTFLoader.js`(r160, 로컬)
- 실시간 연결: PeerJS 1.5.4 (unpkg)
- 호스팅: **GitHub Pages**(저장소 루트, 정적) · 추후 ChatGPT Sites / Cloudflare Worker 배포도 같은 소스로 가능

## 2.0에서 바뀐 점

1. **v72 전체 기능 이식** — 3D 강당(50석 5개 단), 클레이 아바타·성경 인물 12종, 칠판/방명록(5장), 말씀카드, 채팅·반응·모션, 기도제목, 마이크/카메라/화면공유, 송출 관리, 6채널, 녹화, PWA, 성경 검색.
2. **고퀄 3D 소품 3종 통합 (`prop-assets.js`, `assets/*.glb`)**
   - `podium.glb` — 강단 중앙에 배치, 전용 스포트라이트와 함께 연출
   - `spotlight.glb` — 무대 좌우 조명 스탠드(실제 SpotLight 빔 포함)
   - `chair.glb` — 객석 앞 2개 단(모바일은 앞 1개 단)을 네이비 GLB 의자(InstancedMesh)로 교체, 뒤쪽 단은 가벼운 클레이 의자 유지
   - GLB 재질은 v72 씬 조명에서 검게 보이지 않도록 베이스 텍스처 기반 새 재질(`MeshStandardMaterial`)로 교체해 배치합니다.
3. **UI/UX 2.0 (`hamkke2-ui.css`, `hamkke2-ui.js`)**
   - **로비**: 3D 예당 미리보기 히어로 카드 + 기능 칩 + 다크·크림 글래스 입장 카드(모바일 1열)
   - **강당 HUD**: 상단 유리 바 · 하단 **빠른 도구 독**(좌석·이동 / 채팅 / 모션·손들기 / 마이크 / 칠판·방명록 / 말씀카드 / 도구) · **모션 시트**(동작·이모지 반응) · **도구 드로어**(시야·소리·모임 + v72 회의 콘솔 고급 도구)
   - 채팅은 입장 시 접힌 상태로 시작해 독에서 바로 열고, 고급 도구는 드로어/모달로 정돈했습니다.
   - 둘러보기 모드에서도 채팅·이모지 반응·칠판(방명록)을 로컬에서 바로 체험할 수 있습니다.
4. **GitHub Pages 호환 (`api-fallback.js`)**
   - 기존 `/api/*` 엔드포인트 구조는 그대로 두고, 정적 호스팅(github.io 등)에서는 같은 요청을 `localStorage` 기반 API 폴백으로 처리합니다.
   - 지원: `/api/guestbook`(칠판·방명록), `/api/board-image`, `/api/channels`, `/api/channel-notice`, `/api/channel-gather`, `/api/feedback`
   - 실제 서버(Cloudflare/ChatGPT Sites)가 있는 호스트에서는 기존 서버 API를 먼저 호출합니다.
   - 매니페스트·서비스워커·아이콘 경로를 상대 경로(`./`)로 바꿔 `/hamkke-2/` 하위 경로에서도 PWA가 동작합니다.

## 폴더 구조

```
index.html            전체 화면 마크업 + v72 스타일 (마지막에 hamkke2-ui.css)
hamkke2-ui.css/.js    함께하장 2.0 UI 레이어(로비 히어로, 하단 독, 모션 시트, 도구 드로어)
prop-assets.js        3D 소품(GLB) 로더·배치 (hall.js가 import)
GLTFLoader.js / BufferGeometryUtils.js   three r160 로더 (로컬 포함)
three.module.min.js   Three.js r160
assets/               podium.glb · chair.glb · spotlight.glb (함께하장 2.0 소품)
api-fallback.js       GitHub Pages용 /api/* localStorage 폴백
hall.js, auditorium.js, chapel-finish.js, clay-chapel.js, office-avatar.js, avatar-motion.js …
                      v72 3D 예배당·아바타·모션 모듈 (hall.js가 ES 모듈로 import)
meeting.js, meeting-session.js, guestbook.js, device-console.js, studio.js …  v72 기능 스크립트
fonts/, icons/, selfie/, bible.html, *.png/webp/jpg, room-piano.m4a  v72 에셋
worker/handler.mjs    Cloudflare Worker / ChatGPT Sites용 API (기존 그대로)
drizzle/              D1 마이그레이션 (0000~0005)
scripts/build.mjs     루트의 사이트 파일을 dist/server/index.js로 묶음 (ChatGPT Sites 배포용)
scripts/verify-server.mjs  서버 API 검증 (node 22+)
.openai/hosting.json  ChatGPT Sites 호스팅 설정 (변경하지 않음)
```

## 로컬에서 보기

```bash
python3 -m http.server 8000
# http://localhost:8000 → "먼저 둘러보기" (3D·칠판·채팅 모두 로컬 체험)
```

`/api/*`는 정적 서버에서 `api-fallback.js`가 localStorage로 처리합니다.

## 빌드·배포

- **GitHub Pages**: `main` 브랜치 루트를 그대로 배포합니다(빌드 불필요).
- **ChatGPT Sites / Cloudflare**: `node scripts/build.mjs` → `dist/server/index.js` + `dist/.openai/hosting.json` 생성 후 배포합니다. 서버 API 규칙은 기존 `worker/handler.mjs`를 유지합니다.
- **주의(캐시)**: GitHub Pages는 `cache-control: max-age=600`이므로, CSS/JS를 바꾸면 `index.html`의 `?v=` 버전 쿼리를 올려 주세요.

## 3D 소품 라이선스 메모

`assets/*.glb`는 Tripo Studio 무료 플랜(H2.5)으로 만들어 후처리한 파일입니다. 무료 산출물은 **공개·비상업(출처 표기)** 조건이므로, 상업 배포나 비공개 자산이 필요하면 유료 플랜에서 다시 추출해야 합니다.
