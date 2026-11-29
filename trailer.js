/* Shared, deterministic trailer planning. No media generation or network requests. */
(function(root){
 'use strict';
 const imageFile=p=>typeof p==='string' && p && !/[%\\\x00-\x1f?#:]/.test(p) && !p.startsWith('/') && !/^album-kit\//i.test(p) && !p.split('/').some(x=>!x||x==='.'||x==='..') && /\.(png|jpe?g|webp|gif|avif)$/i.test(p);
 function defaults(config){
  return {duration:45,resolution:'1080p',catalogNumber:'',logo:'',qrImage:'',showQR:true,endChapter:-1,endCover:'',endTitle:'',endSubtitle:'',caption:'',
   scenes:config.chapters.slice(0,4).map((c,i)=>({chapter:i,text:i===0?(config.ogp?.description||config.description||''):c.title})),
   music:config.tracks.slice(0,3).map((t,i)=>({track:i,start:0}))};
 }
 function plan(config){
  if(config.trailer!==undefined&&(!config.trailer||typeof config.trailer!=='object'||Array.isArray(config.trailer)))throw Error('トレーラー設定が不正です');
  const settings={...defaults(config),...config.trailer};
  const number=(value,name,min,max)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error(name+`は${min}〜${max}で指定してください`);return value;};
  const text=(value,name,max=600)=>{if(typeof value!=='string'||value.length>max)throw Error(name+'は'+max+'文字以内で指定してください');return value;};
  number(settings.duration,'動画の秒数',5,180);
  if(!['720p','1080p'].includes(settings.resolution))throw Error('解像度は720pまたは1080pで指定してください');
  text(settings.catalogNumber,'型番',80);
  for(const field of ['logo','qrImage','endCover'])if(settings[field]&&!imageFile(settings[field]))throw Error('ロゴ・QR・ジャケットはプロジェクト内の画像パスを指定してください');
  text(settings.caption,'上部の注記',150);
  text(settings.endTitle,'エンドカードの作品名',300);text(settings.endSubtitle,'副題',200);
  if(typeof settings.showQR!=='boolean')throw Error('QR表示は真偽値で指定してください');
  if(!Array.isArray(settings.scenes)||settings.scenes.length>12)throw Error('紹介シーンは0〜12枚で指定してください');
  if(!Array.isArray(settings.music)||settings.music.length>6)throw Error('使用曲は0〜6曲で指定してください');
  const output={version:1,width:settings.resolution==='720p'?1280:1920,height:settings.resolution==='720p'?720:1080,fps:30,duration:settings.duration,
   title:settings.endTitle||text(config.title,'作品名',300),subtitle:settings.endSubtitle,font:config.font||'mincho',brand:text(config.brand||'','ブランド',300),trackCount:config.tracks.length,url:config.ogp?.url||'',catalogNumber:settings.catalogNumber,logo:settings.logo||'',qrImage:settings.qrImage||'',showQR:settings.showQR,caption:settings.caption,scenes:[],music:[]};
  if(output.url){let u;try{u=new URL(output.url);}catch(_){throw Error('公開URLを確認してください');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('公開URLはHTTP(S)で指定してください');}
  const durations=[...settings.scenes.map(s=>s?.duration),settings.endDuration];
  let fixed=0;for(const duration of durations)if(duration!==undefined)fixed+=number(duration,'シーンの秒数',.5,180);
  const automatic=durations.filter(d=>d===undefined).length;
  if((automatic && settings.duration-fixed<automatic*.5)||(!automatic&&Math.abs(settings.duration-fixed)>.001))throw Error('シーンの秒数の合計を動画の長さに合わせてください（空欄は残り時間を均等配分）');
  const lengths=durations.map(d=>d??(settings.duration-fixed)/automatic);let cursor=0;
  settings.scenes.forEach((s,i)=>{
   if(!s||!Number.isInteger(s.chapter)||s.chapter< -1||s.chapter>=config.chapters.length)throw Error('紹介シーンの章を選び直してください');
   const image=s.chapter===-1?config.cover:(config.chapters[s.chapter].image||config.cover);
   if(!imageFile(image))throw Error('紹介シーンに章画像またはジャケット画像が必要です');
   output.scenes.push({start:cursor,end:cursor+lengths[i],image,text:text(s.text,'紹介文'),kicker:text(s.kicker||'','補助見出し',80),ending:false});cursor+=lengths[i];
  });
  if(!Number.isInteger(settings.endChapter)||settings.endChapter< -1||settings.endChapter>=config.chapters.length)throw Error('エンドカードの背景を選び直してください');
  const endImage=settings.endChapter===-1?(config.cover||config.chapters.find(c=>c.image)?.image):(config.chapters[settings.endChapter].image||config.cover);
  output.endCover=settings.endCover||config.cover||endImage;
  if(!imageFile(output.endCover))throw Error('エンドカードのジャケット画像を確認してください');
  if(!imageFile(endImage))throw Error('エンドカード用のジャケットまたは章画像が必要です');
  output.scenes.push({start:cursor,end:settings.duration,image:endImage,text:'',ending:true});
  output.crossfade=settings.music.length>1?Math.min(.8,settings.duration/(settings.music.length*4)):0;
  if(settings.crossfade!==undefined)output.crossfade=settings.music.length>1?number(settings.crossfade,'曲間クロスフェード（秒）',.1,Math.min(5,settings.duration/settings.music.length/2)):0;
  const clip=(settings.duration+output.crossfade*Math.max(0,settings.music.length-1))/Math.max(1,settings.music.length);
  settings.music.forEach(m=>{
   if(!m||!Number.isInteger(m.track)||!config.tracks[m.track])throw Error('使用曲を選び直してください');
   number(m.start,'曲の開始位置（秒）',0,86400);
   output.music.push({file:(config.audioBase||'')+config.tracks[m.track].file,title:config.tracks[m.track].title,start:m.start,duration:clip});
  });
  return output;
 }
 function remap(config,kind,index,other){
  if(kind==='chapter'&&config.trailer?.endChapter>=0){const value=config.trailer.endChapter;config.trailer.endChapter=other===null?(value===index?-2:value>index?value-1:value):value===index?other:value===other?index:value;}
  const items=kind==='chapter'?config.trailer?.scenes:config.trailer?.music;
  for(const item of items||[]){const value=item[kind];if(value<0)continue;if(other===null)item[kind]=value===index?-2:value>index?value-1:value;else item[kind]=value===index?other:value===other?index:value;}
 }
 const api={defaults,plan,remap};if(typeof module!=='undefined')module.exports=api;root.AlbumTrailer=api;
})(typeof window!=='undefined'?window:globalThis);
