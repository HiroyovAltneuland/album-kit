/* The source parser is also exported for dependency-free validation in Node. */
(function (root) {
  function parseScenario(source, speakerNames = []) {
    const tagged = /^#/m.test(source);
    const names = new Set(speakerNames);
    let speaker = '', buffer = '', bgm = null, image = null, backgroundColor, transition, transitionDuration;
    const pages = [];
    function flush() {
      if (buffer.trim()) {
        pages.push({ speaker, text: buffer.trim(), bgm, image,
          ...(backgroundColor ? {backgroundColor} : {}),
          ...(transition ? {transition,transitionDuration} : {}) });
        transition = undefined; transitionDuration = undefined;
      }
      buffer = '';
    }
    for (const raw of source.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line || /^[;*]/.test(line)) continue;
      if (line.startsWith('#') || (!tagged && names.has(line))) {
        flush(); speaker = line.startsWith('#') ? line.slice(1).trim() : line; continue;
      }
      const parts = line.split(/(\[[^\]]*\])/g).filter(Boolean);
      for (const part of parts) {
        if (part === '[p]') { flush(); continue; }
        if (part.startsWith('[')) {
          flush();
          const storage = /storage="([^"]+)"/.exec(part)?.[1];
          if (/^\[playbgm\b/.test(part)) bgm = storage;
          if (/^\[stopbgm\b/.test(part)) bgm = null;
          if (/^\[(image|bg)\b/.test(part)) {
            const color = /color="([^"]+)"/.exec(part)?.[1];
            if (color !== undefined) {
              backgroundColor = color === 'black' ? '#000000' : color === 'white' ? '#ffffff' : color;
              image = null;
            } else { image = storage || null; backgroundColor = undefined; }
            transition = /effect="([^"]+)"/.exec(part)?.[1] || 'instant';
            const time = /time="([^"]+)"/.exec(part)?.[1];
            transitionDuration = time === undefined ? 800 : Number(time);
          }
        } else buffer += part;
      }
      if (tagged) { if (buffer) buffer += '\n'; }
      else { flush(); speaker = ''; }
    }
    flush();
    return pages;
  }
  if (typeof module !== 'undefined') module.exports = { parseScenario };
  if (typeof document === 'undefined') return;
  if (!root.ALBUM_CONFIG) throw new Error('album.config.js を読み込んでください');
  const $ = id => document.getElementById(id);
  const sources = root.SCENARIO_SOURCES || {};
  const config = root.ALBUM_CONFIG;
  const toolbarToggle = $('toolbar-toggle'), toolbarTools = $('toolbar-tools'), toolbarDialog = $('toolbar-dialog');
  const toolbarLayer = $('toolbar-layer');
  const volumeControl = $('volume-control');
  $('menu-volume-slot').append(volumeControl);
  let menuOverflow = '', gameWasInert = false;
  function positionToolbar() {
    if (!toolbarDialog.open) return;
    const viewport = root.visualViewport;
    Object.assign(toolbarLayer.style, {
      left:(viewport?.pageLeft ?? root.scrollX ?? 0)+'px',
      top:(viewport?.pageTop ?? root.scrollY ?? 0)+'px',
      width:(viewport?.width ?? root.innerWidth ?? 390)+'px',
      height:(viewport?.height ?? root.innerHeight ?? 844)+'px'
    });
  }
  function closeToolbar() {
    toolbarToggle.setAttribute('aria-expanded', 'false');
    toolbarTools.classList.remove('is-open');
    if (toolbarDialog.open) {
      toolbarDialog.open = false; toolbarLayer.hidden = true;
      $('game').inert = gameWasInert;
      if (document.documentElement) document.documentElement.style.overflow = menuOverflow;
      toolbarToggle.focus({preventScroll:true});
    }
  }
  toolbarToggle.addEventListener('click', () => {
    const open = toolbarToggle.getAttribute('aria-expanded') !== 'true';
    toolbarToggle.setAttribute('aria-expanded', String(open));
    toolbarTools.classList.toggle('is-open', open);
    if (open) {
      toolbarDialog.open = true; toolbarLayer.hidden = false;
      toolbarLayer.classList.toggle('chapter-context', current >= 0);
      gameWasInert = Boolean($('game').inert); $('game').inert = true;
      if (document.documentElement) { menuOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; }
      positionToolbar(); $('toolbar-close').focus();
    } else closeToolbar();
  });
  $('toolbar-close').addEventListener('click', closeToolbar);
  $('toolbar-scrim').addEventListener('click', closeToolbar);
  // Avoid native dialog/top-layer and fixed-position hit testing on iOS.
  if (typeof root.addEventListener === 'function') {
    let landscape = root.innerWidth > root.innerHeight;
    root.addEventListener('orientationchange', closeToolbar);
    root.screen?.orientation?.addEventListener('change', closeToolbar);
    root.addEventListener('resize', () => {
      const next = root.innerWidth > root.innerHeight;
      if (next !== landscape) { landscape = next; closeToolbar(); }
      else positionToolbar();
    });
    root.addEventListener('scroll', positionToolbar, {passive:true});
    root.visualViewport?.addEventListener('resize', positionToolbar);
    root.visualViewport?.addEventListener('scroll', positionToolbar);
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toolbarToggle.getAttribute('aria-expanded') === 'true') {
      closeToolbar(); toolbarToggle.focus();
    }
    if (event.key === 'Tab' && toolbarDialog.open) {
      const controls = Array.from(toolbarDialog.querySelectorAll('button,input,select,a[href],[tabindex="0"]')).filter(node=>!node.disabled && !node.hidden && node.getClientRects().length);
      if (!controls.length) { event.preventDefault(); toolbarDialog.focus(); return; }
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
    }
  });
  const chapters = config.chapters.map(chapter => ({ ...chapter, pages: chapter.pages || parseScenario(sources[chapter.file] || '', config.speakers) }));
  for (const chapter of chapters) { if (!chapter.pages.length) throw new Error('本文がありません: ' + chapter.title); }
  const storageKey = config.id + '-read';
  let current = -1, page = 0, enabled = true, track = null;
  let completed = [];
  try { completed = JSON.parse(localStorage.getItem(storageKey) || '[]'); if (!Array.isArray(completed)) completed = []; } catch (_) {}
  const audio = new Audio(); audio.loop = false; audio.volume = .4;
  const equalizer = $('music-equalizer');
  const equalizerColumns = equalizer ? Array.from(equalizer.children) : [];
  let audioContext, analyser, frequencyData, equalizerFrame = null, equalizerActive = false;
  function prepareEqualizer() {
    const Context = root.AudioContext || root.webkitAudioContext;
    // Local file playback must keep working even when Web Audio disallows file origins.
    if (!Context || root.location?.protocol === 'file:') return;
    try {
      if (!audioContext) {
        audioContext = new Context();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 8192;
        analyser.smoothingTimeConstant = .75;
        analyser.minDecibels = -80;
        analyser.maxDecibels = -15;
        frequencyData = new Uint8Array(analyser.frequencyBinCount);
        const source = audioContext.createMediaElementSource(audio);
        // Keep the audible route independent of the visualization.
        source.connect(audioContext.destination);
        source.connect(analyser);
      }
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    } catch (_) { /* Visualization support must not prevent playback. */ }
  }
  function drawEqualizer() {
    equalizerFrame = null;
    if (!equalizerActive || !analyser || !frequencyData) return;
    if (!document.hidden && current < 0) {
      analyser.getByteFrequencyData(frequencyData);
      const upper = Math.min(20000, audioContext.sampleRate / 2);
      const binHz = audioContext.sampleRate / analyser.fftSize;
      equalizerColumns.forEach((column, band) => {
        // Sixteen logarithmic bands from 20 Hz to the audible/Nyquist limit.
        const low = 20 * Math.pow(upper / 20, band / 16);
        const high = 20 * Math.pow(upper / 20, (band + 1) / 16);
        const first = Math.max(1, Math.ceil(low / binHz));
        const end = Math.min(frequencyData.length, Math.max(first + 1, Math.ceil(high / binHz)));
        let power = 0;
        for (let bin = first; bin < end; bin++) {
          const db = analyser.minDecibels + frequencyData[bin] / 255 * (analyser.maxDecibels - analyser.minDecibels);
          power += Math.pow(10, db / 10);
        }
        const db = 10 * Math.log10(power / Math.max(1, end - first) || 1e-12);
        const level = Math.max(0, Math.min(1, (db - analyser.minDecibels) / (analyser.maxDecibels - analyser.minDecibels)));
        const lit = Math.ceil(level * column.children.length);
        Array.from(column.children).forEach((square, row) => { square.style.opacity = row < lit ? '1' : '.12'; });
      });
    }
    equalizerFrame = root.requestAnimationFrame(drawEqualizer);
  }
  function setEqualizer(active) {
    equalizerActive = active;
    if (equalizer) equalizer.classList.toggle('is-active', active);
    if (equalizerFrame !== null) { root.cancelAnimationFrame(equalizerFrame); equalizerFrame = null; }
    if (active && analyser && typeof root.requestAnimationFrame === 'function') drawEqualizer();
    else equalizerColumns.forEach(column => Array.from(column.children).forEach(square => { square.style.opacity = '.12'; }));
  }
  for (const event of ['pause', 'ended', 'waiting', 'seeking', 'emptied', 'error']) {
    audio.addEventListener(event, () => setEqualizer(false));
  }
  audio.addEventListener('error', () => { $('music-status').textContent = '音源を読み込めませんでした。ファイルを確認してください。'; });
  let loopMusic = false;
  function formatTime(seconds) {
    const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }
  function updateSeek() {
    const duration = track && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const position = duration ? Math.min(Math.max(audio.currentTime || 0, 0), duration) : 0;
    $('music-seek').disabled = !duration;
    $('music-seek').max = String(duration);
    $('music-seek').value = String(position);
    $('music-seek').setAttribute('aria-valuetext', formatTime(position) + ' / ' + formatTime(duration));
    $('music-elapsed').textContent = formatTime(position);
    $('music-duration').textContent = formatTime(duration);
  }
  for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'emptied']) audio.addEventListener(event, updateSeek);
  $('music-seek').addEventListener('input', event => {
    if (!track || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const position = Number(event.target.value);
    if (!Number.isFinite(position)) return;
    audio.currentTime = Math.min(Math.max(position, 0), audio.duration);
    updateSeek();
  });
  const musicFiles = config.tracks.map(track => track.file);
  function measure(name, params) {
    if (!root.ALBUM_PREVIEW && !root.ALBUM_STUDIO && typeof root.AlbumAnalytics === 'function') root.AlbumAnalytics(name, params);
  }
  audio.addEventListener('playing', () => {
    setEqualizer(true);
    if (track) measure('album_music_play', {track_number:musicFiles.indexOf(track)+1,play_context:current>=0?'chapter':'menu'});
  });
  function musicStatus() {
    $('music-status').textContent = '再生中：' + (config.tracks.find(item => item.file === track)?.title || track);
  }
  $('music-mode').addEventListener('click', () => {
    loopMusic = !loopMusic;
    $('music-mode').setAttribute('aria-pressed', String(loopMusic));
    $('music-mode').title = loopMusic ? 'リピートをオフにする（現在はこの曲を繰り返す）' : 'リピートをオンにする（現在は次の曲へ）';
    $('music-mode-status').textContent = loopMusic ? 'この曲を繰り返す' : '曲が終わったら次の曲へ';
    if (current < 0) audio.loop = loopMusic;
  });
  audio.addEventListener('ended', () => {
    if (current >= 0 || !track || loopMusic || !musicFiles.length) return;
    const index = musicFiles.indexOf(track);
    const following = musicFiles[(index + 1) % musicFiles.length];
    $('music-track').value = following;
    playTrack(following); musicStatus();
  });
  function updateSoundButton() {
    const label = enabled ? 'BGMをミュート' : 'BGMのミュートを解除';
    $('sound').setAttribute('aria-label', label); $('sound').title = label;
    $('sound').setAttribute('aria-pressed', String(!enabled));
    $('sound').classList.toggle('is-muted', !enabled);
  }
  updateSoundButton();
  $('music-play').addEventListener('click', () => {
    const selected = $('music-track').value || musicFiles[0];
    if (!musicFiles.includes(selected)) return;
    enabled = true; updateSoundButton(); playTrack(selected);
    musicStatus();
  });
  $('music-stop').addEventListener('click', () => {
    audio.pause(); $('music-status').textContent = '一時停止中';
  });
  $('music-track').addEventListener('change', () => {
    playTrack(null); $('music-status').textContent = '「▶」で選択した曲を再生します';
  });
  function chapterImage(index) { return chapters[index].image || config.cover || ''; }
  chapters.forEach((chapter, index) => {
    const button = document.createElement('button');
    button.className = 'chapter';
    button.style.setProperty('--crop', chapter.crop || '50%');
    button.style.setProperty('--tone', chapter.tone || 'none');
    const thumb = document.createElement('div'); thumb.className = 'thumbnail';
    const img = document.createElement('img'); if (chapterImage(index)) img.src = chapterImage(index); else thumb.hidden = true; img.alt = ''; thumb.append(img);
    const info = document.createElement('div'); info.className = 'chapter-info';
    const act = document.createElement('span'); act.className = 'act'; act.textContent = chapter.act;
    const title = document.createElement('h3'); title.textContent = chapter.title;
    const mark = document.createElement('span'); mark.className = 'read-mark'; mark.textContent = completed.includes(index) ? '読了' : '読む';
    info.append(act, title, mark); button.append(thumb, info);
    button.addEventListener('click', () => start(index)); $('chapters').append(button);
  });
  function playTrack(next) {
    if (next && enabled) prepareEqualizer();
    audio.loop = current >= 0 || loopMusic;
    if (next !== track) {
      audio.pause(); track = next;
      if (next) audio.src = root.ALBUM_PREVIEW && /^(blob:|https?:)/.test(next) ? next : (config.audioBase || '') + encodeURIComponent(next);
      else { audio.removeAttribute('src'); audio.load(); }
      updateSeek();
    }
    if (track && enabled) audio.play().catch(() => { $('music-status').textContent = '再生できませんでした。音源を確認して再生を押してください。'; });
  }
  let sceneKey = null, finishScene = () => {};
  function changeScene(key, apply, effect, duration) {
    finishScene();
    if (key === sceneKey) { apply(); return; }
    const entering = sceneKey === null;
    const animate = effect !== 'instant' && duration > 0 &&
      typeof getComputedStyle === 'function' && typeof document.createElement('div').animate === 'function' &&
      !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    sceneKey = key;
    if (!animate) { apply(); return; }
    const layers = [];
    const surfaces = [document.querySelector('.backdrop'), $('reading-area')];
    for (const surface of surfaces) {
      const computed = getComputedStyle(surface);
      const layer = document.createElement('div');
      layer.className = surface === surfaces[0] ? 'scene-transition-backdrop' : 'scene-transition-portrait';
      layer.setAttribute('aria-hidden','true');
      Object.assign(layer.style, {position:'absolute',inset:'0',pointerEvents:'none',
        background:entering || effect === 'black' ? '#000' : computed.background,
        borderRadius:computed.borderRadius});
      if (surface === surfaces[0]) {
        Object.assign(layer.style,{top:computed.top,zIndex:'-1',
          filter:entering || effect === 'black' ? 'none' : computed.filter,transform:computed.transform});
        $('game').append(layer);
      } else { layer.style.zIndex='1';surface.append(layer); }
      layers.push(layer);
    }
    let animations = [], finished = false;
    const clean = () => { animations.forEach(a=>a.cancel());layers.forEach(layer=>layer.remove()); };
    finishScene = () => { if(finished)return;finished=true;apply();clean(); };
    const run = (from,to,time) => {
      animations=layers.map(layer=>layer.animate([{opacity:from},{opacity:to}],{duration:time,fill:'forwards',easing:'ease-in-out'}));
      return Promise.all(animations.map(a=>a.finished));
    };
    if(effect === 'black' && !entering) {
      run(0,1,duration/2).then(()=>{if(finished)return;apply();return run(1,0,duration/2);}).then(()=>{if(!finished)finishScene();}).catch(()=>{});
    } else {
      apply();run(1,0,duration).then(()=>{if(!finished)finishScene();}).catch(()=>{});
    }
  }
  let textTimer = null, finishText = null, resumeText = null, revealedText = '';
  const history = new Map();
  let backlogOpen = false, historyFocus = null, savedOverflow = '';
  function rememberText() {
    if (current < 0) return;
    if ((history.get(page) || '').length <= revealedText.length) history.set(page, revealedText);
  }
  function cancelText() {
    if (textTimer !== null) clearTimeout(textTimer);
    textTimer = null; finishText = null; resumeText = null;
  }
  function showText(text) {
    cancelText();
    revealedText = ''; rememberText();
    const message = $('message');
    $('next').style.visibility = 'hidden';
    $('next').disabled = true;
    $('end-hint').style.visibility = 'hidden';
    // Reserve the full passage's layout so revealing text never moves the controls.
    if (typeof setTimeout !== 'function' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      message.textContent = text;
      revealedText = text; rememberText();
      $('next').style.visibility = 'visible'; $('next').disabled = false;
      $('end-hint').style.visibility = 'visible';
      return;
    }
    message.textContent = '';
    message.setAttribute('aria-live', 'off');
    const layout = document.createElement('span'), visible = document.createElement('span');
    layout.className = 'message-layout'; layout.setAttribute('aria-hidden','true'); layout.textContent = text;
    visible.className = 'message-visible'; message.append(layout, visible);
    const letters = typeof Intl !== 'undefined' && Intl.Segmenter
      ? Array.from(new Intl.Segmenter('ja',{granularity:'grapheme'}).segment(text), item=>item.segment) : Array.from(text);
    let count = 0;
    finishText = () => {
      cancelText(); message.setAttribute('aria-live','polite'); visible.textContent = text;
      revealedText = text; rememberText();
      $('next').style.visibility = 'visible'; $('next').disabled = false;
      $('end-hint').style.visibility = 'visible';
    };
    const tick = () => {
      if (backlogOpen) return;
      visible.textContent = letters.slice(0, ++count).join('');
      revealedText = visible.textContent; rememberText();
      if (count >= letters.length) finishText();
      else textTimer = setTimeout(tick, 30);
    };
    resumeText = tick;
    tick();
  }
  let historyBottomReady = false, historyWheelTime = -Infinity, historyTouch = null, historyScrollIntent = false;
  const historyBody = $('history-body');
  const historyAtBottom = () => historyBody.scrollTop + historyBody.clientHeight >= historyBody.scrollHeight - 2;
  function resetHistoryScroll() { historyBottomReady = false; historyWheelTime = -Infinity; historyTouch = null; historyScrollIntent = false; }
  function scrollHistory() {
    resetHistoryScroll(); historyBody.scrollTop = historyBody.scrollHeight;
    // Opening at the latest entry already counts as having reached the end.
    historyBottomReady = true;
  }
  function closeHistoryFromScroll() {
    suppressClickUntil = Date.now() + 900;
    closeHistory();
  }
  historyBody.addEventListener('wheel', event => {
    if (!backlogOpen || event.ctrlKey) return;
    if (event.deltaY <= 0) { historyBottomReady = false; historyScrollIntent = false; historyWheelTime = Date.now(); return; }
    historyScrollIntent = true;
    const now = Date.now(), separateGesture = now - historyWheelTime > 240;
    historyWheelTime = now;
    if (!historyAtBottom()) { historyBottomReady = false; return; }
    event.preventDefault();
    if (historyBottomReady && separateGesture) closeHistoryFromScroll();
    else historyBottomReady = true;
  }, {passive:false});
  historyBody.addEventListener('scroll', () => {
    if (!historyAtBottom()) historyBottomReady = false;
    else if (historyScrollIntent) historyBottomReady = true;
  });
  historyBody.addEventListener('touchstart', event => {
    historyTouch = event.touches.length === 1 ? {y:event.touches[0].clientY,delta:0,ready:historyBottomReady && historyAtBottom()} : null;
  }, {passive:true});
  historyBody.addEventListener('touchmove', event => {
    if (!historyTouch || event.touches.length !== 1) { historyTouch = null; return; }
    historyTouch.delta = historyTouch.y - event.touches[0].clientY;
    if (historyTouch.delta > 36) historyScrollIntent = true;
    if (historyTouch.delta < -10) { historyBottomReady = false; historyTouch.ready = false; historyScrollIntent = false; }
  }, {passive:true});
  historyBody.addEventListener('touchend', event => {
    const touch = historyTouch; historyTouch = null;
    if (!touch || !backlogOpen || touch.delta < 36 || !historyAtBottom()) return;
    if (touch.ready) { event.preventDefault(); closeHistoryFromScroll(); }
    else historyBottomReady = true;
  }, {passive:false});
  historyBody.addEventListener('touchcancel', () => { historyTouch = null; historyBottomReady = false; });
  function openHistory() {
    if (current < 0 || backlogOpen || $('next-dialog').open) return;
    cancelHold(); closeToolbar(); rememberText();
    backlogOpen = true;
    if (textTimer !== null) clearTimeout(textTimer);
    textTimer = null;
    historyFocus = document.activeElement;
    $('history-chapter').textContent = chapters[current].act + '：' + chapters[current].title;
    const body = $('history-body'); body.replaceChildren();
    for (const [index, text] of [...history].sort((a,b)=>a[0]-b[0])) {
      const item = chapters[current].pages[index], row = document.createElement('article');
      row.className = 'history-entry' + (index === page ? ' is-current' : '');
      const meta = document.createElement('div'); meta.className = 'history-meta';
      const speaker = document.createElement('span'); speaker.textContent = item.speaker || '地の文';
      const number = document.createElement('span'); number.className = 'history-page';
      number.textContent = `${index + 1} / ${chapters[current].pages.length}`;
      meta.append(speaker, number); row.append(meta);
      if (index === page) {
        const state = document.createElement('p'); state.className = 'history-state';
        state.textContent = text.length < item.text.length ? '現在のページ・表示途中' : '現在のページ'; row.append(state);
      }
      const passage = document.createElement('p'); passage.className = 'history-text'; passage.textContent = text;
      row.append(passage); body.append(row);
    }
    if (document.documentElement) {
      savedOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    $('history-dialog').showModal(); scrollHistory(); $('history-close').focus();
  }
  function restoreHistory(resume = true) {
    if (!backlogOpen) return;
    backlogOpen = false;
    if (document.documentElement) document.documentElement.style.overflow = savedOverflow;
    if (resume) {
      (historyFocus && typeof historyFocus.focus === 'function' ? historyFocus : $('history')).focus({preventScroll:true});
      if (resumeText) textTimer = setTimeout(resumeText, 30);
    }
  }
  function closeHistory(resume = true) {
    restoreHistory(resume);
    if ($('history-dialog').open) $('history-dialog').close();
  }
  $('history').addEventListener('click', openHistory);
  $('history-close').addEventListener('click', () => closeHistory());
  $('history-latest').addEventListener('click', scrollHistory);
  $('history-dialog').addEventListener('cancel', event => { event.preventDefault(); closeHistory(); });
  $('history-dialog').addEventListener('close', () => { if (!$('history-dialog').open) restoreHistory(); });
  const historyDialog = $('history-dialog');
  let historyBackdropPress = false;
  function outsideHistory(event) {
    if (event.target !== historyDialog) return false;
    const rect = historyDialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom;
  }
  historyDialog.addEventListener('pointerdown', event => {
    historyBackdropPress = outsideHistory(event);
  });
  historyDialog.addEventListener('pointercancel', () => { historyBackdropPress = false; });
  historyDialog.addEventListener('click', event => {
    const dismiss = historyBackdropPress && outsideHistory(event);
    historyBackdropPress = false;
    if (dismiss) { suppressClickUntil = Date.now() + 300; closeHistory(); }
  });
  $('history-dialog').addEventListener('contextmenu', event => {
    event.preventDefault();
    if (event.pointerType !== 'touch' && Date.now() > suppressClickUntil) closeHistory();
  });
  // Keep ordinary scrolling available until the reader reaches its top edge.
  $('reader').addEventListener('wheel', event => {
    if (current < 0 || backlogOpen || event.ctrlKey || event.buttons || event.deltaY >= -1 ||
        event.target.closest('button,input,select,textarea') || $('next-dialog').open) return;
    if ((document.scrollingElement?.scrollTop || 0) > 1) return;
    for (let node = event.target; node && node !== document; node = node.parentElement) {
      if (node.scrollTop > 1) return;
    }
    event.preventDefault(); openHistory();
  }, {passive:false});
  let holdTimer = null, holdStart = null, heldOpen = false, suppressClickUntil = 0;
  function cancelHold() {
    if (holdTimer !== null) clearTimeout(holdTimer);
    holdTimer = null; holdStart = null;
  }
  $('reading-area').addEventListener('pointerdown', event => {
    cancelHold();
    if (current < 0 || backlogOpen || event.isPrimary === false || !['touch','pen'].includes(event.pointerType)) return;
    holdStart = {x:event.clientX,y:event.clientY};
    holdTimer = setTimeout(() => {
      heldOpen = true; suppressClickUntil = Date.now() + 900; openHistory();
    }, 500);
  });
  document.addEventListener('pointerdown', event => { if (event.isPrimary === false) cancelHold(); });
  document.addEventListener('pointermove', event => {
    if (holdStart && Math.hypot(event.clientX-holdStart.x,event.clientY-holdStart.y)>10) cancelHold();
  });
  for (const kind of ['pointerup','pointercancel']) document.addEventListener(kind, () => {
    cancelHold(); if (heldOpen) { suppressClickUntil = Date.now()+900; heldOpen = false; }
  });
  document.addEventListener('scroll', cancelHold, true);
  if (typeof root.addEventListener === 'function') root.addEventListener('blur', cancelHold);
  $('reading-area').addEventListener('contextmenu', event => {
    if (event.pointerType === 'touch' || heldOpen || Date.now() < suppressClickUntil) event.preventDefault();
  });
  function render() {
    const chapter = chapters[current], item = chapter.pages[page];
    const background = item.image ? (config.imageBase || '') + item.image : chapterImage(current);
    // CSS is served from album-kit/: resolve images against the HTML, not the stylesheet.
    const color = item.backgroundColor || '';
    const apply = () => {
    $('game').style.setProperty('--scene-image', color ? 'none' : background ? `url(${JSON.stringify(new URL(background, document.baseURI).href)})` : 'none');
    $('game').style.setProperty('--scene-color', color || 'transparent');
    $('game').classList.toggle('solid-scene', Boolean(color));
    $('game').style.setProperty('--desktop-scene-position', chapter.desktopPosition === 'top' ? 'center top' : 'center center');
    $('game').style.setProperty('--portrait-focus', item.portraitPosition || chapter.portraitPosition || chapter.crop || 'center');
    $('reading-area').hidden = !color && !background;
    };
    changeScene(JSON.stringify([current,color || background,item.portraitPosition || chapter.portraitPosition,chapter.desktopPosition]),apply,item.transition || 'instant',item.transitionDuration ?? 800);
    $('chapter-title').textContent = chapter.act + '：' + chapter.title;
    $('page-count').textContent = `${page + 1} / ${chapter.pages.length}`;
    $('speaker').textContent = item.speaker;
    $('speaker').hidden = !item.speaker;
    showText(item.text);
    $('progress-fill').style.width = ((page + 1) / chapter.pages.length * 100) + '%';
    $('end-hint').textContent = page === chapter.pages.length - 1 ? (current === chapters.length - 1 ? 'クリックでメニューへ' : 'クリックで読了') : '';
    playTrack(item.bgm);
  }
  function start(index, requestedPage = 0) {
    closeHistory(false); cancelHold(); history.clear();
    closeToolbar();
    finishScene(); sceneKey = null;
    // Chapter entry is a musical cue, even when the previous track is identical.
    playTrack(null);
    current = index; page = Math.max(0, Math.min(chapters[index].pages.length - 1, Number.isInteger(requestedPage) ? requestedPage : 0));
    measure('album_chapter_start', {chapter_number:index+1});
    $('menu').hidden = true; $('reader').hidden = false; $('menu-button').hidden = false;
    $('game').classList.add('playing'); render(); $('reader').setAttribute('tabindex','-1'); $('reader').focus();
    toolbarTools.append(volumeControl, $('history'));
    $('reader-toggle-slot').append(toolbarToggle); toolbarDialog.classList.remove('menu-context'); $('history').hidden = false;
  }
  function menu() {
    closeHistory(false); cancelHold(); history.clear();
    cancelText();
    closeToolbar();
    finishScene(); sceneKey = null;
    current = -1; playTrack(null);
    $('music-status').textContent = '「▶」で選択した曲を再生します';
    $('menu').hidden = false; $('reader').hidden = true; $('menu-button').hidden = true;
    $('game').classList.remove('playing');
    $('menu-volume-slot').append(volumeControl);
    $('toolbar-home').append(toolbarToggle); toolbarDialog.classList.add('menu-context'); $('history').hidden = true;
    $('chapters').querySelectorAll('.read-mark').forEach((mark, index) => mark.textContent = completed.includes(index) ? '読了' : '読む');
  }
  function next() {
    if (current < 0 || backlogOpen || toolbarDialog.open || Date.now() < suppressClickUntil || $('next-dialog').open) return;
    if (finishText) { finishText(); return; }
    if (page < chapters[current].pages.length - 1) { page++; render(); return; }
    if (!completed.includes(current)) completed.push(current);
    try { localStorage.setItem(storageKey, JSON.stringify(completed)); } catch (_) {}
    if (current === chapters.length - 1) { menu(); $('chapters').children[current < 0 ? chapters.length - 1 : current].focus(); return; }
    const following = chapters[current + 1];
    $('next-title').textContent = following.act + '：' + following.title;
    $('next-dialog').showModal(); $('yes').focus();
  }
  $('next').addEventListener('click', next);
  $('message').addEventListener('click', next);
  $('reading-area').addEventListener('click', next);
  $('menu-button').addEventListener('click', menu);
  $('yes').addEventListener('click', () => { $('next-dialog').close(); start(current + 1); });
  $('no').addEventListener('click', () => { $('next-dialog').close(); menu(); });
  $('next-dialog').addEventListener('cancel', event => { event.preventDefault(); $('next-dialog').close(); menu(); });
  $('sound').addEventListener('click', () => {
    enabled = !enabled; updateSoundButton();
    if (current < 0 && track) $('music-status').textContent = enabled ? '再生中' : 'BGM OFF：再生を一時停止しています';
    if (!enabled) audio.pause(); else playTrack(track);
  });
  function volumeChanged(value) {
    audio.volume = Number(value) / 100;
    $('volume').value = String(value);
  }
  $('volume').addEventListener('input', event => volumeChanged(event.target.value));
  // Studio can open the exact page being edited without changing the published UI.
  const previewLocation = root.ALBUM_PREVIEW_LOCATION ? new URLSearchParams(root.ALBUM_PREVIEW_LOCATION) : typeof location !== 'undefined' && root.ALBUM_PREVIEW ? new URLSearchParams(location.hash.slice(1)) : null;
  if (previewLocation && previewLocation.has('chapter')) {
    const index = Number(previewLocation.get('chapter')), requestedPage = Number(previewLocation.get('page'));
    if (Number.isInteger(index) && chapters[index]) start(index, requestedPage);
  }
  document.addEventListener('keydown', event => {
    if (current < 0 || backlogOpen || toolbarDialog.open || $('next-dialog').open || /^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'ArrowRight') { event.preventDefault(); next(); }
    if (event.code === 'ArrowLeft') { event.preventDefault(); openHistory(); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
