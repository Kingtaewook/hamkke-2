/* 함께하장 2.0 — GitHub Pages(정적 호스팅)용 로컬 API 폴백
 * 원래 서버(Cloudflare Worker / ChatGPT Sites)의 /api/* 엔드포인트 구조는 그대로 두고,
 * 정적 호스팅에서는 같은 요청을 브라우저 localStorage로 처리합니다.
 *   /api/guestbook (칠판·방명록)  /api/board-image  /api/channels
 *   /api/channel-notice           /api/channel-gather  /api/feedback
 */
(() => {
  'use strict';
  const query = new URLSearchParams(location.search);
  const localHost = /(^|\.)github\.io$/i.test(location.hostname) || location.protocol === 'file:' || query.has('localapi');
  const KEY = 'hamkke2.local-api.v1';
  const mem = new Map();
  let memoryOnly = false;

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }
  let state = read() || {};
  state.feedback ||= [];
  state.channels ||= {};
  state.notices ||= {};
  state.gather ||= {};
  state.images ||= {};
  state.guestbook ||= { meetings: {}, posts: [], seq: 0 };
  state.guestbook.meetings ||= {};
  state.guestbook.posts ||= [];
  state.guestbook.seq ||= 0;

  function save() {
    if (memoryOnly) return true;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      // 저장 공간이 부족하면 오래된 그림부터 정리하고 다시 시도합니다.
      const keys = Object.keys(state.images);
      for (let i = 0; i < Math.ceil(keys.length / 2); i++) delete state.images[keys[i]];
      if (state.guestbook.posts.length > 120) state.guestbook.posts.splice(0, state.guestbook.posts.length - 120);
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        return true;
      } catch {
        memoryOnly = true;
        return false;
      }
    }
  }

  const json = (status, value) => new Response(JSON.stringify(value), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  }));
  const ROOM = /^g[a-f0-9]{24}$/;
  const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  function meetingKey(rooms) {
    if (!Array.isArray(rooms) || ![1, 6].includes(rooms.length) || new Set(rooms).size !== rooms.length ||
        !rooms.every(r => typeof r === 'string' && ROOM.test(r))) return null;
    return rooms.slice().sort().join(',');
  }
  async function roomFromToken(token, size = 50) {
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return null;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(size + '/' + token));
    return 'g' + Array.from(new Uint8Array(bytes).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function handleGuestbook(method, url, body) {
    const gb = state.guestbook;
    if (method === 'GET') {
      const key = meetingKey((url.searchParams.get('rooms') || '').split(','));
      if (!key) return json(400, {});
      const meeting = gb.meetings[key];
      if (!meeting) return json(404, {});
      if (meeting.closed) return json(410, {});
      const gen = meeting.generation;
      if (url.searchParams.has('after')) {
        const after = Number(url.searchParams.get('after'));
        if (!Number.isSafeInteger(after) || after < 0) return json(400, {});
        const rows = gb.posts
          .filter(p => p.meeting === key && p.generation === gen && p.sequence > after && p.kind !== 'removed')
          .sort((a, b) => a.sequence - b.sequence);
        return json(200, { generation: gen, posts: rows.slice(0, 80).map(cleanPost), more: rows.length > 80 });
      }
      const before = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(before) || before < 1) return json(400, {});
      const limit = url.searchParams.get('peek') === '1' ? 3 : 25;
      const rows = gb.posts
        .filter(p => p.meeting === key && p.generation === gen && p.sequence < before &&
          !['removed', 'erase', 'clear', 'move', 'stroke'].includes(p.kind))
        .sort((a, b) => b.sequence - a.sequence);
      return json(200, { generation: gen, posts: rows.slice(0, limit).map(cleanPost), more: rows.length > limit });
    }
    if (method !== 'POST') return json(405, {});
    const d = body || {};
    const key = meetingKey(d.rooms);
    if (!key) return json(400, {});
    if (d.action === 'open' || d.action === 'end') {
      if (d.action === 'open') {
        const prev = gb.meetings[key];
        if (!prev || prev.closed) gb.meetings[key] = { generation: uuid(), closed: 0 };
        // 이 모임의 오래된 세대 글은 정리
        gb.posts = gb.posts.filter(p => p.meeting !== key || p.generation === gb.meetings[key].generation);
        save();
        return json(200, { generation: gb.meetings[key].generation });
      }
      if (!UUID.test(d.generation || '')) return json(400, {});
      const m = gb.meetings[key];
      if (!m || m.generation !== d.generation || m.closed) return json(409, {});
      m.closed = 1;
      gb.posts = gb.posts.filter(p => !(p.meeting === key && p.generation === d.generation));
      for (const k of Object.keys(state.images)) if (k.startsWith(d.generation + '/')) delete state.images[k];
      save();
      return json(200, {});
    }
    const page = d.page === undefined ? 1 : d.page;
    if (!Number.isInteger(page) || page < 1 || page > 5) return json(400, {});
    const m = gb.meetings[key];
    if (d.action === 'move') {
      if (!UUID.test(d.id || '') || !UUID.test(d.target || '') || !UUID.test(d.generation || '')) return json(400, {});
      if (!m || m.generation !== d.generation || m.closed) return json(410, {});
      gb.posts.push({ meeting: key, generation: d.generation, post_id: d.id, page, author: '', title: '', body: JSON.stringify({ target: d.target, x: d.x, y: d.y }), kind: 'move', sequence: ++gb.seq, posted_at: Date.now() });
      trimPosts(); save();
      return json(200, { saved: true });
    }
    if (d.action === 'erase' || d.action === 'clear') {
      if (!UUID.test(d.id || '') || !UUID.test(d.generation || '')) return json(400, {});
      if (!m || m.generation !== d.generation || m.closed) return json(410, {});
      const clear = d.action === 'clear';
      if (clear && !(Number.isSafeInteger(d.through) && d.through >= 1)) return json(400, {});
      if (!clear && !UUID.test(d.target || '')) return json(400, {});
      const target = clear ? d.through : d.target;
      for (const p of gb.posts) {
        if (p.meeting !== key || p.generation !== d.generation || p.page !== page) continue;
        const hit = clear ? p.sequence <= target : p.post_id === target;
        if (hit && ['note', 'verse', 'image', 'stroke'].includes(p.kind)) p.kind = 'removed';
      }
      gb.posts.push({ meeting: key, generation: d.generation, post_id: d.id, page, author: '', title: '', body: String(target), kind: d.action, sequence: ++gb.seq, posted_at: Date.now() });
      trimPosts(); save();
      return json(200, { saved: true });
    }
    if (d.action !== 'post' || !UUID.test(d.generation || '') || !UUID.test(d.id || '') || !['note', 'verse', 'stroke'].includes(d.kind)) return json(400, {});
    if (!m || m.generation !== d.generation || m.closed) return json(410, {});
    for (const [k, max] of [['title', 80], ['body', d.kind === 'stroke' ? 16000 : 2200], ['author', 40]]) {
      if (typeof d[k] !== 'string' || !d[k].trim() || d[k].length > max) return json(400, {});
    }
    if (d.kind === 'stroke') {
      let stroke;
      try { stroke = JSON.parse(d.body); } catch { return json(400, {}); }
      if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length || stroke.points.length > 1250) return json(400, {});
    }
    if (gb.posts.some(p => p.meeting === key && p.generation === d.generation && p.post_id === d.id)) return json(200, { saved: true });
    gb.posts.push({ meeting: key, generation: d.generation, post_id: d.id, page, author: d.author.trim(), title: d.title.trim(), body: d.body, kind: d.kind, sequence: ++gb.seq, posted_at: Date.now() });
    trimPosts(); save();
    return json(200, { saved: true });
  }
  function cleanPost(p) {
    return { sequence: p.sequence, post_id: p.post_id, author: p.author, title: p.title, body: p.body, kind: p.kind, page: p.page, posted_at: p.posted_at };
  }
  function trimPosts() {
    const gb = state.guestbook;
    if (gb.posts.length > 600) gb.posts.splice(0, gb.posts.length - 600);
  }

  async function handleBoardImage(method, url, init, body) {
    const q = url.searchParams;
    const meeting = meetingKey((q.get('rooms') || '').split(','));
    const generation = q.get('generation'), id = q.get('id');
    if (method === 'GET') {
      const entry = state.images[generation + '/' + id];
      if (!entry) return json(404, {});
      const [, b64] = entry.dataUrl.split(',');
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const headers = { 'content-type': entry.mime, 'cache-control': 'no-store' };
      if (q.has('download')) headers['content-disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(entry.file || 'image');
      return new Response(bytes, { status: 200, headers });
    }
    if (method !== 'POST') return json(405, {});
    if (!meeting || !UUID.test(generation || '') || !UUID.test(id || '')) return json(400, {});
    const m = state.guestbook.meetings[meeting];
    if (!m || m.generation !== generation || m.closed) return json(410, {});
    const key = generation + '/' + id;
    if (state.images[key]) return json(200, { saved: true });
    const type = (init.headers && (init.headers['Content-Type'] || init.headers['content-type'])) || 'image/jpeg';
    const file = (q.get('file') || 'image').slice(0, 140), author = (q.get('author') || '').trim().slice(0, 40);
    const page = q.has('page') ? Number(q.get('page')) : 1;
    const x = Number(q.get('x')), y = Number(q.get('y'));
    if (!author || !Number.isFinite(x) || !Number.isFinite(y) || !/^image\//.test(type)) return json(400, {});
    let bytes;
    try { bytes = body instanceof ArrayBuffer ? body : await (body?.arrayBuffer ? body.arrayBuffer() : new Response(body).arrayBuffer()); }
    catch { return json(400, {}); }
    if (!bytes || bytes.byteLength > 12 * 1024 * 1024) return json(413, {});
    // 로컬 저장 공간을 아끼기 위해 최대 1280px JPEG로 줄여 보관합니다.
    let dataUrl = '';
    try { dataUrl = await shrinkImage(bytes, type); } catch { dataUrl = ''; }
    if (!dataUrl) {
      const b64 = btoa(String.fromCharCode(...bytes.slice(0, 1024 * 1024)));
      dataUrl = 'data:' + type + ';base64,' + b64;
    }
    state.images[key] = { dataUrl, mime: 'image/jpeg', file };
    state.guestbook.posts.push({
      meeting, generation, post_id: id, page, author, title: file,
      body: JSON.stringify({ key, mime: 'image/jpeg', file, x: Math.max(0, Math.min(1200, x)), y: Math.max(0, Math.min(680, y)) }),
      kind: 'image', sequence: ++state.guestbook.seq, posted_at: Date.now()
    });
    trimPosts(); save();
    return json(200, { saved: true });
  }

  async function shrinkImage(bytes, type) {
    const blob = new Blob([bytes], { type });
    let bitmap;
    if (window.createImageBitmap) bitmap = await createImageBitmap(blob);
    else {
      bitmap = await new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = URL.createObjectURL(blob); });
    }
    const w = bitmap.width, h = bitmap.height;
    const scale = Math.min(1, 1280 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    bitmap.close?.();
    return c.toDataURL('image/jpeg', 0.8);
  }

  async function handleApi(path, method, url, init, body) {
    if (path === '/api/feedback') {
      const d = body || {};
      if (method !== 'POST' || typeof d.message !== 'string' || !d.message.trim() || d.message.length > 1000) return json(400, { saved: false });
      state.feedback.push({ id: d.id || uuid(), reaction: d.reaction || '좋았어요', message: d.message.trim(), at: Date.now() });
      if (state.feedback.length > 60) state.feedback.shift();
      save();
      return json(200, { saved: true });
    }
    if (path === '/api/channels') {
      const now = Math.floor(Date.now() / 1000);
      if (method === 'GET') {
        const rooms = (url.searchParams.get('rooms') || '').split(',');
        if (rooms.length !== 6 || new Set(rooms).size !== 6 || !rooms.every(r => ROOM.test(r))) return json(400, {});
        const counts = {}, capacities = {};
        for (const r of rooms) {
          const c = state.channels[r];
          if (c && c.seen >= now - 55) { counts[r] = c.occupancy; capacities[r] = c.capacity; }
        }
        return json(200, { counts, capacities });
      }
      if (method !== 'POST') return json(405, {});
      const d = body || {};
      const room = await roomFromToken(d.token);
      if (!room || !Number.isInteger(d.count) || d.count < 0 || d.count > 300) return json(400, {});
      state.channels[room] = { occupancy: d.count, seen: now, capacity: d.capacity === 300 ? 300 : 50 };
      save();
      return json(200, {});
    }
    if (path === '/api/channel-notice') {
      if (method === 'GET') {
        const room = url.searchParams.get('room');
        if (!ROOM.test(room || '')) return json(400, {});
        const n = state.notices[room];
        return json(200, n && n.enabled ? n : { enabled: 0 });
      }
      if (method !== 'POST') return json(405, {});
      const d = body || {};
      const room = await roomFromToken(d.token);
      if (!room || typeof d.enabled !== 'boolean' || typeof d.message !== 'string' || d.message.length > 240 || (d.enabled && !d.message.trim())) return json(400, {});
      state.notices[room] = { enabled: d.enabled ? 1 : 0, message: d.enabled ? d.message.trim() : '', revision: uuid() };
      save();
      return json(200, { saved: true });
    }
    if (path === '/api/guestbook') return handleGuestbook(method, url, body);
    if (path === '/api/board-image') return handleBoardImage(method, url, init, body);
    if (path === '/api/channel-gather') {
      if (!['GET', 'POST'].includes(method)) return json(405, {});
      let rooms, data;
      if (method === 'POST') { data = body || {}; rooms = data.rooms; }
      else rooms = (url.searchParams.get('rooms') || '').split(',');
      const key = meetingKey(rooms);
      if (!key || rooms.length !== 6) return json(400, {});
      if (method === 'POST') {
        const order = { target: data.target, restore: data.restore === true, id: uuid(), until: Date.now() + 90000 };
        state.gather[key] = order;
        save();
        return json(200, order);
      }
      const order = state.gather[key];
      return json(200, order && order.until > Date.now() ? order : {});
    }
    return json(404, {});
  }

  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = async function (input, init = {}) {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
    let url;
    try { url = new URL(raw, location.href); } catch { return realFetch ? realFetch(input, init) : Promise.reject(new TypeError('Invalid URL')); }
    const m = url.pathname.match(/(?:^|\/)api\/([a-z-]+)$/);
    if (!m) return realFetch ? realFetch(input, init) : Promise.reject(new TypeError('fetch unavailable'));
    const path = '/api/' + m[1];
    const method = (init.method || input?.method || 'GET').toUpperCase();
    const parseBody = async () => {
      if (init.body === undefined || init.body === null) return null;
      if (typeof init.body === 'string') { try { return JSON.parse(init.body); } catch { return null; } }
      if (init.body instanceof ArrayBuffer || ArrayBuffer.isView(init.body)) return init.body;
      return init.body;
    };
    const body = await parseBody();

    if (!localHost && realFetch) {
      try {
        const res = await realFetch(input, init);
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) return res;
        // 정적 호스팅 404(HTML) 등 JSON이 아니면 로컬 폴백으로 처리
      } catch {}
    }
    try {
      return await handleApi(path, method, url, init, body);
    } catch (err) {
      console.warn('로컬 API 처리 실패', path, err);
      return json(500, {});
    }
  };

  window.HAMKKE_API = {
    isLocal: localHost,
    /**
     * 정적 호스팅에서는 <img src="/api/board-image?...">가 404가 되므로
     * 저장해 둔 그림을 data URL로 돌려줍니다. (원본 서버가 있으면 null)
     */
    imageDataURL(generation, id) {
      if (!localHost) return null;
      return state.images[generation + '/' + id]?.dataUrl || '';
    }
  };
})();
