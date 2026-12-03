'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseScenario}=require('./player.js');
const {validate}=require('./setup.js');
const {renderHTML}=require('./setup.js');
const shared={id:'ogp',title:'Album',description:'Intro',tracks:[],chapters:[],cover:'image/cover.png',ogp:{url:'https://example.com/music/',title:'A "quote" <script>',description:'A&B',image:'image/share photo.jpg'}};
const sharedHTML=renderHTML('<head><title>New Album</title></head>',shared);
const analyticsConfig={...shared,analytics:{measurementId:'G-ABC1234567'}};
for(const measurementId of ['G-ABC','G-ABC1234567\"><script>',7,null,'gtm-ABC1234567'])assert.throws(()=>validate({...shared,analytics:{measurementId}}),/GA4/);
assert(!renderHTML('<head></head>',analyticsConfig).includes('googletagmanager'));
assert(!renderHTML('<head></head>',shared,{analytics:true}).includes('googletagmanager'));
const trackedHTML=renderHTML('<head></head>',analyticsConfig,{analytics:true});
assert(trackedHTML.includes('G-ABC1234567'));
const tagCode=trackedHTML.match(/<!-- album-kit:analytics -->\s*<script>([\s\S]*?)<\/script>/)[1];
for(const [protocol,hostname,preview,studio,expected] of [['https:','example.com',false,false,1],['file:','',false,false,0],['http:','localhost',false,false,0],['http:','127.0.0.1',false,false,0],['http:','[::1]',false,false,0],['https:','example.com',true,false,0],['https:','example.com',false,true,0]]){
 const requests=[],nodes=[],saved=new Map(),win={ALBUM_PREVIEW:preview,ALBUM_STUDIO:studio,addEventListener(){}};let ready,reloads=0;
 const make=()=>({children:[],handlers:{},append(...items){this.children.push(...items);},setAttribute(){},addEventListener(k,fn){this.handlers[k]=fn;},focus(){}});
 vm.runInNewContext(tagCode,{window:win,navigator:{language:'en'},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)},location:{protocol,hostname,pathname:'/album/',reload(){reloads++;}},document:{addEventListener(k,fn){ready=fn;},createElement:make,body:{append(...items){nodes.push(...items);}},head:{append(node){requests.push(node.src);}}}});ready();
 assert.equal(requests.length,0,'No Google request before consent');
 if(expected){
  const banner=nodes[0],buttons=banner.children.at(-1).children;assert.equal(banner.hidden,false);
  buttons[1].handlers.click();assert.equal(requests.length,0);assert.equal(banner.hidden,true);
  nodes[1].handlers.click();buttons[0].handlers.click();assert.equal(requests.length,1);
  assert.equal(win.dataLayer[3][0],'config');win.AlbumAnalytics('album_chapter_start',{chapter_number:1});assert.equal(win.dataLayer[4][1],'album_chapter_start');
  nodes[1].handlers.click();buttons[1].handlers.click();assert.equal(win['ga-disable-G-ABC1234567'],true);assert.equal(win.AlbumAnalytics,undefined);assert.equal(reloads,1);
 }else assert.equal(nodes.length,0);
}
assert(sharedHTML.includes('content="https://example.com/music/image/share%20photo.jpg"'));
assert(sharedHTML.includes('content="A &quot;quote&quot; &lt;script&gt;"'));
assert(sharedHTML.includes('content="A&amp;B"'));assert(sharedHTML.includes('summary_large_image'));
assert(!renderHTML('<head></head>',{...shared,ogp:{}}).includes('property="og:image"'));
assert(renderHTML('<head></head>',{...shared,ogp:{url:'https://example.com/music/index.html'}}).includes('https://example.com/music/image/cover.png'));
for(const ogp of [{url:'javascript:alert(1)'},{url:'https://user:secret@example.com/'},{image:'../share.png'},{image:'https://example.com/x.png'},{title:7}])assert.throws(()=>validate({...shared,ogp}));
assert.deepEqual(parseScenario('#Artist\nFirst page.[p]\nSecond page.'),[{speaker:'Artist',text:'First page.',bgm:null,image:null},{speaker:'Artist',text:'Second page.',bgm:null,image:null}]);
assert.equal(parseScenario('Artist\nNotes',['Artist'])[0].speaker,'Artist');
assert.equal(parseScenario('[playbgm storage="song.mp3"]First[p][stopbgm]Second')[1].bgm,null);
class Element {
 constructor(){this.children=[];this.style={setProperty(k,v){this[k]=v;}};this.classList={add(){},remove(){},toggle(){}};this.handlers={};this.open=false;}
 append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;}addEventListener(k,f){this.handlers[k]=f;}click(){this.handlers.click?.();}setAttribute(k,v){(this.attributes ||= {})[k]=v;}getAttribute(k){return this.attributes?.[k] ?? null;}focus(){}showModal(){this.open=true;}close(){this.open=false;}
 querySelectorAll(){return this.children.map(child=>child.children[1].children[2]);}
}
const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
let audio;
class Audio {
 constructor(){audio=this;this.handlers={};this.duration=NaN;this.currentTime=0;}
 addEventListener(k,f){this.handlers[k]=f;}play(){return Promise.resolve();}pause(){}removeAttribute(){}load(){this.duration=NaN;this.currentTime=0;}
}
const config={id:'test',title:'Album',audioBase:'mp3/',imageBase:'image/',tracks:[{file:'one.mp3',title:'One'},{file:'two.mp3',title:'Two'}],chapters:[{act:'01',title:'Notes',image:'image/cover.png',desktopPosition:'top',portraitPosition:'25% 50%',pages:[{text:'First',bgm:'one.mp3',portraitPosition:'63.7% 50%'},{text:'Second',bgm:null}]},{act:'02',title:'Credits',pages:[{text:'End'}]}]};
validate(config);
validate({...config,chapterUnit:'幕'});validate({...config,chapterUnit:''});
assert.throws(()=>validate({...config,chapterUnit:7}),/文字列/);
const viewportHandlers={};
const context={window:{ALBUM_CONFIG:config,innerWidth:390,innerHeight:844,addEventListener(k,fn){viewportHandlers[k]=fn;}},URL,Audio,document:{baseURI:'https://example.test/album/index.html',getElementById:el,createElement:()=>new Element(),addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}}};
vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),context);
assert.equal(el('chapters').children.length,2);
el('toolbar-toggle').click();assert.equal(el('toolbar-toggle').getAttribute('aria-expanded'),'true');
el('toolbar-toggle').click();assert.equal(el('toolbar-toggle').getAttribute('aria-expanded'),'false');
el('toolbar-toggle').click();
el('chapters').children[0].click();assert.equal(el('message').textContent,'First');assert.equal(el('game').style['--desktop-scene-position'],'center top');assert.equal(el('game').style['--scene-image'],'url("https://example.test/album/image/cover.png")');assert.equal(el('game').style['--portrait-focus'],'63.7% 50%');
assert.equal(el('toolbar-toggle').getAttribute('aria-expanded'),'false');
el('volume').handlers.input({target:{value:'27'}});assert.equal(audio.volume,.27);
el('toolbar-toggle').click();context.window.innerWidth=844;context.window.innerHeight=390;viewportHandlers.resize();assert.equal(el('toolbar-dialog').open,false);
el('toolbar-toggle').click();viewportHandlers.orientationchange();assert.equal(el('toolbar-dialog').open,false);
el('toolbar-toggle').click();assert.equal(el('toolbar-dialog').open,true);el('next').click();assert.equal(el('message').textContent,'First');
assert.equal(el('toolbar-layer').hidden,false);assert.equal(el('game').inert,true);
context.window.visualViewport={width:700,height:300,pageTop:123,pageLeft:4};
context.window.innerWidth=700;context.window.innerHeight=300;viewportHandlers.resize();
assert.equal(el('toolbar-layer').style.top,'123px');assert.equal(el('toolbar-layer').style.left,'4px');assert.equal(el('toolbar-layer').style.height,'300px');
el('toolbar-close').click();assert.equal(el('toolbar-dialog').open,false);assert.equal(el('history').hidden,false);
assert.equal(el('toolbar-layer').hidden,true);assert.equal(el('game').inert,false);
el('toolbar-toggle').click();el('toolbar-scrim').click();assert.equal(el('toolbar-dialog').open,false);
el('next').click();assert.equal(el('message').textContent,'Second');assert.equal(el('game').style['--portrait-focus'],'25% 50%');
el('next').click();assert(el('next-dialog').open);el('yes').click();assert.equal(el('message').textContent,'End');assert.equal(el('game').style['--desktop-scene-position'],'center center');el('next').click();assert.equal(el('menu').hidden,false);
el('music-track').value='one.mp3';el('music-play').click();audio.duration=100;audio.handlers.loadedmetadata();el('music-seek').handlers.input({target:{value:'42'}});assert.equal(audio.currentTime,42);
audio.handlers.ended();assert.equal(el('music-track').value,'two.mp3');el('music-mode').click();assert.equal(audio.loop,true);audio.handlers.ended();assert.equal(el('music-track').value,'two.mp3');
console.log('PASS: scenario parsing, chapter transitions, artwork URLs, page crop inheritance, audio seeking and repeat.');

// The same track restarts at chapter entry, but continues across ordinary pages.
el('music-track').value='one.mp3';el('music-play').click();audio.currentTime=42;
el('chapters').children[0].click();assert.equal(audio.currentTime,0);
config.chapters[0].pages[1].bgm='one.mp3';
config.chapters[1].pages[0].bgm='one.mp3';
audio.currentTime=12;el('next').click();assert.equal(audio.currentTime,12);
el('next').click();el('yes').click();assert.equal(audio.currentTime,0);
el('sound').click();audio.currentTime=8;
el('chapters').children[0].click();assert.equal(audio.currentTime,0);assert.equal(el('sound').getAttribute('aria-pressed'),'true');assert.equal(el('sound').getAttribute('aria-label'),'BGMのミュートを解除');
assert.equal(audio.volume,.27,'Muting must retain the selected volume');
el('sound').click();el('menu-button').click();
config.chapters[0].pages[1].bgm=null;delete config.chapters[1].pages[0].bgm;
console.log('PASS: chapter entry restarts identical BGM, page turns preserve position and BGM OFF is retained.');

assert.throws(()=>validate({...config,chapters:[{title:'Invalid',desktopPosition:'invalid',pages:[{text:'Note'}]}]}),/center/);

const colored=parseScenario('#Artist\nBefore[p]\n[bg color="black" effect="fade" time="800"]Dark[p]Still dark[p]\n[image storage="scene.png" effect="black" time="1600"]Back');
assert.equal(colored[1].backgroundColor,'#000000');assert.equal(colored[1].transition,'fade');assert.equal(colored[1].transitionDuration,800);
assert.equal(colored[2].backgroundColor,'#000000');assert.equal(colored[2].transition,undefined);
assert.equal(colored[3].backgroundColor,undefined);assert.equal(colored[3].image,'scene.png');assert.equal(colored[3].transition,'black');
assert.equal(parseScenario('[bg color="white"]White')[0].backgroundColor,'#ffffff');
assert.equal(parseScenario('[bg]Default')[0].image,null);
for(const invalid of [{backgroundColor:'red'},{backgroundColor:'#000; url(x)'},{transition:'unknown'},{transitionDuration:NaN},{transitionDuration:-1},{transitionDuration:10001}])
 assert.throws(()=>validate({...config,chapters:[{title:'Invalid',pages:[{text:'Note',...invalid}]}]}));

config.chapters[0].pages.push({text:'Dark',backgroundColor:'#000000',transition:'fade',transitionDuration:800},{text:'White',backgroundColor:'#ffffff'},{text:'Restored'});
el('chapters').children[0].click();el('next').click();el('next').click();
assert.equal(el('game').style['--scene-image'],'none');assert.equal(el('game').style['--scene-color'],'#000000');assert.equal(el('reading-area').hidden,false);assert.equal(el('message').textContent,'Dark');
el('next').click();assert.equal(el('game').style['--scene-color'],'#ffffff');
el('next').click();assert.equal(el('game').style['--scene-color'],'transparent');assert.equal(el('game').style['--scene-image'],'url("https://example.test/album/image/cover.png")');
el('history').click();assert.equal(el('history-dialog').open,true);el('history-close').click();assert.equal(el('game').style['--scene-color'],'transparent');
console.log('PASS: color background tags, effect validation, immediate fallback, backward navigation and image restoration.');

async function checkAnimations(){
 const active=[];let removed=0;
 Element.prototype.remove=function(){removed++;};
 Element.prototype.animate=function(frames,options){
  let resolve,reject;const finished=new Promise((a,b)=>{resolve=a;reject=b;});
  const animation={finished,frames,options,resolve,cancel(){reject(new Error('Cancelled'));}};
  active.push(animation);return animation;
 };
 nodes.clear();
 const animated={...config,chapters:[{act:'01',title:'Effects',image:'image/cover.png',pages:[
  {text:'Image'}, {text:'Black',backgroundColor:'#000000',transition:'fade',transitionDuration:800},
  {text:'Same black',backgroundColor:'#000000',transition:'fade'},
  {text:'White',backgroundColor:'#ffffff',transition:'black',transitionDuration:1600},
  {text:'Image again',transition:'crossfade',transitionDuration:300}
 ]}]};
 const animatedContext={...context,window:{ALBUM_CONFIG:animated},getComputedStyle:()=>({background:'rgb(0, 0, 0)',borderRadius:'8px',top:'0px',filter:'none',transform:'none'}),document:{...context.document,querySelector:()=>el('backdrop')}};
 vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),animatedContext);
 el('chapters').children[0].click();el('next').click();
 assert.equal(active.length,2);assert.equal(active[0].options.duration,800);assert.equal(el('game').style['--scene-color'],'#000000');
 el('history').click();assert.equal(active.length,2);el('history-close').click();assert.equal(active.length,2,'History must not restart background transitions');
 // Rapid next cancels both overlays; an identical background creates no animation.
 el('next').click();assert.equal(active.length,2);assert.equal(removed,2);
 el('next').click();assert.equal(active.length,4);assert.equal(active[2].frames[0].opacity,0);assert.equal(el('game').style['--scene-color'],'#000000');
 active[2].resolve();active[3].resolve();
 for(let i=0;i<6;i++)await Promise.resolve();
 assert.equal(el('game').style['--scene-color'],'#ffffff');assert.equal(active.length,6);assert.equal(active[4].frames[0].opacity,1);
 // Interrupt black's return phase by moving to another background.
 el('next').click();assert.equal(el('game').style['--scene-color'],'transparent');assert.equal(active.length,8);
 el('menu-button').click();assert.equal(el('menu').hidden,false);assert.equal(removed,6);
 for(let i=0;i<6;i++)await Promise.resolve();
 assert.equal(el('menu').hidden,false);
 console.log('PASS: animated fades, black midpoint, unchanged backgrounds, rapid navigation cancellation and menu cleanup.');
 // Chapter entry and the studio's exact-page preview fade from black once.
 animated.chapters[0].pages[0].transition='fade';
 animated.chapters[0].pages[0].transitionDuration=1200;
 nodes.clear();const previousCount=active.length;
 vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),{...animatedContext,window:{ALBUM_CONFIG:animated,ALBUM_PREVIEW_LOCATION:{chapter:'0',page:'0'}},URLSearchParams});
 assert.equal(active.length,previousCount+2);
 assert.equal(active.at(-1).frames[0].opacity,1);assert.equal(active.at(-1).frames[1].opacity,0);
 assert.equal(active.at(-1).options.duration,1200);
 assert.equal(el('reading-area').children.at(-1).style.background,'#000');
 assert.equal(el('reading-area').children.at(-1).className,'scene-transition-portrait');
 el('menu-button').click();assert.equal(el('menu').hidden,false);
 console.log('PASS: chapter opening and exact-page preview fade from black with the configured duration.');
}
function checkTypewriter(){
 nodes.clear();const pending=new Map();let timerId=0;
 const typed={...config,chapters:[{act:'01',title:'Typing',pages:[{text:'あ👨‍👩‍👧い'},{text:'次の本文'}]}]};
 vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),{...context,window:{ALBUM_CONFIG:typed},Intl,
  setTimeout(fn){pending.set(++timerId,fn);return timerId;},clearTimeout(id){pending.delete(id);}});
 const content=()=>el('message').children.at(-1).textContent;
 const tick=()=>{const [id,fn]=pending.entries().next().value;pending.delete(id);fn();};
 el('chapters').children[0].click();assert.equal(content(),'あ');assert.equal(el('next').style.visibility,'hidden');
 tick();assert.equal(content(),'あ👨‍👩‍👧');
 el('message').click();assert.equal(content(),'あ👨‍👩‍👧い');assert.equal(el('page-count').textContent,'1 / 2');assert.equal(pending.size,0);assert.equal(el('next').style.visibility,'visible');
 el('next').click();assert.equal(content(),'次');assert.equal(el('page-count').textContent,'2 / 2');
 while(pending.size)tick();assert.equal(content(),'次の本文');assert.equal(el('next').disabled,false);
 el('chapters').children[0].click();assert.equal(content(),'あ');el('menu-button').click();assert.equal(pending.size,0);
 console.log('PASS: grapheme reveal, tap to complete without advancing, natural completion, page changes and timer cleanup.');
}
function checkHistory(){
 nodes.clear();const pending=new Map(),handlers={},pageRoot={style:{overflow:'auto'}};let timerId=0;
 const sample={...config,chapters:[{act:'01',title:'History',pages:[{speaker:'Artist',text:'あ👨‍👩‍👧い',bgm:'one.mp3'},{text:'次の本文',bgm:'one.mp3'}]}]};
 const historyContext={...context,window:{ALBUM_CONFIG:sample},Intl,URLSearchParams,
  document:{...context.document,documentElement:pageRoot,scrollingElement:{scrollTop:0},addEventListener(k,f){(handlers[k] ||= []).push(f);}},
  setTimeout(fn,delay){pending.set(++timerId,{fn,delay});return timerId;},clearTimeout(id){pending.delete(id);}};
 const emit=(kind,event={})=>{for(const fn of handlers[kind]||[])fn(event);};
 const tick=()=>{const [id,{fn}]=pending.entries().next().value;pending.delete(id);fn();};
 const text=()=>el('message').children.at(-1).textContent;
 const log=()=>el('history-body').children.map(row=>row.children.at(-1).textContent);
 vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),historyContext);
 el('chapters').children[0].click();assert.equal(text(),'あ');audio.currentTime=17;
 el('history').click();assert.equal(el('history-dialog').open,true);assert.deepEqual(log(),['あ']);assert.equal(pending.size,0);assert.equal(pageRoot.style.overflow,'hidden');
 el('message').click();el('next').click();assert.equal(el('page-count').textContent,'1 / 2');assert.equal(audio.currentTime,17);
 el('history-close').click();assert.equal(pageRoot.style.overflow,'auto');assert.equal(pending.size,1);tick();assert.equal(text(),'あ👨‍👩‍👧');
 el('message').click();el('next').click();assert.equal(text(),'次');
 emit('keydown',{code:'ArrowLeft',target:{tagName:'DIV'},preventDefault(){}});assert.equal(el('history-dialog').open,true);assert.deepEqual(log(),['あ👨‍👩‍👧い','次']);
 el('history-dialog').handlers.contextmenu({preventDefault(){}});assert.equal(el('history-dialog').open,false);assert.equal(audio.currentTime,17);
 el('message').click();
 const target={closest(){return null;},scrollTop:0};let prevented=0;
 const wheel=()=>el('reader').handlers.wheel({deltaY:-20,target,preventDefault(){prevented++;}});
 historyContext.document.scrollingElement.scrollTop=20;wheel();assert.equal(prevented,0);
 historyContext.document.scrollingElement.scrollTop=0;target.scrollTop=10;wheel();assert.equal(prevented,0);
 target.scrollTop=0;wheel();assert.equal(prevented,1);assert.equal(el('history-dialog').open,true);el('history-close').click();
 // Long press is 500ms and cancels on motion, a second finger or scroll.
 const down=()=>el('reading-area').handlers.pointerdown({isPrimary:true,pointerType:'touch',clientX:10,clientY:10});
 down();assert.equal([...pending.values()].at(-1).delay,500);emit('pointermove',{clientX:25,clientY:10});assert.equal(pending.size,0);
 down();emit('pointerdown',{isPrimary:false});assert.equal(pending.size,0);
 down();emit('scroll');assert.equal(pending.size,0);
 down();emit('pointerup');assert.equal(pending.size,0);
 down();tick();assert.equal(el('history-dialog').open,true);emit('pointerup');el('history-close').click();el('reading-area').click();assert.equal(el('page-count').textContent,'2 / 2');
 el('menu-button').click();assert.equal(pending.size,0);assert.equal(pageRoot.style.overflow,'auto');
 el('chapters').children[0].click();el('history').click();assert.deepEqual(log(),['あ']);el('history-close').click();el('menu-button').click();
 // Exact-page preview must not disclose unvisited earlier pages.
 nodes.clear();vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),{...historyContext,window:{ALBUM_CONFIG:sample,ALBUM_PREVIEW_LOCATION:{chapter:0,page:1}}});
 el('history').click();assert.deepEqual(log(),['次']);el('history-dialog').handlers.cancel({preventDefault(){}});assert.equal(el('history-dialog').open,false);el('menu-button').click();
 console.log('PASS: chapter-scoped read-only history, partial graphemes, pause/resume, BGM continuity, preview isolation, wheel boundaries, 500ms hold cancellation and release suppression.');
}
function checkHistoryScrollExit(){
 nodes.clear();let now=1000;
 vm.runInNewContext(fs.readFileSync(require.resolve('./player.js'),'utf8'),{...context,window:{ALBUM_CONFIG:config},Date:{now:()=>now}});
 el('chapters').children[0].click();el('history').click();
 const body=el('history-body');body.scrollHeight=300;body.clientHeight=100;body.scrollTop=200;
 const wheel=deltaY=>body.handlers.wheel({deltaY,preventDefault(){}});
 wheel(40);assert.equal(el('history-dialog').open,false,'First downward gesture closes a log that opens at its end');
 now+=1000;el('history').click();body.scrollTop=0;wheel(40);body.scrollTop=200;body.handlers.scroll();
 now+=20;wheel(30);assert.equal(el('history-dialog').open,true,'Same wheel burst must not close history');
 now+=300;wheel(30);assert.equal(el('history-dialog').open,false);el('message').click();assert.equal(el('page-count').textContent,'1 / 5','Scroll exit must not advance text');
 now+=1000;el('history').click();body.scrollTop=200;
 const swipe=()=>{body.handlers.touchstart({touches:[{clientY:150}]});body.handlers.touchmove({touches:[{clientY:90}]});body.handlers.touchend({preventDefault(){}});};
 swipe();assert.equal(el('history-dialog').open,false,'First swipe closes when already at the end');
 now+=1000;el('history').click();body.scrollTop=0;body.handlers.scroll();
 body.handlers.touchstart({touches:[{clientY:150}]});body.handlers.touchmove({touches:[{clientY:90}]});body.scrollTop=200;body.handlers.scroll();body.handlers.touchend({preventDefault(){}});
 assert.equal(el('history-dialog').open,true,'Swipe arriving at end must stop first');swipe();assert.equal(el('history-dialog').open,false);
 now+=1000;el('history').click();body.scrollTop=20;wheel(40);now+=300;wheel(40);assert.equal(el('history-dialog').open,true,'Scrolling before the end must not close history');
 const dialog=el('history-dialog');dialog.getBoundingClientRect=()=>({left:100,right:600,top:100,bottom:500});
 const inside={target:dialog,clientX:150,clientY:150},outside={target:dialog,clientX:50,clientY:150};
 dialog.handlers.pointerdown(inside);dialog.handlers.click(inside);assert.equal(dialog.open,true,'Dialog padding stays open');
 dialog.handlers.pointerdown(inside);dialog.handlers.click(outside);assert.equal(dialog.open,true,'Dragging outside stays open');
 dialog.handlers.pointerdown(outside);dialog.handlers.pointercancel();dialog.handlers.click(outside);assert.equal(dialog.open,true,'Cancelled press stays open');
 dialog.handlers.pointerdown(outside);dialog.handlers.click(outside);assert.equal(dialog.open,false,'Backdrop click closes history');
 assert.equal(el('page-count').textContent,'1 / 5');el('menu-button').click();
 console.log('PASS: backlog end-stop then separate wheel/swipe to close, no mid-log dismissal and no page advancement.');
}
checkAnimations().then(()=>{checkTypewriter();checkHistory();checkHistoryScrollExit();}).catch(error=>{console.error(error);process.exitCode=1;});
