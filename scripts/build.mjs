import {readdir,readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {extname,join} from 'node:path';
// 함께하장 2.0: GitHub Pages는 저장소 루트를 그대로 서빙하므로, 빌드는 루트의 사이트 파일을
// 모두 모아 dist/server/index.js(ChatGPT Sites / Cloudflare Worker용)로 묶습니다.
const types={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.m4a':'audio/mp4','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.tflite':'application/octet-stream','.bin':'application/octet-stream','.data':'application/octet-stream'};
const root=process.cwd();
const skipDirs=new Set(['.git','.github','node_modules','dist','worker','drizzle','scripts','.openai','.tmp','.cache']);
const skipFiles=new Set(['AGENTS.md','README.md','TASKS.md','.gitignore','.nojekyll','package.json','package-lock.json']);
const assets={};
async function pack(folder){
  for(const ent of await readdir(join(root,folder),{withFileTypes:true})){
    if(ent.name.startsWith('.'))continue;
    const relative=folder?join(folder,ent.name):ent.name;
    if(ent.isDirectory()){if(skipDirs.has(ent.name))continue;await pack(relative);continue;}
    if(skipFiles.has(relative))continue;
    const bytes=await readFile(join(root,relative));
    assets['/'+relative.split('\\').join('/')]=[types[extname(relative).toLowerCase()]||'application/octet-stream',gzipSync(bytes,{level:9}).toString('base64')];
  }
}
await pack('');
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+await readFile('worker/handler.mjs','utf8'));
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('packed',Object.keys(assets).length,'files → dist/server/index.js');
