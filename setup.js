(function (root) {
  'use strict';
  // Four-color presets inspired by Color Hunt. No external requests or fonts.
  const palettes = {
    ocean: { label: 'Ocean / 海', colors: ['#102d3b','#193c49','#afe3db','#f4f5ef'] },
    teal: { label: 'Teal / 青緑', colors: ['#222831','#393e46','#00adb5','#eeeeee'], source: 'https://colorhunt.co/palette/222831393e4600adb5eeeeee' },
    forest: { label: 'Forest / 森', colors: ['#1a3636','#40534c','#d6bd98','#f4f2e9'] },
    plum: { label: 'Plum / 紫', colors: ['#352f44','#5c5470','#b9b4c7','#faf0e6'] },
    paper: { label: 'Paper / 紙', colors: ['#faf7f0','#f0e9dc','#784f35','#302b27'], light: true }
  };
  const fonts = {
    mincho: { label: '明朝', family: '"Yu Mincho", "Hiragino Mincho ProN", serif' },
    gothic: { label: 'ゴシック', family: '"Yu Gothic", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif' },
    system: { label: 'システム', family: 'system-ui, sans-serif' }
  };
  function validate(config, sources = {}) {
    if (!config || !/^[a-zA-Z0-9_-]+$/.test(config.id || '')) throw new Error('album.config.js: id は英数字・_・-で指定してください');
    if (typeof config.title !== 'string' || !config.title.trim()) throw new Error('アルバムの title が必要です');
    if (config.analytics !== undefined) {
      if (!config.analytics || typeof config.analytics !== 'object' || Array.isArray(config.analytics)) throw new Error('アクセス解析設定が不正です');
      const id = config.analytics.measurementId;
      if (id !== undefined && (typeof id !== 'string' || (id !== '' && !/^G-[A-Z0-9]{10}$/.test(id)))) throw new Error('GA4測定IDは G- に続く10桁の英数字で指定してください');
      if (config.analytics.privacyUrl) {
        let url; try { url = new URL(config.analytics.privacyUrl); } catch (_) { throw new Error('プライバシーポリシーURLはHTTP(S)で指定してください'); }
        if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error('プライバシーポリシーURLは認証情報のないHTTP(S)で指定してください');
      }
    }
    if (config.ogp !== undefined) {
      if (!config.ogp || typeof config.ogp !== 'object' || Array.isArray(config.ogp)) throw new Error('OGP設定が不正です');
      for (const key of ['title','description','image','url']) if (config.ogp[key] !== undefined && typeof config.ogp[key] !== 'string') throw new Error('OGP設定は文字列で指定してください');
      if (config.ogp.url) {
        let url;try { url = new URL(config.ogp.url); } catch (_) { throw new Error('公開URLはhttps://などから始まる絶対URLで指定してください'); }
        if (!['https:','http:'].includes(url.protocol) || url.username || url.password) throw new Error('公開URLは認証情報を含まないHTTP(S)のURLで指定してください');
      }
      if (config.ogp.image && (!/\.(png|jpe?g|webp|gif|avif)$/i.test(config.ogp.image) || /[%\\\x00-\x1f?#:]/.test(config.ogp.image) || config.ogp.image.startsWith('/') || config.ogp.image.split('/').some(p=>!p || p==='.' || p==='..'))) throw new Error('OGP画像はプロジェクト内の画像パスで指定してください');
    }
    if (config.chapterUnit !== undefined && typeof config.chapterUnit !== 'string') throw new Error('シナリオの単位は文字列で指定してください');
    if (!Array.isArray(config.tracks) || !Array.isArray(config.chapters)) throw new Error('tracks と chapters は配列で指定してください');
    const files = new Set();
    for (const track of config.tracks) {
      if (!track.file || !track.title || files.has(track.file)) throw new Error('楽曲には重複しない file と title が必要です');
      files.add(track.file);
    }
    for (const chapter of config.chapters) {
      if (!chapter.title) throw new Error('章の title が必要です');
      if (chapter.desktopPosition !== undefined && !['center','top'].includes(chapter.desktopPosition)) throw new Error('PCの背景画像位置は center または top で指定してください');
      if (chapter.pages) {
        if (!Array.isArray(chapter.pages) || !chapter.pages.length || chapter.pages.some(p => typeof p.text !== 'string' || !p.text.trim())) throw new Error('pages に本文を指定してください');
        for (const page of chapter.pages) {
          if (page.backgroundColor !== undefined && !/^#[0-9a-f]{6}$/i.test(page.backgroundColor)) throw new Error('背景色は #RRGGBB で指定してください');
          if (page.transition !== undefined && !['instant','fade','crossfade','black'].includes(page.transition)) throw new Error('背景の切り替えは instant / fade / crossfade / black で指定してください');
          if (page.transitionDuration !== undefined && (!Number.isInteger(page.transitionDuration) || page.transitionDuration < 0 || page.transitionDuration > 10000)) throw new Error('切り替え時間は0〜10000ミリ秒で指定してください');
        }
      } else if (typeof sources[chapter.file] !== 'string' || !sources[chapter.file].trim()) throw new Error('シナリオがありません: ' + chapter.file);
    }
    if (config.colors && (!Array.isArray(config.colors) || config.colors.length !== 4 || config.colors.some(c => !/^#[0-9a-f]{6}$/i.test(c)))) throw new Error('colors は #RRGGBB の4色で指定してください');
    if (config.theme && !palettes[config.theme]) throw new Error('不明な theme: ' + config.theme);
    if (config.font && !fonts[config.font]) throw new Error('不明な font: ' + config.font);
    return config;
  }
  // Serialized into published HTML; keep this function self-contained.
  function consentBootstrap(id, albumId, privacyUrl) {
    document.addEventListener('DOMContentLoaded', function () {
      if (window.ALBUM_PREVIEW || window.ALBUM_STUDIO || !/^https?:$/.test(location.protocol) || /^(localhost|127\.[\d.]+|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.localhost')) return;
      const key = 'album-kit-consent-v1:' + albumId + ':' + id + ':' + location.pathname;
      const ttl = 180 * 86400000;
      let accepted = false, loaded = false, choice = null;
      try { const stored = JSON.parse(localStorage.getItem(key)); if (stored && ['granted','denied'].includes(stored.choice) && stored.time <= Date.now() && Date.now()-stored.time < ttl) choice = stored.choice; } catch (_) {}
      const ja = (navigator.language || 'en').startsWith('ja');
      const text = ja ? {
        title:'アクセス解析への同意', description:'作品の利用状況を把握するため、Google Analytics 4を使用します。許可するとCookie等を使い、閲覧URL・端末情報・章開始・音楽再生などをGoogleへ送信します。許可しなくても作品を利用できます。',
        allow:'解析を許可',deny:'許可しない',settings:'アクセス解析の設定',policy:'プライバシーポリシー',close:'変更せず閉じる',note:'選択はこのブラウザーに180日間保存され、ここからいつでも変更できます。許可の撤回時は計測を止めるためページを再読み込みします。'
      } : {
        title:'Analytics consent',description:'We use Google Analytics 4 to understand how this work is used. If you allow analytics, cookies and data such as the page URL, device information, chapter starts and music playback are sent to Google. You can use the work without allowing analytics.',
        allow:'Allow analytics',deny:'Reject analytics',settings:'Analytics settings',policy:'Privacy policy',close:'Close without changes',note:'Your choice is saved in this browser for 180 days and can be changed here at any time. Withdrawing consent reloads the page to stop tracking.'
      };
      const node = (tag, content, className) => { const el=document.createElement(tag); if(content)el.textContent=content;if(className)el.className=className;return el; };
      const banner=node('section',null,'analytics-consent');banner.setAttribute('role','region');banner.setAttribute('aria-label',text.title);
      const heading=node('h2',text.title),description=node('p',text.description),note=node('p',text.note,'analytics-consent-note');
      const actions=node('div',null,'analytics-consent-actions');
      const allow=node('button',text.allow),deny=node('button',text.deny),close=node('button',text.close);
      for(const button of [allow,deny,close])button.type='button';
      actions.append(allow,deny,close);banner.append(heading,description,note);
      if(privacyUrl){const link=node('a',text.policy);link.href=privacyUrl;link.target='_blank';link.rel='noopener noreferrer';banner.append(link);}
      banner.append(actions);
      const settings=node('button',ja?'アクセス解析':'Analytics','analytics-consent-settings');settings.type='button';settings.setAttribute('aria-label',text.settings);settings.setAttribute('aria-expanded','false');
      function open(){banner.hidden=false;close.hidden=choice===null;settings.setAttribute('aria-expanded','true');}
      function hide(){banner.hidden=true;settings.setAttribute('aria-expanded','false');}
      function focusSettings(){
        if(settings.getClientRects && !settings.getClientRects().length)document.getElementById?.('toolbar-toggle')?.focus({preventScroll:true});
        else settings.focus({preventScroll:true});
      }
      function enable(){
        accepted=true;window['ga-disable-'+id]=false;
        if(loaded)return;loaded=true;
        window.dataLayer=window.dataLayer||[];
        function gtag(){window.dataLayer.push(arguments);}
        gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
        gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
        gtag('js',new Date());gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false});
        window.AlbumAnalytics=function(name,params){if(accepted)gtag('event',name,Object.assign({send_to:id},params));};
        const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.append(script);
      }
      function choose(value){
        choice=value;try{localStorage.setItem(key,JSON.stringify({choice:value,time:Date.now()}));}catch(_){}
        hide();
        if(value==='granted')enable();
        else {
          accepted=false;window['ga-disable-'+id]=true;window.AlbumAnalytics=undefined;
          if(loaded){
            // Expire the tag's identifiers at possible parent-domain/path scopes.
            const names=['_ga','_ga_'+id.slice(2).replaceAll('-','_')];
            const domains=['',...location.hostname.split('.').map((_,i,a)=>a.slice(i).join('.'))];
            const paths=['/',...location.pathname.split('/').map((_,i,a)=>a.slice(0,i+1).join('/')||'/')];
            for(const name of names)for(const domain of domains)for(const path of paths)document.cookie=name+'=; Max-Age=0; path='+path+(domain?'; domain='+domain:'');
            location.reload();
          }
        }
        focusSettings();
      }
      allow.addEventListener('click',()=>choose('granted'));deny.addEventListener('click',()=>choose('denied'));
      close.addEventListener('click',()=>{hide();focusSettings();});
      settings.addEventListener('click',()=>{document.getElementById?.('toolbar-dialog')?.close();open();deny.focus({preventScroll:true});});
      document.body.append(banner);
      const tools = document.getElementById?.('toolbar-tools');
      if (tools) tools.prepend(settings); else document.body.append(settings);
      if(choice==='granted')enable();
      if(choice===null)open();else hide();
      window.addEventListener('storage',event=>{if(event.key===key&&loaded){accepted=false;window['ga-disable-'+id]=true;location.reload();}});
    });
  }
  function renderHTML(html, config, {analytics = false} = {}) {
    validate(config);
    const escape = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const ogp = config.ogp || {}, title = ogp.title || config.title, description = ogp.description || config.description || '';
    const url = ogp.url ? new URL(ogp.url).href : '';
    const image = url && (ogp.image || config.cover) ? new URL(ogp.image || config.cover, url).href : '';
    const tags = [['property','og:type','website'],['property','og:title',title],['property','og:description',description],['property','og:url',url],['property','og:image',image],['name','description',description],['name','twitter:card',image?'summary_large_image':'summary'],['name','twitter:title',title],['name','twitter:description',description],['name','twitter:image',image]];
    html = html.replace(/<title>[\s\S]*?<\/title>/i,()=>'<title>'+escape(config.title)+'</title>');
    const meta = tags.filter(([, ,value])=>value).map(([attribute,key,value])=>'<meta '+attribute+'="'+key+'" content="'+escape(value)+'">').join('\n');
    // Only a published build may install the tag. Editable projects/previews stay offline.
    html = html.replace(/<!-- album-kit:analytics -->[\s\S]*?<!-- \/album-kit:analytics -->\n?/g, '');
    const id = config.analytics?.measurementId;
    const tag = analytics && id ? `<!-- album-kit:analytics -->
<script>(${consentBootstrap.toString()})(${[id,config.id,config.analytics.privacyUrl||''].map(value=>JSON.stringify(value).replace(/</g,'\u003c')).join(',')});</script>
<!-- /album-kit:analytics -->\n` : '';
    return html.replace('</head>',()=>meta+'\n'+tag+'</head>');
  }
  root.AlbumKit = { palettes, fonts, validate, renderHTML };
  if (typeof module !== 'undefined') module.exports = root.AlbumKit;
  if (typeof document === 'undefined' || root.ALBUM_STUDIO) return;
  const config = validate(root.ALBUM_CONFIG, root.SCENARIO_SOURCES);
  document.getElementById('album-root').innerHTML = root.ALBUM_TEMPLATE;
  const $ = id => document.getElementById(id);
  // Match the published control's presence without loading any analytics in Studio.
  if (root.ALBUM_PREVIEW && config.analytics?.measurementId) {
    const button=document.createElement('button');button.type='button';button.className='analytics-consent-settings';button.textContent='アクセス解析';
    const dialog=document.createElement('dialog');dialog.id='analytics-preview-dialog';
    const title=document.createElement('h2');title.textContent='アクセス解析（プレビュー）';
    const text=document.createElement('p');text.textContent='GA4測定IDが設定されています。本番では同意の設定を開きます。このプレビューは配置確認用で、Googleへの通信や同意の保存は行いません。';
    const close=document.createElement('button');close.type='button';close.textContent='× 閉じる';
    dialog.append(title,text,close);$('game').append(dialog);$('toolbar-tools').prepend(button);
    const hide=()=>{dialog.close();$('toolbar-toggle').focus({preventScroll:true});};
    close.addEventListener('click',hide);dialog.addEventListener('cancel',event=>{event.preventDefault();hide();});
    button.addEventListener('click',()=>{$('toolbar-dialog').close();$('toolbar-toggle').setAttribute('aria-expanded','false');dialog.showModal();close.focus();});
  }
  document.title = config.title;
  $('title').textContent = config.title;
  document.querySelector('.brand').textContent = config.brand || config.title;
  $('menu-brand').textContent = config.brand || config.title;
  $('album-description').textContent = config.description || '';
  $('track-count').textContent = '全' + config.tracks.length + '曲';
  const chapterUnit = config.chapterUnit?.trim() || '章';
  $('chapter-count').textContent = '全' + config.chapters.length + chapterUnit + ' ・ どの' + chapterUnit + 'からでも読めます';
  $('chapter-count').parentElement.parentElement.hidden = !config.chapters.length;
  document.querySelector('.music-panel').hidden = !config.tracks.length;
  const option = (value, text) => { const el = document.createElement('option'); el.value = value; el.textContent = text; return el; };
  config.tracks.forEach(track => $('music-track').append(option(track.file, track.title)));
  Object.entries(palettes).forEach(([key, value]) => $('theme-select').append(option(key, value.label)));
  if (config.colors) $('theme-select').append(option('custom', 'カスタム'));
  Object.entries(fonts).forEach(([key, value]) => $('font-select').append(option(key, value.label)));
  const key = config.id + '-appearance';
  let saved = {}; try { if (!root.ALBUM_PREVIEW) saved = JSON.parse(localStorage.getItem(key)) || {}; } catch (_) {}
  $('theme-select').value = palettes[saved.theme] || (saved.theme === 'custom' && config.colors) ? saved.theme : config.colors ? 'custom' : config.theme || 'ocean';
  $('font-select').value = fonts[saved.font] ? saved.font : config.font || 'mincho';
  const compact = typeof matchMedia === 'function' ? matchMedia('(max-width: 750px), (max-width: 1100px) and (max-height: 500px)') : null;
  function apply() {
    // Compact layouts always use the author's defaults, including on rotation.
    const theme = compact?.matches ? (config.colors ? 'custom' : config.theme || 'ocean') : $('theme-select').value;
    const font = compact?.matches ? config.font || 'mincho' : $('font-select').value;
    const preset = palettes[theme] || { colors: config.colors, light: config.light };
    const [bg, panel, accent, ink] = preset.colors;
    const style = document.documentElement.style;
    for (const [name, value] of Object.entries({bg, panel, accent, ink, muted: `color-mix(in srgb, ${ink} 72%, ${bg})`, 'display-font': fonts[font].family, 'body-font': fonts.gothic.family})) style.setProperty('--' + name, value);
    style.colorScheme = preset.light ? 'light' : 'dark';
    try { if (!root.ALBUM_PREVIEW && !compact?.matches) localStorage.setItem(key, JSON.stringify({theme, font: $('font-select').value})); } catch (_) {}
  }
  if (config.cover) document.documentElement.style.setProperty('--cover-image', 'url(' + JSON.stringify(new URL(config.cover, document.baseURI).href) + ')');
  $('theme-select').addEventListener('change', apply);
  $('font-select').addEventListener('change', apply);
  compact?.addEventListener('change', apply);
  apply();
})(typeof window !== 'undefined' ? window : globalThis);
