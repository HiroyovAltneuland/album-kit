'use strict';
const fs=require('node:fs'),path=require('node:path');
const {create}=require('./create.cjs'),sample=require('./demo/sample.cjs');
const presets=['normal','long-content','many-pages','visuals','all'];
function generate(target,preset='all'){
 if(!presets.includes(preset))throw Error('プリセット: '+presets.join(', '));
 const config=structuredClone(sample.config);
 config.id='album-kit-qa-'+preset;config.title='表示確認用アルバム';config.description='生成された独立したテスト作品。実作品の素材・原稿は使っていません。';
 if(preset!=='normal'){
  const chapters=preset==='all'?7:3,count=['many-pages','all'].includes(preset)?120:8;
  config.chapters=Array.from({length:chapters},(_,c)=>({act:String(c+1).padStart(2,'0'),title:c%2?'非常に長いシナリオタイトルでも折り返しとサムネイル画像の上下の位置を確認するための章':'短い題名',image:c%2?'image/evening.png':'image/morning.png',pages:Array.from({length:count},(_,p)=>({speaker:p%3?'旅人':'',text:p%4===0?'短いセリフ。':p%4===1?'改行を含む本文です。\n二行目も自然に表示します。\n絵文字 👨‍👩‍👧 と結合文字 e\u0301 の文字送りを確認します。':p%4===2?'長い本文でも文字が切れず、必要なだけ枠が伸びることを確認します。'.repeat(18):`第${c+1}章の${p+1}ページ。末尾までスクロールできます。`,bgm:c%2?'evening.wav':'morning.wav',...(['visuals','all'].includes(preset)?(p%4===1?{backgroundColor:'#000000',transition:'fade',transitionDuration:800}:p%4===2?{image:'evening.png',transition:'black',transitionDuration:1200}:p%4===3?{image:'morning.png',transition:'crossfade',transitionDuration:800}:{transition:'fade',transitionDuration:800}):{})}))}));
 }
 // The generator never reads a production project or replaces an existing directory.
 create(target);const root=path.resolve(target);
 for(const [file,bytes]of sample.assets()){const full=path.join(root,file);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,bytes);}
 fs.writeFileSync(path.join(root,'album.project.json'),JSON.stringify(config,null,2)+'\n');
 fs.writeFileSync(path.join(root,'album.config.js'),'window.ALBUM_CONFIG = '+JSON.stringify(config,null,2)+';\n');
 return {folder:root,preset,chapters:config.chapters.length,pages:config.chapters.reduce((n,c)=>n+c.pages.length,0)};
}
module.exports={generate,presets};
if(require.main===module){try{if(!process.argv[2])throw Error('Usage: node make-fixture.cjs <new-folder> [normal|long-content|many-pages|visuals|all]');console.log(generate(process.argv[2],process.argv[3]));}catch(e){console.error(e.message);process.exitCode=1;}}
