'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn,execFileSync}=require('node:child_process');
const project=require('./project.cjs'),{plan}=require('./trailer.js');
function python(root){
 if(process.env.ALBUM_TRAILER_PYTHON)return [process.env.ALBUM_TRAILER_PYTHON];
 const local=path.join(root,'.trailer-venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
 if(fs.existsSync(local))return [local];
 for(const candidate of process.platform==='win32'?[['py','-3'],['python3'],['python']]:[['python3'],['python']]){
  try{execFileSync(candidate[0],[...candidate.slice(1),'-c','import sys; assert sys.version_info >= (3,10)'],{timeout:8000,windowsHide:true,stdio:'pipe'});return candidate;}catch(_){}
 }
 throw Error('Python 3.10以上をインストールし、setup-trailer.bat / setup-trailer.command を実行してください');
}
async function environment(root){
 try{
  const executable=python(root);
  const result=await new Promise((resolve,reject)=>{
   const child=spawn(executable[0],[...executable.slice(1),'-X','utf8',path.join(__dirname,'trailer-render.py'),'--check'],{windowsHide:true});let stdout='',stderr='';
   const timer=setTimeout(()=>{child.kill();reject(Error('動画環境の確認がタイムアウトしました'));},15000);
   child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
   child.on('error',error=>{clearTimeout(timer);reject(error);});child.on('close',code=>{clearTimeout(timer);try{if(code)reject(Error(stderr.slice(-1500)));else resolve(JSON.parse(stdout));}catch(error){reject(error);}});
  });return result;
 }catch(error){return {ready:false,message:'動画生成の準備が必要です。作品内の album-kit/setup-trailer.bat（Macは .command）を実行してください。'+error.message};}
}
function prepare(root,config){
 project.check(config);const result=plan(config);
 const files=new Set([...result.scenes.map(s=>s.image),...result.music.map(m=>m.file),result.logo,result.qrImage,result.endCover].filter(Boolean));
 for(const file of files){const full=project.local(root,file);if(!fs.existsSync(full)||!fs.statSync(full).isFile())throw Error('素材が見つかりません: '+file);if(!/\.(png|jpe?g|webp|gif|avif|mp3|wav|ogg|m4a|aac|flac)$/i.test(file)||/^album-kit\//i.test(file))throw Error('非対応の素材です: '+file);}
 return result;
}
function launch(root,config,mode='storyboard',onProgress=()=>{}){
 if(!['storyboard','video'].includes(mode))throw Error('出力形式が不正です');
 const data=prepare(root,config),executable=python(root);
 const id=Date.now()+'-'+crypto.randomBytes(4).toString('hex'),folder='trailers/'+id,output=project.local(root,folder);
 fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'plan.json'),JSON.stringify(data,null,2));
 const args=[...executable.slice(1),'-X','utf8',path.join(__dirname,'trailer-render.py'),'--plan',path.join(output,'plan.json'),'--root',root,'--output',output,...(mode==='storyboard'?['--storyboard']:[])];
 const child=spawn(executable[0],args,{windowsHide:true});let stderr='',buffer='';
 const done=new Promise((resolve,reject)=>{
  child.stdout.on('data',bytes=>{buffer+=bytes.toString();const lines=buffer.split('\n');buffer=lines.pop();for(const line of lines){try{const update=JSON.parse(line);onProgress(update);}catch(_){}}});
  child.stderr.on('data',bytes=>stderr=(stderr+bytes.toString()).slice(-6000));
  child.on('error',reject);child.on('close',code=>code===0?resolve({folder}):reject(Error(stderr||'動画生成を中断しました')));
 });
 return {id,folder,child,done};
}
module.exports={prepare,launch,environment,python};
if(require.main===module){
 const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
 (async()=>{const env=await environment(root);if(!env.ready)throw Error(env.message);const task=launch(root,project.load(root),process.argv.includes('--video')?'video':'storyboard',update=>console.log(update.message));console.log(await task.done);})().catch(error=>{console.error(error.message);process.exitCode=1;});
}
