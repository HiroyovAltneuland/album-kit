/* Uses the studio's existing draft, fields and persistence. */
let trailerState={state:'idle'},trailerPoll;
function updateTrailerSummary(){
 const node=document.getElementById('trailer-summary');if(!node)return;
 try{const p=window.AlbumTrailer.plan(config);node.textContent=p.duration+'秒 ／ '+p.scenes.length+'シーン（最後はエンドカード） ／ '+p.music.length+'曲 ／ '+p.width+'×'+p.height;node.classList.remove('error');}
 catch(error){node.textContent=error.message;node.classList.add('error');}
}
function showTrailerResult(){
 const node=document.getElementById('trailer-status');if(!node)return;
 node.textContent=trailerState.message||'作品情報・公開URL・章画像・曲は、この作品の設定を使います。';
 document.getElementById('trailer-progress').value=trailerState.progress||0;
 for(const id of ['trailer-storyboard-button','trailer-video-button'])document.getElementById(id).disabled=['starting','running','cancelling'].includes(trailerState.state)||Boolean(window.ALBUM_STUDIO_ADAPTER);
 const cancel=document.getElementById('trailer-cancel');if(cancel)cancel.hidden=trailerState.state!=='running';
 const result=document.getElementById('trailer-result');result.replaceChildren();
 if(trailerState.state==='complete'){
  const base='/trailer-output/'+encodeURIComponent(trailerState.id)+'/';
  result.append(element('p',{},'保存先: '+trailerState.folder),element('img',{src:base+'storyboard.jpg',alt:'生成したトレーラーの絵コンテ',class:'trailer-storyboard'}));
  if(trailerState.mode==='video')result.append(element('video',{src:base+'trailer.mp4',controls:'',preload:'metadata',class:'trailer-video'}),element('a',{href:base+'trailer.mp4',download:'trailer.mp4'},'MP4をダウンロード'));
 }
}
async function pollTrailer(){
 clearTimeout(trailerPoll);
 try{trailerState=await request('/api/trailer/status');showTrailerResult();if(['starting','running','cancelling'].includes(trailerState.state))trailerPoll=setTimeout(pollTrailer,1000);}
 catch(error){trailerState={state:'failed',message:error.message};showTrailerResult();}
}
async function makeTrailer(mode){
 if(window.ALBUM_STUDIO_ADAPTER)return;
 try{window.AlbumTrailer.plan(config);trailerState={state:'starting',progress:0,message:'入力と動画環境を確認しています…'};showTrailerResult();await request('/api/trailer/start',{config:clone(config),mode});await pollTrailer();}
 catch(error){trailerState={state:'failed',message:error.message};showTrailerResult();}
}
function renderTrailer(root){
 const settings=config.trailer ||= window.AlbumTrailer.defaults(config);
 root.append(element('h2',{},'トレーラー'),element('p',{},'作品の画像・音楽・紹介文から、LLMなしで告知動画を作ります。'),element('p',{class:'hint'},'生成は現在の編集内容のコピーを使います。元素材と保存済み原稿は変更せず、毎回新しい trailers フォルダへ出力します。設定を残すには上部の「保存」を押してください。'));
 field(root,'動画の長さ（秒）',settings.duration,v=>settings.duration=Number(v),{type:'number',hint:'5〜180秒。各シーンの時間が空欄なら均等配分'});
 field(root,'エンドカードの秒数',settings.endDuration,v=>{if(v==='')delete settings.endDuration;else settings.endDuration=Number(v);},{type:'number',hint:'空欄は自動。作品名とQRを読む時間を確保します'});
 field(root,'解像度',settings.resolution,v=>settings.resolution=v,{options:[['1080p','フルHD 1920×1080'],['720p','HD 1280×720（軽量）']]});
 field(root,'アルバム型番',settings.catalogNumber,v=>settings.catalogNumber=v);
 field(root,'エンドカードの作品名',settings.endTitle,v=>settings.endTitle=v,{type:'textarea',hint:'未指定は作品名。動画用に改行位置を指定できます'});
 field(root,'エンドカードの副題',settings.endSubtitle,v=>settings.endSubtitle=v);
 field(root,'上部の注記',settings.caption,v=>settings.caption=v,{hint:'任意。二次創作の表記など。紹介シーンの上部に表示します'});
 field(root,'エンドカードの背景',String(settings.endChapter??-1),v=>settings.endChapter=Number(v),{options:[...(settings.endChapter===-2?[['-2','削除済み・選び直してください']]:[]),['-1','ジャケット'],...config.chapters.map((c,i)=>[String(i),c.act+' '+c.title])]});
 const branding=element('details',{class:'group'});branding.append(element('summary',{},'ロゴ・QR'));
 imageField(branding,'ロゴ画像',settings,'logo');imageField(branding,'QR画像',settings,'qrImage');
 imageField(branding,'エンドカード専用ジャケット',settings,'endCover');
 field(branding,'QR表示',settings.showQR?'yes':'no',v=>settings.showQR=v==='yes',{options:[['yes','表示する'],['no','表示しない']]});
 branding.append(element('p',{class:'hint'},'QR画像が空なら「SNS共有・OGP設定」の公開URLから自動生成します。ロゴは全編右下、QRはエンドカード右下に配置します。'));root.append(branding);
 root.append(element('h3',{},'紹介シーン'));
 settings.scenes.forEach((scene,index)=>{const group=element('section',{class:'group'});heading(group,'シーン '+(index+1),settings.scenes,index);field(group,'画像',String(scene.chapter),v=>scene.chapter=Number(v),{options:[...(scene.chapter===-2?[['-2','削除済み・選び直してください']]:[]),['-1','ジャケット'],...config.chapters.map((c,i)=>[String(i),c.act+' '+c.title])]});field(group,'補助見出し',scene.kicker,v=>scene.kicker=v);field(group,'補助見出し',scene.kicker,v=>scene.kicker=v);field(group,'テロップ',scene.text,v=>scene.text=v,{type:'textarea',hint:'短い文を推奨。改行も使えます'});field(group,'シーンの秒数',scene.duration,v=>{if(v==='')delete scene.duration;else scene.duration=Number(v);},{type:'number',hint:'空欄は自動。残り時間を均等配分'});root.append(group);});
 root.append(button('紹介シーンを追加',()=>{if(settings.scenes.length>=12)return;settings.scenes.push({chapter:-1,text:''});changed();render();},{class:'add'}),element('p',{class:'hint'},'最後に作品名・ブランド・全曲数・公開URL・ジャケットのエンドカードを自動追加します。'));
 root.append(element('h3',{},'使用曲'));
 field(root,'曲間クロスフェード（秒）',settings.crossfade,v=>{if(v==='')delete settings.crossfade;else settings.crossfade=Number(v);},{type:'number',hint:'空欄は自動。動画と同じ切り替えにしたい場合は秒数を指定します'});
 settings.music.forEach((music,index)=>{const group=element('section',{class:'group'});heading(group,'使用曲 '+(index+1),settings.music,index);field(group,'楽曲',String(music.track),v=>music.track=Number(v),{options:[...(music.track===-2?[['-2','削除済み・選び直してください']]:[]),...config.tracks.map((t,i)=>[String(i),t.title])]} );field(group,'曲の開始位置（秒）',music.start,v=>music.start=Number(v),{type:'number'});root.append(group);});
 root.append(button('使用曲を追加',()=>{if(settings.music.length>=6||!config.tracks.length)return;settings.music.push({track:0,start:0});changed();render();},{class:'add'}),element('p',{class:'hint'},'各曲の使用時間は均等です。区間が音源の長さを超えるとエラーにし、勝手にループしません。曲をすべて削除すると無音動画になります。'),element('p',{id:'trailer-summary',class:'hint'}));
 if(window.ALBUM_STUDIO_ADAPTER)root.append(element('p',{class:'hint'},'体験版は設定・保存まで対応。「制作一式を保存」でZIPを解凍し、ローカル制作室で生成してください。素材は外部へ送信しません。'));
 else{root.append(element('p',{class:'hint'},'初回のみPython 3.10以上を用意し、album-kit/setup-trailer.bat（Macは .command）を実行します。動画用ライブラリは作品内に導入します。'),button('動画環境を確認',async()=>{try{const env=await request('/api/trailer/environment');trailerState={...trailerState,message:env.ready?'準備済み。使用フォント: '+env.font:env.message};showTrailerResult();}catch(e){status(e.message,true);}}));}
 const actions=element('div',{class:'trailer-actions'});actions.append(button('絵コンテを生成',()=>makeTrailer('storyboard'),{id:'trailer-storyboard-button'}),button('MP4を生成',()=>makeTrailer('video'),{id:'trailer-video-button',class:'primary'}));root.append(actions,element('progress',{id:'trailer-progress',max:'100',value:'0'}),element('p',{id:'trailer-status',role:'status','aria-live':'polite'}),element('div',{id:'trailer-result'}));root.append(button('生成を中止',async()=>{try{await request('/api/trailer/cancel',{});pollTrailer();}catch(e){status(e.message,true);}},{id:'trailer-cancel',hidden:''}));updateTrailerSummary();showTrailerResult();
 if(!window.ALBUM_STUDIO_ADAPTER&&trailerState.state==='idle')pollTrailer();
}
