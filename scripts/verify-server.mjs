import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/handler.mjs';

// Real SQLite queries behind the D1 interface; R2 is isolated in memory.
const sqlite=new DatabaseSync(':memory:');
const journal=JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json',import.meta.url)));
for(const entry of journal.entries) sqlite.exec(await readFile(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
assert.equal(journal.entries.length,6);
const DB={prepare(sql){return {bind(...args){return {
  async first(){return sqlite.prepare(sql).get(...args)??null},
  async all(){return {results:sqlite.prepare(sql).all(...args)}},
  async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}}
}}}},async batch(statements){sqlite.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());sqlite.exec('COMMIT');return result}catch(error){sqlite.exec('ROLLBACK');throw error}}};
const objects=new Map();
const BUCKET={async put(key,data){objects.set(key,typeof data==='string'?new TextEncoder().encode(data):new Uint8Array(data))},async get(key){const data=objects.get(key);return data?{body:data,async json(){return JSON.parse(new TextDecoder().decode(data))}}:null},async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])objects.delete(key)},async list({prefix}){return {objects:[...objects.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})),truncated:false}}};
const origin='https://hall.test';
const token='a'.repeat(48);
const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('50/'+token)));
const room='g'+Buffer.from(digest.slice(0,12)).toString('hex');
const rooms=[room,...Array.from({length:5},(_,i)=>'g'+String(i+1).repeat(24))];
const env={DB,BUCKET};let checks=0;
async function call(path,{data,method=data?'POST':'GET',headers={},body,status=200}={}){
  const request=new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...headers},body:body??(data?JSON.stringify(data):undefined)});
  const response=await worker.fetch(request,env);
  assert.equal(response.status,status,method+' '+path);checks++;return response;
}
await call('/api/guestbook',{data:{action:'open',rooms,token:'bad',size:50},status:403});
const generation=(await (await call('/api/guestbook',{data:{action:'open',rooms,token,size:50}})).json()).generation;
const id=crypto.randomUUID();
const post={action:'post',rooms,generation,id,kind:'note',title:'메모',body:'서버 복원 확인',author:'검증',page:5};
await call('/api/guestbook',{data:post});
await call('/api/guestbook',{data:post}); // retries must not duplicate a post
let posts=(await (await call('/api/guestbook?rooms='+rooms.join(','))).json()).posts;
assert.equal(posts.length,1);assert.equal(posts[0].page,5);assert.equal(posts[0].body,post.body);
await call('/api/guestbook',{data:{...post,id:crypto.randomUUID(),page:6},status:400});
await call('/api/guestbook',{data:{...post,body:'x'.repeat(2201)},status:400});
await call('/api/guestbook',{data:post,headers:{origin:'https://other.test'},status:403});
await call('/api/guestbook',{body:'x'.repeat(18001),method:'POST',status:413});
await call('/api/guestbook',{data:{...post,kind:'stroke',body:JSON.stringify({color:'ivory',points:[[1441,0]]})},status:400});
const verse=crypto.randomUUID();
await call('/api/guestbook',{data:{...post,id:verse,kind:'verse'}});
await call('/api/guestbook',{data:{action:'move',rooms,generation,id:crypto.randomUUID(),target:verse,page:5,x:120,y:80}});
await call('/api/guestbook',{data:{action:'move',rooms,generation,id:crypto.randomUUID(),target:verse,page:5,x:1201,y:80},status:400});
const imageId=crypto.randomUUID();
const imagePath='/api/board-image?'+new URLSearchParams({rooms:rooms.join(','),generation,id:imageId,file:'test.png',author:'검증',page:'5',x:'12',y:'24'});
await call(imagePath,{method:'POST',headers:{'content-type':'image/png'},body:'not a png',status:415});
await call(imagePath,{method:'POST',headers:{'content-type':'image/png',origin:'https://other.test'},body:'x',status:403});
await call(imagePath,{method:'POST',headers:{'content-type':'image/png','content-length':String(12*1024*1024+1)},body:'x',status:413});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
await call(imagePath,{method:'POST',headers:{'content-type':'image/png'},body:png});
const downloaded=await call(imagePath+'&download=1');
assert.equal(downloaded.headers.get('content-type'),'image/png');assert.match(downloaded.headers.get('content-disposition'),/attachment/);
assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),png);
await call('/api/channel-gather',{data:{rooms,target:room,token:'bad'},status:403});
await call('/api/channel-gather',{data:{rooms,target:room,token,restore:true}});
const order=await (await call('/api/channel-gather?rooms='+rooms.join(','))).json();assert.equal(order.target,room);assert.equal(order.restore,true);
await call('/api/channel-gather',{data:{rooms,target:room,token},headers:{origin:'https://other.test'},status:403});
await call('/api/channels',{data:{token,count:12,capacity:300}});
const presence=await (await call('/api/channels?rooms='+rooms.join(','))).json();assert.equal(presence.counts[room],12);assert.equal(presence.capacities[room],300);
await call('/api/channels',{data:{token,count:301},status:400});
const through=sqlite.prepare('SELECT MAX(sequence) AS n FROM guestbook_posts').get().n;
await call('/api/guestbook',{data:{action:'clear',rooms,generation,id:crypto.randomUUID(),through,page:5,token:'bad',size:50},status:403});
await call('/api/guestbook',{data:{action:'clear',rooms,generation,id:crypto.randomUUID(),through,page:5,token,size:50}});
posts=(await (await call('/api/guestbook?rooms='+rooms.join(','))).json()).posts;assert.equal(posts.length,0);
await call('/api/guestbook',{data:{action:'end',rooms,generation,token,size:50}});
assert.equal(objects.size,0);
await call('/api/guestbook',{data:{...post,id:crypto.randomUUID()},status:410});
await call('/api/guestbook?rooms='+rooms.join(','),{status:410});
const reopened=(await (await call('/api/guestbook',{data:{action:'open',rooms,token,size:50}})).json()).generation;assert.notEqual(reopened,generation);
await call('/api/feedback',{data:{id:crypto.randomUUID(),reaction:'좋았어요',message:'확인'},headers:{origin:'https://other.test'},status:403});
console.log(`PASS: 6 migrations; ${checks} API checks; SQLite persistence, page limits, R2 upload/download/cleanup, channel gather, origin/size/token validation.`);
sqlite.close();
