'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {python}=require('./trailer.cjs');
try{
 const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),env=path.join(root,'.trailer-venv');
 console.log('任意の動画生成環境を作品内の .trailer-venv に用意します。\nPython 3.10以上が必要です。PyPIからPillow・imageio-ffmpeg（FFmpeg同梱）・qrcodeと依存パッケージを取得します。\nAlbum Kit本体の閲覧・編集には不要です。');
 const run=(command,args)=>{const result=spawnSync(command,args,{stdio:'inherit',windowsHide:true});if(result.error)throw result.error;if(result.status!==0)throw Error('環境準備に失敗しました');};
 if(!fs.existsSync(env)){const p=python(root);run(p[0],[...p.slice(1),'-m','venv',env]);}
 if(!fs.existsSync(path.join(env,'pyvenv.cfg')))throw Error('既存フォルダがPython環境ではないため変更しません: '+env);
 const executable=path.join(env,process.platform==='win32'?'Scripts/python.exe':'bin/python');
 run(executable,['-m','pip','install','-r',path.join(__dirname,'trailer-requirements.txt')]);
 run(executable,['-X','utf8',path.join(__dirname,'trailer-render.py'),'--check']);
 console.log('準備完了。制作室の「06 トレーラー」を開いてください。');
}catch(error){console.error(error.message);process.exitCode=1;}
