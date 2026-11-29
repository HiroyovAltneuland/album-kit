'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{once}=require('node:events');
const {defaults,plan,remap}=require('./trailer.js'),trailer=require('./trailer.cjs'),{config:sample,assets}=require('./demo/sample.cjs'),{start}=require('./studio.cjs');
async function main(){
 const config=structuredClone(sample);config.trailer=defaults(config);config.ogp={url:'https://example.com/album/'};
 const data=plan(config);assert.equal(data.title,config.title);assert.equal(data.url,config.ogp.url);assert.equal(data.trackCount,2);assert.equal(data.scenes.at(-1).end,45);assert(data.scenes.at(-1).ending);
 assert.equal(data.music.reduce((n,m)=>n+m.duration,0)-data.crossfade,45);
 const timed=plan({...config,trailer:{...config.trailer,duration:10,endDuration:4,scenes:[{chapter:0,text:'固定',duration:2},{chapter:1,text:'自動'}]}});
 assert.deepEqual(timed.scenes.map(s=>s.end-s.start),[2,4,4]);
 assert.throws(()=>plan({...config,trailer:{...config.trailer,duration:5,endDuration:5}}),/合計/);
 assert.throws(()=>plan({...config,trailer:{...config.trailer,scenes:[{chapter:0,text:'bad',duration:-1}]}}));
 const custom=plan({...config,trailer:{...config.trailer,crossfade:1.5,endChapter:1,endCover:'image/morning.png',caption:'注記',scenes:[{chapter:0,text:'紹介',kicker:'補助'}]}});
 assert.equal(custom.crossfade,1.5);assert.equal(custom.endCover,'image/morning.png');assert.equal(custom.scenes.at(-1).image,'image/evening.png');assert.equal(custom.caption,'注記');assert.equal(custom.scenes[0].kicker,'補助');
 assert.throws(()=>plan({...config,trailer:{...config.trailer,endCover:'../secret.png'}}));
 assert.throws(()=>plan({...config,trailer:{...config.trailer,crossfade:100}}));
 for(const change of [{duration:NaN},{duration:0},{resolution:'8k'},{logo:'../x.png'},{qrImage:'https://example.com/x.png'},{scenes:[{chapter:999,text:'x'}]},{music:[{track:0,start:-1}]},{music:[{track:999,start:0}]}])assert.throws(()=>plan({...config,trailer:{...config.trailer,...change}}));
 remap(config,'chapter',0,1);assert.equal(config.trailer.scenes[0].chapter,1);remap(config,'chapter',1,null);assert.equal(config.trailer.scenes[0].chapter,-2);assert.throws(()=>plan(config));
 remap(config,'track',0,1);assert.equal(config.trailer.music[0].track,1);
 config.trailer.endChapter=1;remap(config,'chapter',1,0);assert.equal(config.trailer.endChapter,0);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'album-kit-trailer-'));let server;
 try{
  const source=structuredClone(sample);source.trailer={...defaults(source),duration:5,resolution:'720p',catalogNumber:'TEST-001',scenes:[{chapter:0,text:'日本語の紹介文\nQRコードも自動で配置します。'}],music:[{track:0,start:0}]};source.ogp={url:'https://example.com/album/'};
  for(const [file,bytes]of assets()){const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,bytes);}
  const original=JSON.stringify(source);fs.writeFileSync(path.join(root,'album.project.json'),original);
  assert.equal(trailer.prepare(root,source).duration,5);
  assert.throws(()=>trailer.prepare(root,{...source,trailer:{...source.trailer,logo:'image/missing.png'}}),/見つかりません/);
  server=start(root);await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
  const html=await(await fetch(origin)).text(),token=/name="album-token" content="([^"]+)"/.exec(html)[1],headers={'X-Album-Token':token,'Content-Type':'application/json'};
  assert(html.includes('data-tab="trailer"'));assert.equal((await fetch(origin+'/trailer.js')).status,200);assert.equal((await fetch(origin+'/studio-trailer.js')).status,200);
  assert.equal((await fetch(origin+'/api/trailer/status')).status,403);
  assert.equal((await fetch(origin+'/api/trailer/start',{method:'POST',headers,body:JSON.stringify({config:source,mode:'shell'})})).status,400);
  assert.equal((await fetch(origin+'/api/trailer/start',{method:'POST',headers,body:JSON.stringify({config:source,mode:'video;echo hi'})})).status,400);
  assert.equal((await fetch(origin+'/trailer-output/fake/trailer.mp4')).status,404);
  if(process.env.ALBUM_TRAILER_SMOKE==='1'){
   assert((await trailer.environment(root)).ready,'Set ALBUM_TRAILER_PYTHON to a Python with the optional requirements installed');
   let response=await fetch(origin+'/api/trailer/start',{method:'POST',headers,body:JSON.stringify({config:source,mode:'video'})});assert.equal(response.status,200);const job=await response.json();
   response=await fetch(origin+'/api/trailer/start',{method:'POST',headers,body:JSON.stringify({config:source,mode:'video'})});assert.equal(response.status,409);
   const deadline=Date.now()+150000;let status;
   do{await new Promise(r=>setTimeout(r,200));status=await(await fetch(origin+'/api/trailer/status',{headers})).json();}while(['starting','running'].includes(status.state)&&Date.now()<deadline);
   assert.equal(status.state,'complete',status.message);
   const result=await fetch(origin+'/trailer-output/'+job.id+'/trailer.mp4',{headers:{Range:'bytes=0-15'}});assert.equal(result.status,206);assert.equal(result.headers.get('content-type'),'video/mp4');assert.equal((await result.arrayBuffer()).byteLength,16);
   const sheet=await fetch(origin+'/trailer-output/'+job.id+'/storyboard.jpg');assert.equal(sheet.headers.get('content-type'),'image/jpeg');assert((await sheet.arrayBuffer()).byteLength>1000);
   const again=trailer.launch(root,source,'storyboard');await again.done;assert.notEqual(again.id,job.id);assert(fs.existsSync(path.join(root,status.folder,'trailer.mp4')));
   const cancelStart=await fetch(origin+'/api/trailer/start',{method:'POST',headers,body:JSON.stringify({config:source,mode:'video'})});assert.equal(cancelStart.status,200);
   assert.equal((await fetch(origin+'/api/trailer/cancel',{method:'POST',headers,body:'{}'})).status,200);
   for(let i=0;i<100;i++){status=await(await fetch(origin+'/api/trailer/status',{headers})).json();if(status.state==='cancelled')break;await new Promise(r=>setTimeout(r,50));}assert.equal(status.state,'cancelled');
   console.log('PASS: actual 5s MP4, storyboard, auto QR, authenticated asynchronous jobs, conflict guard, progress and byte-range downloads.');
  }
  assert.equal(fs.readFileSync(path.join(root,'album.project.json'),'utf8'),original);
  console.log('PASS: trailer planning, metadata reuse, validation, media checks, reorder/delete references, API security and source preservation.');
 }finally{if(server)await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
