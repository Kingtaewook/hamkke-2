const json=(status,value)=>Response.json(value,{status,headers:{'cache-control':'no-store'}});
const reactions=new Set(['좋았어요','이런 기능이 필요해요','불편했어요']);
async function saveFeedback(request,db){
  if(request.method!=='POST')return json(405,{saved:false});
  if(request.headers.get('origin')!==new URL(request.url).origin)return json(403,{saved:false});
  if(!request.headers.get('content-type')?.includes('application/json'))return json(415,{saved:false});
  if(Number(request.headers.get('content-length')||0)>10000)return json(413,{saved:false});
  let body;try{const text=await request.text();if(text.length>6000)return json(413,{saved:false});body=JSON.parse(text)}catch{return json(400,{saved:false})}
  const {id,reaction,message}=body||{};
  if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)||!reactions.has(reaction)||typeof message!=='string'||!message.trim()||message.length>1000)return json(400,{saved:false});
  try{
    await db.prepare('INSERT INTO feedback (id,reaction,message) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').bind(id,reaction,message.trim()).run();
    return json(200,{saved:true});
  }catch{return json(503,{saved:false})}
}
async function channelPresence(request,db){
  const now=Math.floor(Date.now()/1000),url=new URL(request.url);
  if(request.method==='GET'){
    const rooms=(url.searchParams.get('rooms')||'').split(',');
    if(rooms.length!==6||new Set(rooms).size!==6||!rooms.every(r=>/^g[a-f0-9]{24}$/.test(r)))return json(400,{});
    const {results}=await db.prepare('SELECT room,occupancy,capacity FROM channel_presence WHERE seen>=? AND room IN (?,?,?,?,?,?)').bind(now-55,...rooms).all();
    return json(200,{counts:Object.fromEntries(results.map(r=>[r.room,r.occupancy])),capacities:Object.fromEntries(results.map(r=>[r.room,r.capacity]))});
  }
  if(request.method!=='POST')return json(405,{});
  if(request.headers.get('origin')!==url.origin)return json(403,{});
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json(415,{});
  let data;try{data=await request.json()}catch{return json(400,{})}
  const {token,count}=data||{};
  if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token)||!Number.isInteger(count)||count<0||count>300)return json(400,{});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('50/'+token));
  const room='g'+Array.from(new Uint8Array(digest).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  await db.prepare('INSERT INTO channel_presence(room,occupancy,seen,capacity) VALUES(?,?,?,?) ON CONFLICT(room) DO UPDATE SET occupancy=excluded.occupancy,seen=excluded.seen,capacity=excluded.capacity').bind(room,count,now,data.capacity===300?300:50).run();
  return json(200,{});
}
async function channelNotice(request,db){
  const url=new URL(request.url);
  if(request.method==='GET'){
    const room=url.searchParams.get('room');if(!/^g[a-f0-9]{24}$/.test(room))return json(400,{});
    const row=await db.prepare('SELECT enabled,message,revision FROM channel_notices WHERE room=?').bind(room).first();
    return json(200,row?.enabled?row:{enabled:0});
  }
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return json(403,{});
  let d;try{d=await request.json()}catch{return json(400,{})}
  if(typeof d?.token!=='string'||!/^[a-f0-9]{48}$/.test(d.token)||typeof d.enabled!=='boolean'||typeof d.message!=='string'||d.message.length>240||(d.enabled&&!d.message.trim()))return json(400,{});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('50/'+d.token));
  const room='g'+Array.from(new Uint8Array(digest).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  const revision=crypto.randomUUID();
  await db.prepare('INSERT INTO channel_notices(room,message,enabled,revision) VALUES(?,?,?,?) ON CONFLICT(room) DO UPDATE SET message=excluded.message,enabled=excluded.enabled,revision=excluded.revision').bind(room,d.enabled?d.message.trim():'',Number(d.enabled),revision).run();
  return json(200,{saved:true});
}
const guestRoom = /^g[a-f0-9]{24}$/;
const guestUUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
function meetingKey(rooms) {
  if (!Array.isArray(rooms) || ![1,6].includes(rooms.length) || new Set(rooms).size !== rooms.length ||
      !rooms.every(room => typeof room === 'string' && guestRoom.test(room))) return null;
  return rooms.slice().sort().join(',');
}
async function operatorCanManage(rooms, token, size) {
  if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token) || ![20,50].includes(size)) return false;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(size + '/' + token));
  const room = 'g' + Array.from(new Uint8Array(bytes).slice(0,12), b=>b.toString(16).padStart(2,'0')).join('');
  return rooms.includes(room);
}
function validBoardPage(value){
  return Number.isInteger(value)&&value>=1&&value<=5;
}
async function guestbook(request, db, bucket) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const key = meetingKey((url.searchParams.get('rooms') || '').split(','));
    if (!key) return json(400,{});
    const board = await db.prepare('SELECT generation,closed FROM guestbook_meetings WHERE meeting=?').bind(key).first();
    if (!board) return json(404,{});
    if (board.closed) return json(410,{});
    if(url.searchParams.has('after')){
      const after=Number(url.searchParams.get('after'));
      if(!Number.isSafeInteger(after)||after<0)return json(400,{});
      const {results}=await db.prepare("SELECT sequence,post_id,author,title,body,kind,page FROM guestbook_posts WHERE meeting=? AND generation=? AND sequence>? AND kind!='removed' ORDER BY sequence LIMIT 81")
        .bind(key,board.generation,after).all();
      return json(200,{generation:board.generation,posts:results.slice(0,80),more:results.length>80});
    }
    const before = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(before) || before < 1) return json(400,{});
    const limit = url.searchParams.get('peek') === '1' ? 3 : 25;
    const {results} = await db.prepare("SELECT sequence,author,title,body,kind,page,posted_at FROM guestbook_posts WHERE meeting=? AND generation=? AND sequence<? AND kind NOT IN ('removed','erase','clear','move') AND (kind!='stroke' OR ?=0) ORDER BY sequence DESC LIMIT ?")
      .bind(key,board.generation,before,limit===3?1:0,limit+1).all();
    return json(200,{generation:board.generation,posts:results.slice(0,limit),more:results.length>limit});
  }
  if (request.method !== 'POST') return json(405,{});
  if (request.headers.get('origin') !== url.origin) return json(403,{});
  if (!request.headers.get('content-type')?.includes('application/json')) return json(415,{});
  if (Number(request.headers.get('content-length')) > 24000) return json(413,{});
  let d;
  try {
    const raw = await request.text();
    if (raw.length > 18000) return json(413,{});
    d = JSON.parse(raw);
  } catch {return json(400,{})}
  const key = meetingKey(d?.rooms);
  if (!key) return json(400,{});
  if (d.action === 'open' || d.action === 'end') {
    if (!(await operatorCanManage(d.rooms,d.token,d.size))) return json(403,{});
    if (d.action === 'open') {
      const row = await db.prepare('INSERT INTO guestbook_meetings(meeting,generation) VALUES (?,?) ON CONFLICT(meeting) DO UPDATE SET generation=CASE WHEN closed=1 THEN excluded.generation ELSE generation END,closed=0 RETURNING generation')
        .bind(key,crypto.randomUUID()).first();
      return json(200,row);
    }
    if (!guestUUID.test(d.generation)) return json(400,{});
    // Both operations target the generation known to the departing operator.
    const [closed] = await db.batch([
      db.prepare('UPDATE guestbook_meetings SET closed=1 WHERE meeting=? AND generation=?').bind(key,d.generation),
      db.prepare('DELETE FROM guestbook_posts WHERE meeting=? AND generation=?').bind(key,d.generation)
    ]);
    if(closed.meta.changes && bucket){
      let cursor;
      do{
        const page=await bucket.list({prefix:'boards/'+d.generation+'/',cursor});
        if(page.objects.length)await bucket.delete(page.objects.map(object=>object.key));
        cursor=page.truncated?page.cursor:undefined;
      }while(cursor);
    }
    return json(closed.meta.changes ? 200 : 409,{});
  }
  const page=d.page===undefined?1:d.page;
  if(!validBoardPage(page))return json(400,{});
  if(d.action==='move'){
    if(!guestUUID.test(d.id)||!guestUUID.test(d.target)||!guestUUID.test(d.generation)||
       !Number.isFinite(d.x)||!Number.isFinite(d.y)||d.x<0||d.x>1200||d.y<0||d.y>680)return json(400,{});
    const body=JSON.stringify({target:d.target,x:d.x,y:d.y});
    const saved=await db.prepare(`INSERT INTO guestbook_posts(meeting,generation,post_id,page,author,title,body,kind)
      SELECT b.meeting,b.generation,?,p.page,'','',?,'move' FROM guestbook_meetings b
      JOIN guestbook_posts p ON p.meeting=b.meeting AND p.generation=b.generation
      WHERE b.meeting=? AND b.generation=? AND b.closed=0 AND p.post_id=? AND p.page=? AND p.kind='verse'
      ON CONFLICT(meeting,generation,post_id) DO NOTHING`)
      .bind(d.id,body,key,d.generation,d.target,page).run();
    if(!saved.meta.changes){
      const retry=await db.prepare("SELECT 1 FROM guestbook_posts WHERE meeting=? AND generation=? AND post_id=? AND page=? AND kind='move' AND body=?")
        .bind(key,d.generation,d.id,page,body).first();
      if(!retry)return json(409,{});
    }
    return json(200,{saved:true});
  }
  if(d.action==='erase'||d.action==='clear'){
    const clear=d.action==='clear';
    if(!guestUUID.test(d.id)||!guestUUID.test(d.generation)||
       (clear?(!Number.isSafeInteger(d.through)||d.through<1):!guestUUID.test(d.target)))return json(400,{});
    if(clear && !(await operatorCanManage(d.rooms,d.token,d.size)))return json(403,{});
    const board=await db.prepare('SELECT 1 FROM guestbook_meetings WHERE meeting=? AND generation=? AND closed=0').bind(key,d.generation).first();
    if(!board)return json(410,{});
    const condition=clear?'sequence<=?':'post_id=?',target=clear?d.through:d.target;
    await db.batch([
      db.prepare("INSERT INTO guestbook_posts(meeting,generation,post_id,page,author,title,body,kind) SELECT meeting,generation,?,?,'','',''||?,? FROM guestbook_meetings WHERE meeting=? AND generation=? AND closed=0 AND (?=1 OR EXISTS (SELECT 1 FROM guestbook_posts p WHERE p.meeting=? AND p.generation=? AND p.page=? AND p.post_id=? AND p.kind IN ('stroke','image','verse','note'))) ON CONFLICT(meeting,generation,post_id) DO NOTHING")
        .bind(d.id,page,String(target),d.action,key,d.generation,Number(clear),key,d.generation,page,String(target)),
      db.prepare("UPDATE guestbook_posts SET kind='removed',body='',author='',title='' WHERE meeting=? AND generation=? AND page=? AND kind IN ('note','verse','image','stroke') AND "+condition+
        " AND EXISTS (SELECT 1 FROM guestbook_posts e WHERE e.meeting=? AND e.generation=? AND e.post_id=? AND e.page=? AND e.body=? AND e.kind=?)")
        .bind(key,d.generation,page,target,key,d.generation,d.id,page,String(target),d.action)
    ]);
    return json(200,{saved:true});
  }
  if (d.action !== 'post' || !guestUUID.test(d.generation) || !guestUUID.test(d.id) ||
      !['note','verse','stroke'].includes(d.kind)) return json(400,{});
  for (const [key,max] of [['title',80],['body',d.kind==='stroke'?16000:2200],['author',40]]) {
    if (typeof d[key] !== 'string' || !d[key].trim() || d[key].length > max) return json(400,{});
  }
  if(d.kind==='stroke'){
    let stroke;try{stroke=JSON.parse(d.body)}catch{return json(400,{})}
    if(!stroke||!['ivory','yellow','pink','blue'].includes(stroke.color)||!Array.isArray(stroke.points)||
       !stroke.points.length||stroke.points.length>1250||!stroke.points.every(p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<=1440&&Number.isInteger(p[1])&&p[1]>=0&&p[1]<=900))return json(400,{});
  }
  // A post racing with close is either saved and deleted in that transaction
  // or rejected. A retried request cannot create a second post.
  const result = await db.prepare('INSERT INTO guestbook_posts(meeting,generation,post_id,page,author,title,body,kind) SELECT meeting,generation,?,?,?,?,?,? FROM guestbook_meetings WHERE meeting=? AND generation=? AND closed=0 ON CONFLICT(meeting,generation,post_id) DO NOTHING')
    .bind(d.id,page,d.author.trim(),d.title.trim(),d.body.trim(),d.kind,key,d.generation).run();
  if (!result.meta.changes) {
    const saved = await db.prepare('SELECT 1 FROM guestbook_posts WHERE meeting=? AND generation=? AND post_id=?').bind(key,d.generation,d.id).first();
    if (!saved) return json(410,{});
  }
  return json(200,{saved:true});
}

async function boardImage(request,env){
  const url=new URL(request.url),q=url.searchParams;
  const meeting=meetingKey((q.get('rooms')||'').split(',')),generation=q.get('generation'),id=q.get('id');
  if(!meeting||!guestUUID.test(generation)||!guestUUID.test(id))return json(400,{});
  const board=await env.DB.prepare('SELECT 1 FROM guestbook_meetings WHERE meeting=? AND generation=? AND closed=0').bind(meeting,generation).first();
  if(!board)return json(410,{});
  const lookup=()=>env.DB.prepare("SELECT body FROM guestbook_posts WHERE meeting=? AND generation=? AND post_id=? AND kind='image'").bind(meeting,generation,id).first();
  if(request.method==='GET'){
    const row=await lookup();if(!row)return json(404,{});
    const metadata=JSON.parse(row.body),object=await env.BUCKET.get(metadata.key);
    if(!object)return json(404,{});
    const headers={'content-type':metadata.mime,'x-content-type-options':'nosniff','cache-control':'private, no-store'};
    if(q.has('download'))headers['content-disposition']="attachment; filename*=UTF-8''"+encodeURIComponent(metadata.file);
    return new Response(object.body,{headers});
  }
  if(request.method!=='POST')return json(405,{});
  if(request.headers.get('origin')!==url.origin)return json(403,{});
  const limit=12*1024*1024,mime=request.headers.get('content-type'),file=(q.get('file')||'').slice(0,140),author=(q.get('author')||'').trim().slice(0,40);
  const page=q.has('page')?Number(q.get('page')):1;
  if(!validBoardPage(page))return json(400,{});
  const x=Number(q.get('x')),y=Number(q.get('y'));
  if(!author||!file||!['image/jpeg','image/png','image/webp','image/gif'].includes(mime)||!Number.isFinite(x)||!Number.isFinite(y))return json(400,{});
  if(Number(request.headers.get('content-length'))>limit)return json(413,{});
  if(await lookup())return json(200,{saved:true});
  const bytes=new Uint8Array(await request.arrayBuffer());if(bytes.length>limit)return json(413,{});
  const hex=Array.from(bytes.slice(0,12),v=>v.toString(16).padStart(2,'0')).join('');
  const signatures={'image/jpeg':/^ffd8ff/,'image/png':/^89504e470d0a1a0a/,'image/gif':/^47494638(3761|3961)/,'image/webp':/^52494646.{8}57454250/};
  if(!signatures[mime].test(hex))return json(415,{});
  const key='boards/'+generation+'/'+crypto.randomUUID();
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});
  try{
    const body=JSON.stringify({key,mime,file,x:Math.max(0,Math.min(1200,x)),y:Math.max(0,Math.min(680,y))});
    const saved=await env.DB.prepare("INSERT INTO guestbook_posts(meeting,generation,post_id,page,author,title,body,kind) SELECT meeting,generation,?,?,?,?,?,'image' FROM guestbook_meetings WHERE meeting=? AND generation=? AND closed=0 ON CONFLICT(meeting,generation,post_id) DO NOTHING")
      .bind(id,page,author,file.slice(0,80),body,meeting,generation).run();
    if(!saved.meta.changes){
      await env.BUCKET.delete(key);
      if(!await lookup())return json(410,{});
    }
    return json(200,{saved:true});
  }catch(error){await env.BUCKET.delete(key);throw error}
}

async function channelGather(request,env){
  const url=new URL(request.url);
  if(!['GET','POST'].includes(request.method))return json(405,{});
  let data,rooms;
  if(request.method==='POST'){
    if(request.headers.get('origin')!==url.origin)return json(403,{});
    const raw=await request.text();if(raw.length>2000)return json(413,{});
    try{data=JSON.parse(raw)}catch{return json(400,{})}
    rooms=data?.rooms;
  }else rooms=(url.searchParams.get('rooms')||'').split(',');
  const meeting=meetingKey(rooms);
  if(!meeting||rooms.length!==6)return json(400,{});
  const board=await env.DB.prepare('SELECT generation FROM guestbook_meetings WHERE meeting=? AND closed=0').bind(meeting).first();
  if(!board)return json(404,{});
  const key='boards/'+board.generation+'/channel-gather';
  if(data){
    if(!rooms.includes(data.target)||!(await operatorCanManage([data.target],data.token,50)))return json(403,{});
    const order={target:data.target,restore:data.restore===true,id:crypto.randomUUID(),until:Date.now()+90000};
    await env.BUCKET.put(key,JSON.stringify(order));
    return json(200,order);
  }
  const obj=await env.BUCKET.get(key),order=obj?await obj.json():null;
  return json(200,order?.until>Date.now()?order:{});
}

export default {async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/channel-gather'){try{return await channelGather(request,env)}catch{return json(503,{})}}
  if(path==='/api/board-image'){try{return await boardImage(request,env)}catch{return json(503,{})}}
  if(path==='/api/guestbook'){try{return await guestbook(request,env.DB,env.BUCKET)}catch{return json(503,{})}}
  if(path==='/api/channel-notice'){try{return await channelNotice(request,env.DB)}catch{return json(503,{})}}
  if(path==='/api/channels'){try{return await channelPresence(request,env.DB)}catch{return json(503,{})}}
  if(path==='/api/feedback')return saveFeedback(request,env.DB);
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const asset=assets[path==='/'?'/index.html':path];
  if(!Array.isArray(asset))return new Response('Not found',{status:404});
  const headers={'content-type':asset[0],'cache-control':asset[0].startsWith('text/html')?'no-cache':'public, max-age=0, must-revalidate'};
  if(request.method==='HEAD')return new Response(null,{headers});
  const bytes=Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),{headers});
}};
