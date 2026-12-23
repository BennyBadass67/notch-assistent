// Visual/geometry test: run with NOTCH_TEST=1 under xvfb. Not shipped behaviour.
const fs = require('fs'); const ART = (() => { try { return fs.readFileSync('/tmp/cover.b64', 'utf8'); } catch { return ''; } })();
exports.run = ({ trayPush, showPortal, openFull, getFull, win, place, setOpen, handle, getOpen, screen, openSettings }) => {
  const out = process.env.NOTCH_OUT || '/tmp/notch-shots'; fs.mkdirSync(out, { recursive: true });
  const shot = async (n) => { const img = await win.webContents.capturePage(); fs.writeFileSync(`${out}/${n}.png`, img.toPNG()); return win.getBounds(); };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const type = (t) => win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value=${JSON.stringify(t)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
  win.webContents.on('console-message', (e, l, m) => { if (!/Security Warning/.test(m)) console.log('RENDERER', m); });
  win.webContents.once('did-finish-load', async () => {
    const d = screen.getPrimaryDisplay(); const res = {};
    try { win.webContents.setZoomFactor(parseFloat(process.env.NOTCH_ZOOM || '1') || 1); } catch {} // Chromium persists per-origin zoom in the profile; force it every run
    if (process.env.NOTCH_ONLY === 'timerscroll') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(220); setOpen(false,true); await sleep(250);
      await js(`selectNookTab(nookTabs.find(b=>b.dataset.t==='tim'));
        timers = Array.from({length:12},(_,i)=>({id:i+1,label:'Timer '+(i+1),due:Date.now()+(i+1)*60000})); drawTims();
        $('timlist').scrollTop=300; const old=$('timlist').scrollTop;
        timers[0].label='Endret navn'; drawTims(); if ($('timlist').scrollTop !== old) throw new Error('Timer refresh jumped to start');
        $('timlist').querySelector('[data-timer-id="11"]').focus();
        timers.splice(10,1); drawTims();
        if(document.activeElement.dataset.timerId !== '12' || document.activeElement.getBoundingClientRect().bottom > $('timlist').getBoundingClientRect().bottom) throw new Error('Focused replacement timer is offscreen');`);
      await sleep(700); await shot('timer-scroll');
      console.log('TIMER SCROLL QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'closebutton') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(880);
      await js(`setSpeaking(true);`);
      if (!await js(`$('closecmd').getBoundingClientRect().width > 0 && getComputedStyle($('closecmd').firstElementChild).display !== 'none'`)) throw new Error('Close button hidden during speech');
      await shot('close-button');
      await js(`$('closecmd').click();`); await sleep(200);
      if (getOpen() || !await js(`!speaking && !isl.classList.contains('open')`)) throw new Error('Close button did not stop speech and close');
      console.log('CLOSE BUTTON QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'artbutton') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(880);
      await js(`applyMedia({title:'Testlåt',artist:'Notch',status:'Paused',pos:12,dur:90}); $('closecmd').focus();`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
      await sleep(650);
      await js(`const art=document.querySelector('#music button.art'); if (document.activeElement !== art || !art.matches(':focus-visible')) throw new Error('Cover is not keyboard reachable');
        if (document.querySelector('#music [data-c=toggle]').getAttribute('aria-label') !== 'Spill av') throw new Error('Play button label is stale');`);
      await shot('art-button');
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Space'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Space'});
      await sleep(700); if (!getFull() || getFull().isDestroyed()) { console.log('Cover did not open full player'); require('electron').app.exit(1); return; }
      console.log('ART BUTTON QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'panelfocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      if (!await js(`inp.focus(); content.inert && document.activeElement !== inp`)) { console.error('Collapsed panel still accepts focus'); require('electron').app.exit(1); return; }
      setOpen(true); await sleep(800);
      if (!await js(`!content.inert && document.activeElement === inp`)) { console.error('Open panel did not get command focus'); require('electron').app.exit(1); return; }
      await shot('panel-focus-open');
      setOpen(false,true,'note'); await sleep(700);
      if (!await js(`!content.inert && document.activeElement.dataset.t === 'note'`)) { console.error('Keyboard Nook lost tab focus'); require('electron').app.exit(1); return; }
      setOpen(false); await sleep(650);
      if (!await js(`inp.focus(); content.inert && document.activeElement !== inp`)) { console.error('Closed panel regained focus'); require('electron').app.exit(1); return; }
      console.log('PANEL FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'focusretry') {
      await sleep(650);
      const originalFocus = win.webContents.focus, originalIsFocused = win.isFocused;
      let calls = 0;
      win.webContents.focus = function() { calls++; return originalFocus.call(this); };
      win.isFocused = () => true;
      setOpen(true); await sleep(860);
      if (calls !== 1) { console.error('Already-focused window was refocused', calls); require('electron').app.exit(1); return; }
      win.isFocused = () => false;
      setOpen(true); await sleep(25); setOpen(true); await sleep(165);
      if (calls !== 5) { console.error('Unexpected count for overlapping requests', calls); require('electron').app.exit(1); return; }
      setOpen(false); await sleep(810);
      if (calls !== 5) { console.error('Closed window retried focus', calls); require('electron').app.exit(1); return; }
      win.webContents.focus = originalFocus; win.isFocused = originalIsFocused;
      console.log('FOCUS RETRY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'speechunavailable') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(350);
      await js(`(async () => {
        const text = 'Hele svaret vises selv om stemmen er utilgjengelig.';
        for (const tts of [{ttsPieces() {throw new Error('offline')}}, {ttsPieces:async () => [text], ttsChunk() {throw new Error('offline')}}, {ttsPieces:async () => [text], ttsChunk:async () => ({ok:false})}]) {
          isl.classList.add('thinking'); await speakSubtitled(text,{ok:true,text},tts);
          if (speaking || isl.classList.contains('thinking') || out.textContent !== text) throw new Error('Unavailable speech hid written answer');
        }
      })()`);
      await sleep(800); await shot('speech-unavailable');
      console.log('SPEECH UNAVAILABLE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'speechsyncedselection') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(800);
      await js(`window.originalAudio = Audio;
        window.Audio = class { constructor() { window.qaAudio = this; this.currentTime = 1; this.duration = 2; } play() { return Promise.resolve(); } pause() {} };
        window.qaSpoken = speakSubtitled('Dette er hele svaret.',{ok:true,text:'Dette er hele svaret.'},{
          ttsPieces: async text => [text], ttsChunk: async () => ({ok:true,audio:new Uint8Array(1),words:[{t:0,text:'Dette'},{t:10,text:'er'},{t:20,text:'hele'},{t:30,text:'svaret.'}]})
        }); void 0;`);
      await sleep(450);
      if (!await js(`speaking && out.textContent === 'Dette er hele svaret.'`)) { console.error('Timed subtitle did not render'); require('electron').app.exit(1); return; }
      await js(`(() => { out.focus({preventScroll:true}); const range = document.createRange(); range.selectNodeContents(out.querySelector('.sub')); getSelection().removeAllRanges(); getSelection().addRange(range); qaAudio.ended = true; qaAudio.onended(); })(); qaSpoken`);
      if (!await js(`!speaking && getSelection().toString() === 'Dette er hele svaret.'`)) { console.error('Completing timely speech cleared the selection'); require('electron').app.exit(1); return; }
      await sleep(400); await shot('speech-synced-selection');
      await js(`window.qaSpoken = speakSubtitled('Første del. Andre del.',{ok:true,text:'Første del. Andre del.'},{
          ttsPieces: async () => ['Første del.'], ttsChunk: async () => ({ok:true,audio:new Uint8Array(1)})
        }); void 0;`);
      await sleep(400);
      await js(`(() => { out.focus(); const box = out.querySelector('.sub'), range = document.createRange(); range.selectNodeContents(box.firstChild); getSelection().removeAllRanges(); getSelection().addRange(range); qaAudio.ended = true; qaAudio.onended(); })(); qaSpoken`);
      if (!await js(`out.textContent === 'Første del. Andre del.' && getSelection().toString() === 'Første'`)) { console.error('Restoring unsaid suffix cleared the selected prefix'); require('electron').app.exit(1); return; }
      await sleep(400); await shot('speech-suffix-selection'); await js(`window.Audio = originalAudio; void 0;`);
      console.log('SYNCED SPEECH SELECTION QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'speechslow' || process.env.NOTCH_ONLY === 'speechselect') {
      const withAudio = process.env.NOTCH_ONLY === 'speechselect';
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(240);
      await js(`window.slowText = 'Et svar som skal vises før stemmen er klar.';
        window.slowSpeech = speakSubtitled(slowText,{ok:true,text:slowText}, {
          ttsPieces: () => new Promise(r => window.finishSlow = r), ttsChunk: async () => ${withAudio ? '({ok:true,audio:new Uint8Array([0])})' : 'null'}
        }); void 0;`);
      await sleep(1400);
      if (!await js(`out.textContent === slowText && !speaking && !isl.classList.contains('thinking')`)) { console.error('Slow preparation hid answer'); require('electron').app.exit(1); return; }
      if (withAudio) await js(`(() => { const r = document.createRange(); r.selectNodeContents(out.querySelector('.sub')); getSelection().removeAllRanges(); getSelection().addRange(r); })()`);
      await js(`finishSlow(['test']); slowSpeech`);
      if (withAudio && !await js(`getSelection().toString() === slowText`)) { console.error('Finishing late audio reset selected text'); require('electron').app.exit(1); return; }
      await shot(withAudio ? 'speech-late-selection' : 'speech-preparation-late');
      if (!await js(`out.textContent === slowText && !speaking`)) { console.error('Failed audio erased answer'); require('electron').app.exit(1); return; }
      console.log('SPEECH SLOW QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'toastlifecycle') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(700);
      await js(`inp.value = 'test'; window.qaPending = submitCommand(() => new Promise(done => window.qaAnswer = done)); void 0;`);
      await js(`showToast({title:'Timer',body:'Ferdig',ms:450,speak:true});
        if (!speaking || isl.classList.contains('thinking') || out.textContent !== 'Timer: Ferdig') throw new Error('Toast left the island in thinking state');
        qaAnswer({ok:false,text:'Det nye svaret.'}); qaPending`);
      await sleep(650);
      if (!getOpen() || !await js(`!speaking && !audio && out.textContent === 'Det nye svaret.'`)) { console.error('Timer toast closed a newer answer'); require('electron').app.exit(1); return; }
      await shot('toast-keeps-answer');
      console.log('TOAST LIFECYCLE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'previewlifecycle') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(700);
      await js(`showPreview(); inp.value = 'Kladd';`);
      await sleep(5500);
      if (!getOpen() || !await js(`!speaking && inp.value === 'Kladd'`)) { console.error('Settings preview closed an unsent draft'); require('electron').app.exit(1); return; }
      await js(`showPreview();`); await sleep(250);
      await js(`inp.value = 'test'; submitCommand(async () => ({ok:false,text:'Dette svaret skal bli stående.'})); void 0;`);
      await sleep(5400);
      if (!getOpen() || !await js(`out.textContent === 'Dette svaret skal bli stående.' && !speaking`)) { console.error('An old preview closed a newer answer'); require('electron').app.exit(1); return; }
      await shot('preview-keeps-answer');
      console.log('PREVIEW LIFECYCLE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'answerhold') {
      const js = text => win.webContents.executeJavaScript(text).catch(e => { console.error(e); require('electron').app.exit(1); throw e; });
      await sleep(650); setOpen(true); await sleep(880);
      await js(`show({ok:true,text:'Dette svaret kan kopieres.'}); inp.focus(); out.focus(); scheduleClose(100);`);
      await sleep(250);
      if (!getOpen()) throw new Error('Auto-close interrupted keyboard reading');
      await js(`(() => { $('closecmd').focus(); const selection = getSelection(); selection.removeAllRanges();
        const r = document.createRange(); r.selectNodeContents(out.firstElementChild); selection.addRange(r);
        if (selection.isCollapsed || !out.contains(selection.anchorNode)) throw new Error('Could not stage answer selection');
        scheduleClose(100); })()`);
      await sleep(250);
      if (!getOpen()) throw new Error('Auto-close interrupted text selection');
      await shot('short-answer-selection');
      await js(`(() => { const selection = getSelection();
        selection.setBaseAndExtent(content, Array.from(content.childNodes).indexOf(out) + 1, out.firstElementChild, 0);
        if (selection.isCollapsed || out.contains(selection.anchorNode) || !out.contains(selection.focusNode)) throw new Error('Could not stage backwards selection');
        scheduleClose(100); })()`);
      await sleep(250);
      if (!getOpen()) throw new Error('Auto-close interrupted backwards selection');
      await js(`getSelection().removeAllRanges(); inp.focus(); scheduleClose(100);`);
      await sleep(250);
      if (getOpen()) throw new Error('Idle panel did not close once selection was cleared');
      console.log('ANSWER HOLD QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'answerread') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(220);
      await js(`show({ok:true,text:Array.from({length:22},(_,i)=>'Linje '+(i+1)+': Her er mer av svaret.').join(String.fromCharCode(10))}); $('closecmd').focus();`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
      await sleep(300);
      await js(`if (document.activeElement !== out || !out.matches(':focus-visible') || out.scrollHeight <= out.clientHeight || getComputedStyle(out).userSelect !== 'text') throw new Error('Long answer is not keyboard reachable or selectable');`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'PageDown'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'PageDown'});
      await sleep(600);
      await js(`if (!out.scrollTop) throw new Error('Page Down did not scroll the answer');`);
      await shot('answer-read');
      await js(`(() => {
        let finish; window.finishAnswerQa = () => finish({ok:true,text:'Nytt svar'});
        inp.value = 'neste spørsmål'; submitCommand(() => new Promise(r => finish = r));
        if (out.scrollTop !== 0 || !out.querySelector('[role=status][aria-label="Notch tenker"]')) throw new Error('New answer did not reset the reading position or expose status');
        finishAnswerQa();
      })()`);
      console.log('ANSWER READ QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'opendraft') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(250);
      await js(`inp.value = 'minn meg på å lese'; inp.setSelectionRange(9,9);`);
      win.webContents.send('state', {open:true,speak:false}); await sleep(220);
      await js(`if (inp.value !== 'minn meg på å lese' || inp.selectionStart !== 9 || speakOn) throw new Error('Duplicate open reset draft or ignored voice setting');`);
      await shot('open-draft');
      await js(`show({ok:true,text:'Jeg leser dette svaret.'}); out.focus();`);
      win.webContents.send('state', {open:true,speak:true}); await sleep(220);
      if (!await js(`document.activeElement === out && speakOn && inp.value === 'minn meg på å lese'`)) { console.error('Duplicate open stole reading focus'); require('electron').app.exit(1); return; }
      await shot('open-keeps-reading-focus');
      setOpen(false); await sleep(120); setOpen(true); await sleep(220);
      await js(`if (inp.value !== '') throw new Error('Fresh open did not reset input');`);
      console.log('OPEN DRAFT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'poplong') {
      await sleep(650);
      const js = text => win.webContents.executeJavaScript(text);
      await js(`popNow(HPI, 'Trådløse hodetelefoner med veldig langt navn', 'Tilkoblet · 87%', 3000);`);
      await sleep(850);
      await js(`const banner = $('pop'); const pt = banner.querySelector('.pt'), pv = banner.querySelector('.pv'), pi = banner.querySelector('.pi');
        if (pt.scrollWidth <= pt.clientWidth || pv.scrollWidth > pv.clientWidth || pi.getBoundingClientRect().left < banner.getBoundingClientRect().left || pv.getBoundingClientRect().right > banner.getBoundingClientRect().right) throw new Error('Long notice clipped battery or icon');`);
      await shot('pop-long');
      console.log('LONG NOTICE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'idleclockdate') {
      await sleep(650);
      await win.webContents.executeJavaScript(`showIdle = true; applyHidden(); applyLook({ishow:'clockdate',iw:100,ih:22}); idleInfo(new Date(2026,11,12,8,11));`);
      await sleep(900);
      await win.webContents.executeJavaScript(`if (!$('liveR').textContent.includes('08:11') || $('liveR').scrollWidth > $('liveR').clientWidth || isl.getBoundingClientRect().height < 30) throw new Error('Clock and date were clipped');`);
      await win.webContents.executeJavaScript(`(() => {
        const clock = $('liveR'), observer = new MutationObserver(() => {});
        observer.observe(clock,{attributes:true,childList:true});
        idleInfo(new Date(2026,11,12,8,11));
        if (observer.takeRecords().length) throw new Error('Same minute rewrote clock');
        idleInfo(new Date(2026,11,12,8,12));
        if (!clock.textContent.includes('08:12') || observer.takeRecords().length !== 1) throw new Error('Changed minute did not update once');
        observer.disconnect();
      })()`);
      await shot('idle-clock-date');
      await win.webContents.executeJavaScript(`applyLook({ishow:'none'}); if (isl.style.getPropertyValue('--w') !== '100px') throw new Error('Normal idle width not restored');`);
      console.log('IDLE CLOCK DATE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'sneakpriority') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`window.peekTrack = {title:'Første spor',artist:'Notch',status:'Playing',pos:20,dur:120};
        applyMedia(peekTrack);
        popNow(BOLTI,'Lader','54%',9000);
        applyMedia({...peekTrack,title:'Andre spor'});
        if (!isl.classList.contains('pop') || isl.classList.contains('sneak')) throw new Error('Track preview queued behind charging notice');
        clearPop();
        applyMedia({...peekTrack,title:'Tredje spor'});
        if (!isl.classList.contains('sneak')) throw new Error('Ordinary track preview was blocked');
        timers = [{label:'Te',due:Date.now()+180000}]; refreshLive();
        if (isl.classList.contains('sneak')) throw new Error('Track preview hid incoming timer');
        applyMedia({...peekTrack,title:'Fjerde spor'});
        if (isl.classList.contains('sneak') || $('liveM').textContent !== 'Te') throw new Error('New track hid live timer');
        document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';`);
      await sleep(800); await shot('timer-during-track-change');
      console.log('SNEAK PRIORITY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'sneakinterrupt') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`applyMedia({status:'Playing',title:'Ny låt',artist:'Notch',pos:5,dur:120});
        sneakPeek(); miniSet(true);
        if (isl.classList.contains('sneak') || !isl.classList.contains('mini') || getComputedStyle(document.querySelector('#music .mc')).display === 'none') throw new Error('Track preview hid player controls');
        miniSet(false); sneakPeek(); wideSet(true);
        if (isl.classList.contains('sneak') || getComputedStyle($('nook')).display === 'none') throw new Error('Track preview hid Nook');
        wideSet(false); sneakPeek();`);
      setOpen(true); await sleep(850);
      await js(`if (isl.classList.contains('sneak') || !isOpen || getComputedStyle($('bar')).display === 'none') throw new Error('Track preview hid command input');`);
      await shot('sneak-interrupt');
      console.log('SNEAK INTERRUPT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookmute') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(250); setOpen(false,true); await sleep(600);
      win.webContents.send('volume',{vol:40,mute:true}); await sleep(120);
      if (!await js(`mutePill.matches('.muted') && mutePill.querySelector('span').textContent === 'Lyd på' && mutePill.getAttribute('aria-label') === 'Slå på lyden'`)) { console.error('Muted system was not reflected in Nook'); require('electron').app.exit(1); return; }
      await shot('nook-mute');
      win.webContents.send('volume',{vol:40,mute:false}); await sleep(100);
      if (!await js(`!mutePill.matches('.muted') && mutePill.getAttribute('aria-label') === 'Demp lyd'`)) { console.error('System unmute was not reflected in Nook'); require('electron').app.exit(1); return; }
      console.log('NOOK MUTE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookcontrolfocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(220); setOpen(false,true); await sleep(800);
      const tabForward = async () => {
        win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'}); await sleep(40);
      };
      const check = async selector => {
        for (let step=0; step<20; step++) {
          await tabForward();
          if (await js(`document.activeElement.matches(${JSON.stringify(selector)} + ':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`)) return true;
        }
        return false;
      };
      await js(`applyMedia({title:'Testspor',artist:'Notch',status:'Paused',pos:0,dur:60});`);
      if (!await check('#nook .nc button') || !await check('#nook .pill')) { console.error('Nook control focus missing'); require('electron').app.exit(1); return; }
      await shot('nook-control-focus');
      console.log('NOOK CONTROL FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookintent') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`wideSet(true); document.dispatchEvent(new MouseEvent('mousemove',{clientX:12,clientY:230}));
        if (miniIntent !== 'wide-close') throw new Error('Expected hover close');
        wideSet(false); wideSet(true);`);
      await sleep(500);
      await js(`if (!isl.classList.contains('wide')) throw new Error('Stale hover timer closed reopened Nook');
        document.dispatchEvent(new MouseEvent('mousemove',{clientX:12,clientY:230}));
        if (miniIntent !== 'wide-close') throw new Error('Expected fresh hover close');`);
      setOpen(false, true, 'cal');
      await sleep(520);
      await js(`if (!keyboardNook || !isl.classList.contains('wide') || !document.activeElement.matches('.tab')) throw new Error('Mouse leave closed keyboard Nook');`);
      await shot('nook-keyboard');
      console.log('NOOK INTENT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'hovermini') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`(async () => {
        applyMedia({status:'Playing',title:'Testlåt',artist:'Notch',pos:20,dur:120});
        const move = (x,y) => document.dispatchEvent(new MouseEvent('mousemove',{clientX:x,clientY:y}));
        for (let i=0; i<13; i++) { move(innerWidth/2+(i%3),12); await new Promise(r => setTimeout(r,24)); }
        if (!isl.classList.contains('mini')) throw new Error('Continuous pointer movement prevented mini player from opening');
      })()`);
      await sleep(700); await shot('hover-mini');
      await js(`(async () => {
        for (let i=0; i<20; i++) { document.dispatchEvent(new MouseEvent('mousemove',{clientX:12+i,clientY:230})); await new Promise(r => setTimeout(r,26)); }
        if (isl.classList.contains('mini')) throw new Error('Continuous pointer movement prevented mini player from closing');
      })()`);
      console.log('MINI HOVER QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookweek') {
      await sleep(650);
      await win.webContents.executeJavaScript(`(() => {
        window.__setWx({kind:'sun',temp:6}); wideSet(true);
        const d = new Date(2027,0,1,12); timers = [{label:'I går',due:+new Date(2026,11,31,20)},{label:'I dag',due:+new Date(2027,0,1,13)},{label:'I morgen',due:+new Date(2027,0,2,9)}];
        fillNook(d); const days = [...$('cal').querySelectorAll('time')];
        if (days.length !== 7 || days[0].dateTime !== '2026-12-28' || days[6].dateTime !== '2027-01-03' || days[4].getAttribute('aria-current') !== 'date') throw new Error('Incorrect Monday-Sunday week');
        if ($('cal').querySelector('.ev').textContent !== '13:00 I dag') throw new Error('Calendar included timer from another day');
        fillNook(d); if (days[0] !== $('cal').querySelector('time')) throw new Error('Unchanged calendar redrawn');
        if ($('cal').querySelector('.wx')?.getAttribute('aria-label') !== 'Sol, 6 grader') throw new Error('Weather lacks readable conditions');
        window.__setWx({kind:'constructor',temp:3}); fillNook(d);
        if ($('cal').querySelector('.wx')?.getAttribute('aria-label') !== 'Skyet, 3 grader') throw new Error('Unknown weather kind did not fall back');
        window.__setWx({kind:'sun',temp:'invalid'}); fillNook(d);
        if ($('cal').querySelector('.wx')) throw new Error('Invalid temperature reached the calendar');
        window.__setWx({kind:'sun',temp:6}); fillNook(d);
      })()`);
      await sleep(900); await shot('nook-week');
      console.log('NOOK WEEK QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'trackfade') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`window.fadeTrack = {status:'Playing',title:'Første spor',artist:'Testsanger',pos:46,dur:149}; applyMedia(fadeTrack); miniSet(true);
        document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';`);
      await sleep(750);
      await js(`applyMedia({...fadeTrack,title:'Neste spor'}); window.fadeMeta = document.querySelector('#music .mtt');
        if (fadeMeta.textContent !== 'Neste spor' || Number(getComputedStyle(fadeMeta).opacity) < .6) throw new Error('New title was hidden');`);
      await sleep(80);
      await js(`applyMedia({...fadeTrack,title:'Siste spor'}); if (fadeMeta.textContent !== 'Siste spor') throw new Error('Rapid track change showed old title');`);
      await sleep(160);
      await js(`if (!isl.classList.contains('swap')) throw new Error('First track change truncated the newer transition');`);
      await sleep(65);
      await js(`if (isl.classList.contains('swap') || Number(getComputedStyle(fadeMeta).opacity) !== 1) throw new Error('Track title did not settle');`);
      await shot('mini-track-change');
      console.log('TRACK FADE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'coverentrance') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(800);
      await js(`window.coverTrack = {status:'Playing',title:'Første spor',artist:'Testsanger',pos:2,dur:149};
        applyMedia(coverTrack); applyMedia({...coverTrack,title:'Neste spor'}); window.coverArt = document.querySelector('#music .art');`);
      if (!await js(`getComputedStyle(coverArt).animationName === 'artin'`)) { console.error('New cover did not animate'); require('electron').app.exit(1); return; }
      await sleep(350);
      await js(`applyMedia({...coverTrack,title:'Siste spor'});`);
      await sleep(350);
      if (!await js(`getComputedStyle(coverArt).animationName === 'artin' && document.querySelector('#music .mtt').textContent === 'Siste spor'`)) { console.error('Earlier track cut off the current animation'); require('electron').app.exit(1); return; }
      await sleep(400);
      if (!await js(`!coverArt.classList.contains('artin') && getComputedStyle(coverArt).animationName === 'artpulse' && Number(getComputedStyle(coverArt).opacity) === 1`)) { console.error('Cover did not return to normal playback animation'); require('electron').app.exit(1); return; }
      await shot('cover-entrance-settled');
      console.log('COVER ENTRANCE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'musiccrossfade') {
      const js = text => win.webContents.executeJavaScript(text).catch(e => { console.error('MUSIC CROSSFADE JS failed', e); require('electron').app.exit(1); throw e; });
      await sleep(850);
      await js(`document.documentElement.style.background='#88aec6'; applyLook({eyes:1,ishow:'none',iw:190,ih:32});
        window.testMusic = {status:'Playing',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149};
        window.freezeTransitions = () => { window.fx = [isl,$('eyes'),$('live')].flatMap(el => el.getAnimations().filter(a => a.transitionProperty)); fx.forEach(a => a.pause()); };
        window.posFx = (ms) => { fx.forEach(a => { a.currentTime = ms; }); };
        window.readCrossfade = () => { const b=isl.getBoundingClientRect(); return {w:b.width,t:b.top,m:b.left+b.width/2,e:Number(getComputedStyle($('eyes')).opacity),l:Number(getComputedStyle($('live')).opacity)}; }; true;`);
      await sleep(750);
      const frame = async name => { await sleep(100); await shot(name); return js('readCrossfade()'); };
      const idle = await frame('music-01-idle');
      await js(`applyMedia(testMusic); freezeTransitions(); posFx(75);`);
      const entering = await frame('music-02-entering');
      await js(`posFx(650);`);
      const playing = await frame('music-03-playing');
      await js(`fx.forEach(a=>a.finish()); applyMedia({status:'none'}); freezeTransitions(); posFx(75);`);
      const leaving = await frame('music-04-leaving');
      await js('posFx(650)');
      const rest = await js('readCrossfade()');
      const frames = [idle,entering,playing,leaving,rest];
      console.log('MUSIC CROSSFADE FRAMES',JSON.stringify(frames));
      const partial = n => n > .02 && n < .98;
      const ok = idle.e === 1 && idle.l === 0 && partial(entering.e) && partial(entering.l) && playing.e === 0 && playing.l === 1
        && partial(leaving.e) && partial(leaving.l) && rest.e === 1 && rest.l === 0
        && entering.w > idle.w && entering.w < playing.w && leaving.w < playing.w && leaving.w > rest.w
        && frames.every(f => f.t === 0 && Math.abs(f.m-idle.m) < .5);
      if (!ok) { console.error('Music handoff snapped or island moved'); require('electron').app.exit(1); return; }
      win.webContents.debugger.attach('1.3');
      await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      const reduced = await js(`fx.forEach(a=>a.finish()); applyMedia(testMusic); readCrossfade()`);
      if (reduced.e !== 0 || reduced.l !== 1) { console.error('Music handoff ignored reduced motion',reduced); require('electron').app.exit(1); return; }
      console.log('MUSIC CROSSFADE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'closeframes') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(900);
      await js(`document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)'; applyMedia({status:'Playing',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149}); miniSet(true);`);
      await sleep(1400);
      await js(`miniSet(false);`);
      await js(`window.anims = isl.getAnimations().filter(a => a.transitionProperty === 'width' || a.transitionProperty === 'height' || a.transitionProperty === 'border-radius'); anims.forEach(a => a.pause()); anims.length`);
      let i = 0;
      for (let t = 0; t <= 640; t += 40) {
        await js(`anims.forEach(a => { a.currentTime = ${t}; })`); await sleep(30);
        const img = await win.webContents.capturePage();
        const r = await js(`(()=>{const b=isl.getBoundingClientRect();return Math.round(b.width)+'x'+Math.round(b.height)+' top='+Math.round(b.top)})()`);
        fs.writeFileSync(`${out}/cf-${String(i).padStart(2,'0')}-${String(t).padStart(3,'0')}ms.png`, img.toPNG()); console.log('FRAME', i, t, r); i++;
      }
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'sizejump') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(900);
      await js(`window.rects=[]; window.sample=(tag)=>{const r=isl.getBoundingClientRect();rects.push({tag,w:r.width,h:r.height,t:r.top,x:r.left+r.width/2});}; window.rec=true;
        (function f(){ if(window.rec) sample(window.curTag||''); requestAnimationFrame(f); })();`);
      const step = async (tag, code, ms) => { await js(`window.curTag=${JSON.stringify(tag)};${code}`); await sleep(ms); };
      await step('play', `applyMedia({status:'Playing',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149});`, 1200);
      await step('mini', `miniSet(true);`, 1200);
      const miniFit = await js(`({ih:isl.getBoundingClientRect().height, ch:content.scrollHeight, cb:content.getBoundingClientRect().bottom, ib:isl.getBoundingClientRect().bottom})`);
      await step('lyrics', `window.__setLyrics([{t:0,s:'Her er en linje med sangtekst'},{t:200,s:'Neste linje'}],46); setTimeout(layout,100);`, 900);
      const lyrFit = await js(`({ih:isl.getBoundingClientRect().height, ch:content.scrollHeight, cb:content.getBoundingClientRect().bottom, ib:isl.getBoundingClientRect().bottom})`);
      await step('mini-off', `miniSet(false);`, 1200);
      await step('pause', `applyMedia({status:'Paused',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149});`, 1500);
      await js(`window.rec=false`);
      const rects = await js(`rects`);
      console.log('MINIFIT', JSON.stringify(miniFit), 'LYRFIT', JSON.stringify(lyrFit));
      let prev = null, worst = {d:0}, tops = new Set();
      for (const r of rects) { tops.add(Math.round(r.t)); if (prev && prev.tag === r.tag) { const d = Math.max(Math.abs(r.w-prev.w), Math.abs(r.h-prev.h)); if (d > worst.d) worst = {d, tag:r.tag, from:[prev.w,prev.h], to:[r.w,r.h]}; } prev = r; }
      const sizes = []; let last=''; for (const r of rects) { const k=Math.round(r.w)+'x'+Math.round(r.h); if (k!==last) { sizes.push(r.tag+':'+k); last=k; } }
      console.log('SIZES', sizes.filter((_, i) => i % 6 === 0 || i === sizes.length-1).join(' '));
      console.log('WORST step per frame', JSON.stringify(worst), 'tops', [...tops].join(','));
      const dip = rects.filter(r => r.tag === 'mini-off' || r.tag === 'pause').reduce((m, r) => Math.min(m, r.h), 1e9);
      if (dip < 31) { console.error('Collapse dipped below resting height: ' + dip); require('electron').app.exit(1); return; }
      console.log('SIZEJUMP QA passed, min collapse height ' + dip);
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'miniwave') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`window.waveTrack = {status:'Playing',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149};
        applyMedia(waveTrack); miniSet(true);
        document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';`);
      await sleep(800);
      await js(`window.qaWave = document.querySelector('#music .wave');
        window.qaBars = [...qaWave.children];
        if (getComputedStyle(qaWave).display !== 'flex' || qaWave.getAttribute('aria-hidden') !== 'true' || qaBars.length !== 5) throw new Error('Mini wave missing');
        window.waveFrame = qaBars.map(b => getComputedStyle(b).transform).join();
        window.idleBars = [...$('liveR').querySelectorAll('.wv b')];
        if (idleBars.length !== 5 || idleBars.some(b => getComputedStyle(b).animationPlayState !== 'paused')) throw new Error('Hidden idle wave was still animated');`);
      await shot('mini-wave-playing'); await sleep(187);
      await js(`if (qaBars.map(b => getComputedStyle(b).transform).join() === waveFrame) throw new Error('Mini wave did not animate');
        applyMedia({...waveTrack,status:'Paused'});
        if (qaBars.some(b => getComputedStyle(b).animationName !== 'none' || b.getBoundingClientRect().height > 3)) throw new Error('Mini wave did not settle after pause');`);
      await sleep(150); await shot('mini-wave-paused');
      await js(`applyMedia(waveTrack); miniSet(false);
        if (idleBars.some(b => getComputedStyle(b).animationPlayState !== 'running')) throw new Error('Visible idle wave did not resume');
        applyLook({breathe:1}); isl.classList.add('hidden');
        if (getComputedStyle($('clip')).animationPlayState !== 'paused') throw new Error('Hidden notch kept breathing');
        isl.classList.remove('hidden');`);
      console.log('MINI WAVE QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'pausehold') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`(() => {
        const m = {title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149};
        const now = Date.now;
        try {
          onMedia({...m,status:'Playing'});
          Date.now = () => now() + 120000;
          onMedia({...m,status:'Paused'});
          if (!musHold() || !isl.classList.contains('musiclive')) throw new Error('Pausing a long-running track collapsed the island');
          const end = pauseHoldUntil;
          onMedia({...m,status:'Paused',pos:47});
          if (pauseHoldUntil !== end) throw new Error('Repeated pause extended the hold');
        } finally { Date.now = now; }
        miniSet(true); setInteractive(true);
        document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';
      })()`);
      await sleep(720); await shot('paused-mini');
      await sleep(7500);
      await js(`if (musHold() || !isl.classList.contains('mini') || isl.classList.contains('hidden')) throw new Error('Paused miniplayer disappeared while in use');
        document.dispatchEvent(new MouseEvent('mousemove',{clientX:10,clientY:225}));`);
      await sleep(510);
      await js(`if (isl.classList.contains('mini') || isl.classList.contains('musiclive')) throw new Error('Paused miniplayer stayed open after pointer left');`);
      console.log('PAUSE HOLD QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'lyricvisibility') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`applyMedia({status:'Paused',title:'Testspor',artist:'Notch',pos:24,dur:100});
        window.__setLyrics([{t:0,s:'Første linje'},{t:20,s:'Riktig linje når panelet åpnes'}],24); lyTick();`);
      if (!await js(`!$('lyr').firstChild`)) { console.error('Hidden lyrics were rendered'); require('electron').app.exit(1); return; }
      setOpen(true); await sleep(850);
      if (!await js(`$('lyr').querySelector('.cl')?.textContent === 'Riktig linje når panelet åpnes'`)) { console.error('Visible lyrics did not catch up'); require('electron').app.exit(1); return; }
      await shot('lyrics-catch-up');
      await js(`show({ok:true,text:'Et svar'}); mediaNow.pos = 1; lyTick();`);
      if (!await js(`$('lyr').querySelector('.cl')?.textContent === 'Riktig linje når panelet åpnes'`)) { console.error('Hidden lyrics updated under an answer'); require('electron').app.exit(1); return; }
      await js(`out.replaceChildren(); isl.classList.remove('hasout');
        window.__setLyrics([{t:5,s:'Første'},{t:15,s:'Eldre'},{t:15,s:'Nyeste'},{t:80,s:'Siste'}],15); lyTick();`);
      if (!await js(`$('lyr').querySelector('.cl')?.textContent === 'Nyeste'`)) { console.error('Equal timestamps lost the newest line'); require('electron').app.exit(1); return; }
      await js(`mediaNow.pos = 2; lyTick();`);
      if (!await js(`!$('lyr').firstChild`)) { console.error('Seeking before the first line did not clear lyrics'); require('electron').app.exit(1); return; }
      await js(`mediaNow.pos = 95; lyTick();`);
      if (!await js(`$('lyr').querySelector('.cl')?.textContent === 'Siste'`)) { console.error('Seeking past the last timestamp lost the last line'); require('electron').app.exit(1); return; }
      await js(`window.__setLyrics([{t:0,s:'En to tre fire'},{t:9,s:'Neste linje'}],6); lyTick();
        window.litCount = () => $('lyr').querySelectorAll('.cl .on').length;
        const before = litCount(); if (before < 3) throw new Error('Lyrics did not highlight words');
        mediaNow.pos = 0; lyTick(); if (litCount() !== 1) throw new Error('Backward seek did not unhighlight words');
        mediaNow.pos = 6; lyTick(); if (litCount() !== before) throw new Error('Forward seek did not restore highlighting');`);
      await sleep(450); await shot('lyrics-word-seek');
      await js(`show({ok:true,text:'Et svar'});`);
      await js(`(async () => { inp.value = 'sangtekst'; await submitCommand(async () => ({ ok: true, text: '', lyrics: true })); })()`);
      await sleep(250);
      if (!await js(`!isl.classList.contains('hasout') && !isl.classList.contains('thinking') && !out.firstChild && inp.value === '' && getComputedStyle($('lyr')).display !== 'none'`)) { console.error('Sangtekst command did not reveal the lyrics view'); require('electron').app.exit(1); return; }
      await shot('lyrics-command');
      console.log('LYRIC VISIBILITY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'lyricseek') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`applyMedia({status:'Paused',title:'Testspor',artist:'Notch',pos:5,dur:300});
        window.__setLyrics([{t:0,s:'Første linje'},{t:30,s:'Midt i sangen her'},{t:60,s:'Siste linje'}],5);`);
      setOpen(true); await sleep(850);
      if (!await js(`$('lyr').querySelector('.cl')?.textContent === 'Første linje'`)) { console.error('Lyrics not visible'); require('electron').app.exit(1); return; }
      const r = await js(`(() => { const e = $('lyr').querySelector('.nl'); return e ? e.getBoundingClientRect().toJSON() : null; })()`);
      if (!r) { console.error('Next line missing'); require('electron').app.exit(1); return; }
      const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: cx, y: cy, button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: cx, y: cy, button: 'left', clickCount: 1 });
      await sleep(250);
      if (!await js(`mediaNow.pos === 30 && pbar.getAttribute('aria-valuenow') === '30' && document.querySelector('#music .t1').textContent === '0:30' && $('lyr').querySelector('.cl')?.textContent === 'Midt i sangen her'`)) { console.error('Lyric click did not seek'); require('electron').app.exit(1); return; }
      await shot('lyric-seek');
      await js(`$('lyr').querySelector('.nl').focus(); void 0;`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Space'});
      win.webContents.sendInputEvent({type:'keyUp',keyCode:'Space'});
      await sleep(400);
      if (!await js(`mediaNow.pos === 60 && document.activeElement === $('lyr').querySelector('.cl') && document.activeElement.textContent === 'Siste linje'`)) { console.error('Keyboard seek or lyric focus restoration failed', await js(`[mediaNow.pos,document.activeElement.outerHTML.slice(0,150),document.hasFocus()]`)); require('electron').app.exit(1); return; }
      await shot('lyric-keyboard');
      await js(`onMedia({status:'Paused',title:'Testspor',artist:'Notch',pos:60,dur:0});`);
      if (!await js(`document.activeElement === inp && [...$('lyr').querySelectorAll('button')].every(button => button.disabled)`)) { console.error('Unknown duration did not disable lyric seeking'); require('electron').app.exit(1); return; }
      console.log('LYRIC SEEK QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'sizewrites') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`window.sizeWrites = []; window.origSetProp = isl.style.setProperty;
        isl.style.setProperty = function(key, value) { sizeWrites.push(key); return origSetProp.call(this, key, value); };
        setSize(200,40,16); sizeWrites.length = 0;
        for (let n=0;n<100;n++) setSize(200,40,16);
        setSize(200,48,16);`);
      if (await js(`sizeWrites.join(',')`) !== '--h') { console.error('Unchanged dimensions rewrote the style'); require('electron').app.exit(1); return; }
      await js(`isl.style.setProperty = origSetProp; applyMedia({status:'Playing',title:'Testspor',artist:'Notch',pos:20,dur:100}); miniSet(true);`);
      await sleep(800);
      if (!await js(`Math.round(isl.getBoundingClientRect().height) === 190 && Math.round(isl.getBoundingClientRect().width) === 378`)) { console.error('Mini layout dimensions changed'); require('electron').app.exit(1); return; }
      await shot('size-writes-mini');
      console.log('SIZE WRITES QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'progresstick') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`window.progressTrack = {status:'Paused',title:'Testspor',artist:'Notch',pos:4,dur:60};
        applyMedia(progressTrack); miniSet(true); window.progressCalls = 0; window.renderOriginal = renderProgress;
        renderProgress = () => { progressCalls++; renderOriginal(); }; void 0;`);
      await sleep(610);
      if (await js(`progressCalls`) !== 0) { console.error('Paused mini kept polling progress'); require('electron').app.exit(1); return; }
      await js(`onMedia({...progressTrack,status:'Playing'}); progressCalls = 0;`); await sleep(610);
      if (!await js(`progressCalls >= 2`)) { console.error('Playing mini did not tick'); require('electron').app.exit(1); return; }
      setOpen(true); await sleep(280);
      await js(`show({ok:true,text:'Et svar'}); progressCalls = 0;`); await sleep(610);
      if (await js(`progressCalls`) !== 0) { console.error('Hidden media still ticked behind answer'); require('electron').app.exit(1); return; }
      await js(`renderProgress = renderOriginal; void 0;`);
      console.log('PROGRESS TICK QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'minialign') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`applyMedia({status:'Playing',title:'Kveld ved fjorden',artist:'Testsanger',pos:46,dur:149}); miniSet(true);
        document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';`);
      await sleep(800);
      await js(`(() => {
        const rect = s => document.querySelector(s).getBoundingClientRect();
        const panel = rect('#island'), art = rect('#music .art'), track = rect('#pbar'), row = rect('#music .mc');
        const buttons = [...document.querySelectorAll('#music .mc button')].filter(b => b.getBoundingClientRect().width);
        const between = (actual,lo,hi) => actual >= lo && actual <= hi;
        if (buttons.map(b=>b.dataset.c).join(',') !== 'back,toggle,fwd') throw new Error('Incorrect mini controls');
        if (!between(art.top-panel.top,18,23) || !between(track.top-panel.top,93,108) || !between(row.top-panel.top,115,130)) throw new Error('Mini player rows are out of alignment');
        if (buttons.some(b=>b.getBoundingClientRect().height < 40 || !between(b.getBoundingClientRect().bottom, row.top, panel.bottom-12))) throw new Error('Mini player controls are misaligned');
      })()`);
      await shot('mini-alignment');
      console.log('MINI ALIGN QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'longmedia') {
      await sleep(650);
      await win.webContents.executeJavaScript(`applyMedia({status:'Paused',title:'Lang episode',artist:'Testpodkast',pos:3661,dur:7382});
        miniSet(true);
        if (mediaElapsed.textContent !== '1:01:01' || mediaRemaining.textContent !== '2:03:02' || pbar.getAttribute('aria-valuetext') !== '1:01:01 av 2:03:02') throw new Error('Long media displayed incorrectly');`);
      await sleep(850); await win.webContents.executeJavaScript("document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)'"); await sleep(100); await shot('long-media');
      await win.webContents.executeJavaScript(`const t = mediaElapsed.firstChild; renderProgress();
        if (mediaElapsed.firstChild !== t) throw new Error('Unchanged timestamp replaced');
        const observer = new MutationObserver(() => {}); observer.observe(pfill,{attributes:true});
        for (let i=0;i<20;i++) renderProgress();
        if (observer.takeRecords().length) throw new Error('Paused progress wrote the same style');
        observer.disconnect();
        miniSet(false); mediaNow.pos = mediaNow.dur; renderProgress();
        if (mediaRemaining.textContent !== '0:00') throw new Error('End showed negative zero');
        mediaNow.pos = Infinity; renderProgress();
        if (mediaElapsed.textContent !== '0:00') throw new Error('Invalid position reached UI');`);
      console.log('LONG MEDIA QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'timerfocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(250); setOpen(false, true); await sleep(220);
      await js(`(() => {
        const now = Date.now(); window.timerQa = {calls:[]};
        wideSet(true); selectNookTab(nookTabs.find(b => b.dataset.t === 'tim'));
        window.cancelQa = async id => { timerQa.calls.push(id); await new Promise(r => timerQa.done = r); return {ok:true}; };
        timers = [{id:1,label:'Pasta',due:now+300000},{id:2,label:'Lesing',due:now+600000}]; drawTims(cancelQa);
        const first = document.querySelector('#timlist button'); first.focus(); first.click(); first.click();
        if (document.activeElement !== first || timerQa.calls.join() !== '1') throw new Error('Pending action lost focus or sent twice');
        timers.shift(); drawTims(cancelQa); timerQa.done();
        if (document.activeElement.dataset.timerId !== '2') throw new Error('Focus did not move to next timer');
      })()`);
      await js(`document.querySelector('#timlist button').blur(); nookTabs.at(-1).focus();`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
      await sleep(180);
      await js(`if (!document.activeElement.matches('#timlist button:focus-visible')) throw new Error('Keyboard focus indicator not visible');`);
      await sleep(420); await shot('timer-focus');
      await js(`timers=[]; drawTims(cancelQa); if (document.activeElement.dataset.t !== 'tim') throw new Error('Last timer removal lost focus');`);
      console.log('TIMER FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'filecards') {
      await sleep(650); setOpen(true); await sleep(250);
      await win.webContents.executeJavaScript(`(() => {
        const p = 'C:/Users/Ben/Documents/Lekser/Innlevering.docx', calls = [];
        const card = fileResult(p, f => calls.push(['reveal', f]), f => calls.push(['open', f]));
        if (card.querySelector('strong').textContent !== 'Innlevering.docx') throw new Error('Missing basename');
        const [reveal, open] = card.querySelectorAll('button'); reveal.click(); open.click();
        if (JSON.stringify(calls) !== JSON.stringify([['reveal',p],['open',p]])) throw new Error('File actions did not stay separate');
        show({ok:true,text:'Fant 3 treff:',files:[p,'C:/Users/Ben/Desktop/Lekser/Notes.pdf','C:/Users/Ben/Downloads/Lekser']});
        if (![...out.querySelectorAll('.file button')].every(b => b.tabIndex === 0)) throw new Error('File actions not keyboard reachable');
      })()`);
      await sleep(1050); await shot('file-cards');
      console.log('FILE CARD QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'suggestionsui') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(250);
      await js(`(async () => {
        if (!$('chips').querySelector('button')) throw new Error('Missing focusable sample commands');
        inp.value = 'test'; await submitCommand(async () => ({ok:false,text:'Forrige svar'}));
        inp.value = 'time';
        await refreshSuggestions(async () => ['timer 5 min', 'timer 10 min']);
        if (getComputedStyle($('chips')).display === 'none') throw new Error('Previous response hid current suggestions');
        const event = new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,cancelable:true}); inp.dispatchEvent(event);
        if (event.defaultPrevented || inp.value !== 'time') throw new Error('Shift+Tab accepted a suggestion');
        for (const mod of ['ctrlKey','metaKey','altKey']) for (const key of ['Tab','Enter']) {
          const modified = new KeyboardEvent('keydown',{key,[mod]:true,cancelable:true}); inp.dispatchEvent(modified);
          if (modified.defaultPrevented || inp.value !== 'time') throw new Error('Modified key changed the draft: ' + mod + ' ' + key);
        }
        if (out.textContent !== 'Forrige svar') throw new Error('Modified Enter submitted a command');
      })()`);
      await sleep(750); await shot('command-suggestions');
      await js(`(async () => {
        inp.dispatchEvent(new CompositionEvent('compositionstart'));
        let asked = false; await refreshSuggestions(async () => { asked = true; return ['timer 20 min']; });
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
        if (asked || inp.value !== 'time' || $('chips').childElementCount) throw new Error('Unfinished composition triggered suggestions or submitted');
        inp.dispatchEvent(new CompositionEvent('compositionend')); clearTimeout(sugT);
        await refreshSuggestions(async () => ['timer 5 min', 'timer 10 min']);
        if (!$('chips').firstElementChild) throw new Error('Suggestions did not resume after composition');
      })()`);
      if (!getOpen()) { console.error('Composing Escape closed the panel'); require('electron').app.exit(1); return; }
      await js(`$('chips').querySelector('button').click();
        if (document.activeElement !== inp || inp.value !== 'timer 5 min' || $('chips').childElementCount) throw new Error('Chip activation did not replace the draft cleanly');
        renderChips(['timer 10 min']); inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',cancelable:true}));
        if (inp.value !== 'timer 10 min' || inp.selectionStart !== inp.value.length) throw new Error('Tab did not complete the draft correctly');`);
      await js(`(async () => {
        inp.value = 'time';
        await refreshSuggestions(async () => ['timer 5 min', 'timer 10 min']);
        const first = $('chips').firstElementChild, second = first.nextElementSibling;
        if (first.style.getPropertyValue('--i') !== '0' || second.style.getPropertyValue('--i') !== '1') throw new Error('Chips lost their stagger index');
        if (getComputedStyle(second).animationDelay === getComputedStyle(first).animationDelay) throw new Error('Chip stagger does not animate');
        await refreshSuggestions(async () => ['timer 5 min', 'timer 10 min']);
        if ($('chips').firstElementChild !== first) throw new Error('Identical suggestions rebuilt the chips');
        await refreshSuggestions(async () => ['timer 10 min', 'timer 5 min']);
        if ($('chips').firstElementChild === first) throw new Error('Changed suggestions kept stale chips');
      })()`);
      console.log('SUGGESTIONS UI QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'popstate') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650);
      await js(`showIdle = false; applyHidden();
        if (!isl.classList.contains('hidden')) throw new Error('Idle notch not hidden');
        popNow(VOLI(false, 48), 'Lyd', '48%', 1800);
        if (!isl.classList.contains('pop') || isl.classList.contains('hidden')) throw new Error('Hidden idle prevented notice');`);
      await sleep(780); await shot('volume-notice'); await sleep(1200);
      await js(`if (isl.classList.contains('pop') || !isl.classList.contains('hidden')) throw new Error('Notice did not restore idle visibility');
        showIdle = true; applyHidden(); wideSet(true);
        popNow(VOLI(false, 48), 'Lyd', '48%', 1800);
        if (isl.classList.contains('pop') || !isl.classList.contains('wide')) throw new Error('Notice covered Nook');
        wideSet(false); miniSet(true); popNow(VOLI(false, 48), 'Lyd', '48%', 1800);
        if (isl.classList.contains('pop') || !isl.classList.contains('mini')) throw new Error('Notice covered mini player');
        miniSet(false); popNow(VOLI(false, 48), 'Lyd', '48%', 1800);`);
      setOpen(true); await sleep(230);
      await js(`if (isl.classList.contains('pop') || !isOpen) throw new Error('Notice carried into the command box');`);
      console.log('POP QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'historydraft') {
      await sleep(650); setOpen(true); await sleep(250);
      await win.webContents.executeJavaScript(`(async () => {
        const run = async () => ({ok:true,text:'Test'});
        inp.value = 'timer 10 min'; await submitCommand(run);
        inp.value = 'timer 10 min'; await submitCommand(run);
        if (hist.length !== 1) throw new Error('Consecutive duplicate not skipped');
        inp.value = 'minn meg på';
        const key = k => inp.dispatchEvent(new KeyboardEvent('keydown',{key:k}));
        key('ArrowDown'); if (inp.value !== 'minn meg på') throw new Error('Down cleared draft');
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,cancelable:true}));
        if (inp.value !== 'minn meg på') throw new Error('Selection key replaced draft');
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true}));
        inp.setSelectionRange(0,4,'backward'); renderChips(['minn meg på å lese']);
        key('ArrowUp'); if (inp.value !== 'timer 10 min' || sugList.length) throw new Error('Up did not recall command or kept old suggestions');
        key('ArrowDown'); if (inp.value !== 'minn meg på' || inp.selectionStart !== 0 || inp.selectionEnd !== 4 || inp.selectionDirection !== 'backward') throw new Error('Down did not return draft and selection');
        if (sugList[0] !== 'minn meg på å lese' || !$('chips').classList.contains('matches')) throw new Error('Down did not restore draft suggestions');
      })()`);
      await sleep(350); if (!getOpen()) throw new Error('Escape during text composition closed the island'); await shot('history-draft');
      await win.webContents.executeJavaScript(`inp.value = 'time'; renderChips([]); inp.setSelectionRange(2,2);
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',cancelable:true}));
        inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',cancelable:true}));`);
      await sleep(450);
      if (!await win.webContents.executeJavaScript(`inp.value === 'time' && inp.selectionStart === 2 && sugList.includes('timer 10 min')`)) { console.error('Returning to a draft with no cached suggestions did not refresh them'); require('electron').app.exit(1); return; }
      await shot('history-refresh');
      await win.webContents.executeJavaScript(`window.notch.historyAdd('fra forrige økt')`);
      win.webContents.reload();
      let reloaded = false;
      for (let i = 0; i < 40 && !reloaded; i++) { await sleep(250); reloaded = await win.webContents.executeJavaScript(`document.readyState === 'complete' && !!window.notch`).catch(() => false); }
      if (!reloaded) { console.error('Reload did not finish'); require('electron').app.exit(1); return; }
      await sleep(400);
      setOpen(true); await sleep(250);
      const persisted = await win.webContents.executeJavaScript(`(inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',cancelable:true})), inp.value)`);
      if (persisted !== 'fra forrige økt') { console.error('History did not survive reload: ' + persisted); require('electron').app.exit(1); return; }
      const older = await win.webContents.executeJavaScript(`(inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',cancelable:true})), inp.value)`);
      if (older !== 'timer 10 min') { console.error('Older persisted command missing after reload: ' + older); require('electron').app.exit(1); return; }
      const backToDraft = await win.webContents.executeJavaScript(`(inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',cancelable:true})), inp.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',cancelable:true})), inp.value)`);
      if (backToDraft !== '') { console.error('Reloaded draft was not empty after browsing history: ' + backToDraft); require('electron').app.exit(1); return; }
      await shot('history-persist');
      console.log('HISTORY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'calendarread') {
      await sleep(700); setOpen(true); await sleep(280);
      await type('kalender'); await sleep(2200);
      if (!await win.webContents.executeJavaScript("isOpen && !!out.querySelector('.cal .today')")) throw new Error('Calendar closed before it could be read');
      await win.webContents.executeJavaScript(`(() => {
        const title = out.querySelector('.calhead'); const initial = title.textContent;
        const [prev,next] = out.querySelectorAll('.calnav button');
        next.click(); if (initial === title.textContent || out.querySelector('.today')) throw new Error('Month did not advance');
        prev.click(); if (initial !== title.textContent || !out.querySelector('.today[aria-current=date]')) throw new Error('Today did not return');
        for (let i=0;i<7;i++) next.click();
        if (out.querySelector('.caltoday').hidden) throw new Error('Missing jump to today');
      })()`);
      await sleep(500); await shot('calendar-away');
      await win.webContents.executeJavaScript(`out.querySelector('.caltoday').click();
        if (!out.querySelector('.today[aria-current=date]') || !out.querySelector('.caltoday').hidden || !document.activeElement.matches('.calnav button:last-child')) throw new Error('Jump to today did not restore month and keyboard focus');`);
      await sleep(350); await shot('calendar-read');
      await win.webContents.executeJavaScript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await sleep(120);
      if (getOpen()) throw new Error('Escape did not close calendar');
      console.log('CALENDAR QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'longtimer') {
      await sleep(650);
      await win.webContents.executeJavaScript(`if (fmtT(-1000) !== '0:00' || fmtT(3661000) !== '1:01:01') throw new Error('Wrong timer format');
        (() => { const now = Date.now(), clock = Date.now; Date.now = () => now;
          try {
            timers = [{label:'Ugyldig',due:NaN},{label:'Senere',due:now+7200000},{label:'Lang timer',due:now+4500000}]; refreshLive();
            if ($('liveM').textContent !== 'Lang timer' || $('liveR').textContent !== '1:15:00') throw new Error('Wrong timer or hours missing');
            const icon = $('liveL').firstChild, time = $('liveR').firstChild; refreshLive();
            if (icon !== $('liveL').firstChild || time !== $('liveR').firstChild) throw new Error('Unchanged clock was redrawn');
          } finally { Date.now = clock; }
        })();`);
      await sleep(650); await shot('long-timer');
      await win.webContents.executeJavaScript(`timers = []; swStart = Date.now()-7263000; refreshLive();
        if ($('liveM').textContent !== 'Stoppeklokke' || $('liveR').textContent !== '2:01:03') throw new Error('Long stopwatch hours missing');`);
      console.log('LONG TIMER QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'vizlifecycle') {
      await sleep(650);
      await win.webContents.executeJavaScript(`(async () => {
        const playing = { status: 'Playing', title: 'Test', artist: 'Notch', dur: 90 };
        applyMedia(playing);
        let release; const pending = vizStart(() => new Promise(r => { release = r; }));
        applyMedia({ ...playing, status: 'Paused' });
        const canvas = document.createElement('canvas'); const stale = canvas.captureStream();
        release(stale); await pending;
        if (stale.getTracks().some(t => t.readyState !== 'ended') || viz) throw new Error('Late stream stayed active');
        const ac = new AudioContext(); const st = ac.createMediaStreamDestination().stream;
        applyMedia(playing); await vizStart(async () => st);
        if (!viz || !document.documentElement.classList.contains('vizlive')) throw new Error('No visualizer');
        applyMedia({ ...playing, status: 'Paused' });
        if (viz || st.getTracks().some(t => t.readyState !== 'ended') || document.documentElement.classList.contains('vizlive')) throw new Error('Pause left stream active');
        await ac.close();
      })()`);
      console.log('VIZ QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'trayfocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(220); setOpen(false,true); await sleep(220);
      await js(`selectNookTab(nookTabs.find(b=>b.dataset.t==='tray'));
        window.itemsQa = [{id:1,kind:'file',name:'Plan.pdf',v:'/tmp/plan.pdf'},{id:2,kind:'text',name:'Handleliste',v:'melk'}];
        window.__setTray(itemsQa);
        document.querySelector('[data-item-id="1"] .tx').focus();
        window.__setTray([...itemsQa].reverse());
        if (document.activeElement.closest('.ti')?.dataset.itemId !== '1') throw new Error('Reorder moved focus to another item');
        window.__setTray(itemsQa.slice(1));
        if (document.activeElement.closest('.ti')?.dataset.itemId !== '2' || !document.activeElement.matches('.tx')) throw new Error('Removal lost focus');
        document.querySelector('[data-item-id="2"] .tray-item').focus();`);
      win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
      await sleep(600); await shot('tray-focus');
      await js(`if (!document.activeElement.matches('.tx:focus-visible')) throw new Error('No visible keyboard cursor');
        window.__setTray([]); if (document.activeElement !== $('tradd')) throw new Error('Empty tray lost focus');`);
      console.log('TRAY FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'trayids') {
      await sleep(650);
      const js = t => win.webContents.executeJavaScript(t);
      trayPush({kind:'file',name:'notat.txt',v:'/tmp/notat.txt'});
      await js(`wideSet(true); document.querySelector('[data-t=tray]').click(); window.removeOriginal = document.querySelector('.tx');`);
      trayPush({kind:'file',name:'plan.pdf',v:'/tmp/plan.pdf'});
      await sleep(100);
      await js(`window.removeOriginal.click();`); await sleep(250);
      if (!await js(`trayList.length === 1 && trayList[0].name === 'plan.pdf' && document.querySelector('.tx').tagName === 'BUTTON'`)) throw new Error('Removal targeted the wrong item');
      await js("wideSet(true); document.querySelector('[data-t=tray]').click();"); await sleep(350); await shot('tray-button');
      console.log('TRAY ID QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'seekunknown') {
      await sleep(650);
      const js = t => win.webContents.executeJavaScript(t);
      await js(`onMedia({title:'Testspor',artist:'Notch',status:'Paused',pos:12,dur:0}); miniSet(true);
        let sent = false; seekTo(30, () => { sent = true; });
        if (sent || mediaNow.pos !== 12 || !seekButtons.every(b=>b.disabled) || pbar.tabIndex !== -1) throw new Error('Unknown duration submitted seek');`);
      await sleep(850); await shot('seek-unavailable');
      await js(`onMedia({title:'Testspor',artist:'Notch',status:'Paused',pos:12,dur:120});
        if (seekButtons.some(b=>b.disabled) || pbar.tabIndex !== 0) throw new Error('Known duration did not restore seek');`);
      console.log('SEEK QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'appstatus') {
      await sleep(650);
      await win.webContents.executeJavaScript(`(async () => {
        wideSet(true); selectNookTab(nookTabs.find(b=>b.dataset.t==='apps'));
        let done; const first = launchNookApp({n:'Chrome',cmd:'åpne chrome'}, () => new Promise(r => done = r));
        await launchNookApp({n:'Spotify',cmd:'åpne spotify'}, async () => ({ok:false}));
        done({ok:true}); await first;
        if ($('appstatus').textContent !== 'Klarte ikke å åpne Spotify.' || getComputedStyle($('appstatus')).display === 'none') throw new Error('App launch failure hidden or overwritten');
      })()`);
      await sleep(800); await shot('app-status');
      console.log('APP STATUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'appform') {
      await sleep(700);
      const js = t => win.webContents.executeJavaScript(t);
      await js(`wideSet(true); document.querySelector('[data-t=apps]').click();
        document.querySelector('.at.add').click();
        const input = document.querySelector('.atform input'); input.value = 'Ikke lagre'; input.blur();
        if (!document.querySelector('.atform') || document.querySelector('.at.add').tagName !== 'BUTTON') throw new Error('Blur saved the app');`);
      await sleep(800); await shot('app-form');
      await js(`document.querySelector('.atform [type=button]').click();
        if (document.querySelector('.atform') || document.querySelector('.at.add').hidden) throw new Error('Cancel did not restore add button');`);
      console.log('APP FORM QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'aurawake') {
      const js = t => win.webContents.executeJavaScript(t);
      await sleep(650);
      await js(`window.auraPlay = () => getComputedStyle($('aura').querySelector('.strip')).animationPlayState;
        applyLook({ig:0,glow:100}); if (auraPlay() !== 'paused') throw new Error('Invisible idle aura was running');
        applyLook({ig:40}); if (auraPlay() !== 'running') throw new Error('Configured idle aura was paused');
        isl.classList.add('hidden'); if (auraPlay() !== 'paused') throw new Error('Hidden island still animated the aura');
        isl.classList.remove('hidden'); applyLook({ig:0});`);
      setOpen(true); await sleep(800);
      await js(`if (auraPlay() !== 'paused') throw new Error('Open silent aura was running');
        setSpeaking(true); if (auraPlay() !== 'running') throw new Error('Speaking did not start aura');`);
      await sleep(700); await shot('aura-active');
      await js(`applyLook({glow:0}); if (auraPlay() !== 'paused') throw new Error('Disabled speech glow was still running');
        applyLook({glow:100}); setSpeaking(false); if (auraPlay() !== 'paused') throw new Error('Aura kept running after speech');`);
      console.log('AURA QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'reducedmotion') {
      await sleep(700); setOpen(true); await sleep(300);
      win.webContents.debugger.attach('1.3');
      await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value:'reduce'}] });
      const js = t => win.webContents.executeJavaScript(t);
      await js(`window.__show({ok:true,text:'Svaret vises uten animasjon.'});
        if (getComputedStyle(isl).transitionDuration !== '0s' || getComputedStyle(out.querySelector('.w')).opacity !== '1') throw new Error('Reduced motion did not settle answer');`);
      await js(`applyLook({eyes:1}); window.firstPupil = eyeEls[0].firstChild;
        firstPupil.style.transform = 'translate(3px, 1px)'; lookAt(100,10);
        if (getComputedStyle(firstPupil).transform !== 'none' || blinkEyes(120) || firstPupil.style.transform !== 'translate(3px, 1px)') throw new Error('Eye movement ignored reduced motion');`);
      await sleep(450); await shot('reduced-motion');
      await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value:'no-preference'}] });
      if (!await js(`parseFloat(getComputedStyle(isl).transitionDuration) > 0`)) throw new Error('Default animation changed');
      await js(`lookAt(900,200); if (firstPupil.style.transform === 'translate(3px, 1px)' || !blinkEyes(120)) throw new Error('Default eye tracking did not resume');`);
      win.webContents.debugger.detach();
      console.log('MOTION QA: reduced and default transitions passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookmedia') {
      await sleep(650);
      const js = t => win.webContents.executeJavaScript(t);
      await js(`window.__setWx({kind:'partly',temp:3}); wideSet(true);
        if (getComputedStyle(document.querySelector('.np')).display !== 'none') throw new Error('Empty media panel');`);
      await sleep(850); await shot('nook-calendar-wide');
      await js(`onMedia({title:'Prøvelåt',artist:'Notch',status:'Paused',pos:3,dur:120});
        const button = document.querySelector('.nc [data-c=toggle]');
        if (button.getAttribute('aria-label') !== 'Spill av' || $('nktt').textContent !== 'Prøvelåt') throw new Error('Paused layout incorrect');
        onMedia({title:'Prøvelåt',artist:'Notch',status:'Playing',pos:4,dur:120});
        if (button.getAttribute('aria-label') !== 'Sett på pause' || !$('nook').classList.contains('nk-playing')) throw new Error('Play state did not update');`);
      await sleep(650); await shot('nook-playing'); console.log('NOOK MEDIA QA passed');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'noteretryfocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(220); setOpen(false,true,'note'); await sleep(700);
      await js(`noteStatus('Ikke lagret.', true); noteRetry.focus();`); await sleep(200); await shot('note-retry');
      await js(`noteStatus('Lagrer…');`);
      if (!await js(`noteRetry.hidden && document.activeElement === noteArea`)) { console.error('Note retry hid keyboard focus'); require('electron').app.exit(1); return; }
      await js(`noteStatus('Lagret på denne PC-en');`); await sleep(200); await shot('note-retry-focus');
      console.log('NOTE RETRY FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'notesavekey') {
      const js = text => win.webContents.executeJavaScript(text);
      const ns = require('./notes'), dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'nook-note-key-'));
      ns.init(dir); ns.set('Før endring');
      await sleep(650); await js(`wideSet(true); selectNookTab(nookTabs.find(b => b.dataset.t === 'note'));`); await sleep(280);
      await js(`noteArea.value = 'Handleliste: melk og brød'; noteArea.dispatchEvent(new Event('input'));
        const evt = new KeyboardEvent('keydown',{key:'s',ctrlKey:true,cancelable:true}); noteArea.dispatchEvent(evt);
        if (!evt.defaultPrevented || $('notestatus').textContent !== 'Lagrer…') throw new Error('Ctrl+S did not start saving immediately');`);
      await sleep(160);
      if (ns.get() !== 'Handleliste: melk og brød') throw new Error('Ctrl+S did not persist the note');
      await sleep(650); await shot('note-save-key'); fs.rmSync(dir,{recursive:true,force:true});
      console.log('NOTE SAVE KEY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'notesave') {
      await sleep(650);
      const ns = require('./notes'), dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'nook-note-qa-'));
      ns.init(dir); ns.set('Tidligere notat');
      const js = t => win.webContents.executeJavaScript(t);
      await js("wideSet(true); document.querySelector('[data-t=note]').click()"); await sleep(350);
      await js(`if ($('noteta').value !== 'Tidligere notat' || $('noteta').readOnly) throw new Error('note load failed');
        $('noteta').value = 'Handleliste: melk og brød'; $('noteta').dispatchEvent(new Event('input'));
        document.querySelector('[data-t=nook]').click();`);
      await sleep(180);
      if (ns.get() !== 'Handleliste: melk og brød') throw new Error('tab switch did not flush note');
      await js("document.querySelector('[data-t=note]').click()"); await sleep(900); await shot('note-saved');
      console.log('NOTE QA: loaded, flush on tab switch, saved status'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookdirect') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(280);
      await js(`timers = [{id:1,label:'Pasta',due:Date.now()+360000}];`);
      await type('nook timere'); await sleep(850);
      if (!await js(`!isOpen && isl.classList.contains('wide') && $('nook').dataset.tab === 'tim' && document.activeElement.dataset.t === 'tim'`)) throw new Error('Direct timer tab did not open');
      await shot('nook-direct-timers');
      setOpen(true); await sleep(270); await type('nook speil'); await sleep(550);
      if (!await js(`$('nook').dataset.tab === 'cam' && !$('camv').srcObject && !$('camstart').disabled`)) throw new Error('Direct mirror command started the camera or did not open');
      console.log('NOOK DIRECT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nookcommand') {
      await sleep(650); setOpen(true); await sleep(350);
      await win.webContents.executeJavaScript("showIdle=false; window.__setWx({kind:'partly',temp:3});");
      await type('åpne nook'); await sleep(950);
      const opened = await win.webContents.executeJavaScript("isl.classList.contains('wide') && !isl.classList.contains('hidden') && !isOpen && !hasMusic()");
      if (!opened || !win.isFocusable()) throw new Error('Nook opened without keyboard focus');
      if (!await win.webContents.executeJavaScript("document.activeElement.matches('#nook .tab.on')")) throw new Error('Selected tab did not receive focus');
      await shot('nook-no-music');
      await win.webContents.executeJavaScript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await sleep(120);
      if (win.isFocusable() || await win.webContents.executeJavaScript("isl.classList.contains('wide') || !isl.classList.contains('hidden')")) throw new Error('Escape did not restore hidden idle state');
      console.log('NOOK COMMAND QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'nooktabs') {
      await sleep(700);
      const js = (script) => win.webContents.executeJavaScript(script);
      await js(`wideSet(true); nookTabs[0].focus();
        nookTabs[0].dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
        if (document.activeElement !== nookTabs[1] || $('nook').dataset.tab !== 'nook') throw new Error('Arrow should move focus without selecting');
        nookTabs[1].click();
        if ($('nook').dataset.tab !== 'tray' || nookTabs.filter(t => t.getAttribute('aria-pressed') === 'true').length !== 1 || nookTabs[1].getAttribute('aria-pressed') !== 'true') throw new Error('Wrong active tab');
        document.querySelector('[data-t=tim]').click();`);
      await sleep(850); await shot('nook-tabs');
      await js(`applyLook({theme:'light'});`); await sleep(700); await shot('nook-tabs-light');
      console.log('NOOK QA: keyboard focus and selected view passed');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'timerstop') {
      await sleep(700);
      await handle('minn meg på lekser om 5 min'); await handle('minn meg på lekser om 10 min');
      const js = t => win.webContents.executeJavaScript(t);
      await js(`wideSet(true); document.querySelector('[data-t=tim]').click();
        if ($('timlist').querySelectorAll('.tm').length !== 2) throw new Error('Expected two timers');
        window.originalTimerButton = $('timlist').querySelector('button');`);
      await sleep(1000); await shot('timers-before');
      await js(`if (window.originalTimerButton !== $('timlist').querySelector('button')) throw new Error('Timer tick replaced its button');
        window.secondTimerId = timers.slice().sort((a,b)=>a.due-b.due)[1].id; window.originalTimerButton.click();`);
      await sleep(850);
      await js(`if (timers.length !== 1 || timers[0].id !== window.secondTimerId || $('timlist').querySelectorAll('.tm').length !== 1 || $('timstatus').textContent !== 'Timer stoppet.') throw new Error('Stopped the wrong timer');`);
      await shot('timers-after'); console.log('TIMER QA: stopping one of two matching timers via IPC passed');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'commandrace') {
      await sleep(650); setOpen(true); await sleep(300);
      await win.webContents.executeJavaScript(`(async () => {
        const pending = {};
        const run = (text) => new Promise(resolve => { pending[text] = resolve; });
        inp.value = 'første'; const first = submitCommand(run);
        inp.value = 'andre'; const second = submitCommand(run);
        pending.andre({ok:true,text:'Nyeste svar'}); await second;
        pending.første({ok:true,text:'Gammelt svar',speak:true}); await first;
        if (out.textContent !== 'Nyeste svar' || speaking) throw new Error('Stale command result');
        inp.value = 'feil'; await submitCommand(async () => { throw new Error('test'); });
        if (isl.classList.contains('thinking') || !out.textContent.includes('Prøv igjen')) throw new Error('Command error was not shown');
        inp.value = 's'; const old = refreshSuggestions(run);
        inp.value = 'sn'; const newer = refreshSuggestions(run);
        pending.sn(['snarveier']); await newer;
        pending.s(['stopp']); await old;
        if (sugList[0] !== 'snarveier') throw new Error('Stale suggestion');
      })()`);
      await sleep(850); await shot('command-error');
      const keep = win.webContents.executeJavaScript(`inp.value='sent'; submitCommand(() => new Promise(r => { window.returnLate = r; }));`);
      await sleep(150); setOpen(false); await sleep(200);
      await win.webContents.executeJavaScript(`window.returnLate({ok:true,text:'Sent svar',speak:true});`); await keep;
      if (await win.webContents.executeJavaScript(`speaking || out.textContent.includes('Sent svar')`)) throw new Error('Closed island showed late reply');
      console.log('COMMAND QA: ignores stale commands and suggestions, exposes command failure');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'speechfulltext') {
      await sleep(650); setOpen(true); await sleep(250);
      await win.webContents.executeJavaScript(`(async () => {
        const text = ['To forslag:', '', '1. Ta en pause.', '2. Les hele https://example.com/veiledning'].join(String.fromCharCode(10));
        const original = window.Audio; let play;
        window.Audio = class { pause() {} async play() { play = this; } };
        try {
          const result = speakSubtitled(text,{ok:true,text},{ttsPieces:async()=>['To forslag: Ta en pause.'],ttsChunk:async()=>({ok:true,audio:new Uint8Array([1]),words:[{t:0,text:'To'}]})});
          while (!play) await new Promise(r=>setTimeout(r,5));
          play.onended(); await result;
          if (out.querySelector('.sub')?.textContent !== text || speaking) throw new Error('Written reply did not restore omitted text or line breaks');
        } finally { window.Audio = original; }
      })()`);
      await sleep(2800);
      if (!getOpen()) throw new Error('Multiline answer closed while still being read');
      await shot('speech-full-text');
      console.log('SPEECH FULL TEXT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'speech') {
      await sleep(700); setOpen(true); await sleep(300);
      await win.webContents.executeJavaScript(`(async () => {
        const assert = (ok, message) => { if (!ok) throw new Error(message); };
        const original = window.Audio;
        const played = [];
        window.Audio = class { constructor(url) { this.url = url; } pause() {} async play() { played.push(this); } };
        try {
          speakOn = true;
          let deliver;
          const pending = speak('første svar', () => new Promise(resolve => { deliver = resolve; }));
          stopSpeech(); deliver({ok:true,parts:[new Uint8Array([1])]}); await pending;
          assert(!played.length && !speaking, 'Stopped answer still started late audio');
          await speak('andre svar', async () => ({ok:true,parts:[new Uint8Array([1]),new Uint8Array([2])]}));
          assert(played.length === 1 && speaking, 'Second speech did not start');
          const first = played[0].url; played[0].onended();
          assert(played.length === 2 && speaking, 'Second chunk did not start');
          assert(await fetch(first).then(() => false, () => true), 'Old audio URL was not released');
          const lateCallback = played[1].onended; stopSpeech(); lateCallback();
          assert(played.length === 2 && !speaking && !audioUrl, 'Stop did not release audio');
        } finally { window.Audio = original; stopSpeech(); }
        const text = 'Her er svaret selv om stemmen ikke kunne starte.';
        await speakSubtitled(text, {ok:true,text}, {ttsPieces:async () => [text], ttsChunk:async () => { throw new Error('Simulert lydfeil'); }});
        assert(out.textContent === text && !speaking && !isl.classList.contains('thinking'), 'Failed subtitle request hid the answer');
        clearTimeout(closeT);
      })()`);
      await sleep(900); await shot('speech-fallback');
      console.log('SPEECH QA: delayed reply stays canceled; chunk URLs reclaimed');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'scrub') {
      await sleep(700);
      const js = (t) => win.webContents.executeJavaScript(t);
      await js(`onMedia({title:'Testspor',artist:'Notch',status:'Paused',pos:15,dur:200}); miniSet(true);`);
      await js(`document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';`);
      await sleep(900);
      const { left, top, width, height } = await js("pbar.getBoundingClientRect().toJSON()");
      const pointer = (type, fraction) => win.webContents.sendInputEvent({ type, x: Math.round(left + width * fraction), y: Math.round(top + height / 2), button: 'left', clickCount: 1 });
      const rest = await js(`getComputedStyle(pfill).backgroundColor`);
      pointer('mouseDown', .25); await sleep(100);
      await js(`if (Math.abs(scrub?.position - 50) > 1 || ptip.textContent !== mm(scrub.position)) throw new Error('Initial press did not show scrub time');`);
      pointer('mouseMove', .75); await sleep(400);
      await js(`if (Math.abs(scrub?.position-150) > 2 || !scrub || mediaNow.pos !== 15 || !$('pbar').classList.contains('scrubbing')) throw new Error('Expected seek preview without committing');`);
      if (!await js(`getComputedStyle(pfill).backgroundColor !== ${JSON.stringify(rest)} && Math.abs(pbar.getBoundingClientRect().height - ${height}) < .25`)) {
        console.error('Seek drag changed geometry or lacked highlight'); require('electron').app.exit(1); return;
      }
      await shot('scrub-preview');
      pointer('mouseUp', .75); await sleep(150);
      await js(`if (scrub || Math.abs(mediaNow.pos-150) > 2) throw new Error('Mouse release did not commit seek');
        const ctrlHome = new KeyboardEvent('keydown',{key:'Home',ctrlKey:true,cancelable:true}); pbar.dispatchEvent(ctrlHome);
        if (ctrlHome.defaultPrevented || Math.abs(mediaNow.pos-150) > 2) throw new Error('Modifier shortcut changed playback');
        pbar.dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}));
        if (mediaNow.pos !== 0 || pbar.getAttribute('aria-valuenow') !== '0') throw new Error('Keyboard seek failed');`);
      pointer('mouseDown', .25); await sleep(100);
      await js(`pbar.dispatchEvent(new PointerEvent('pointercancel'));
        if (scrub || mediaNow.pos !== 0) throw new Error('Canceled drag changed playback');`);
      pointer('mouseUp', .25);
      const hover = (fraction) => win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(left + width * fraction), y: Math.round(top + height / 2), button: 'none' });
      hover(.5); await sleep(350);
      await js(`const tip = pbar.querySelector('.ptip');
        if (tip.textContent !== '1:40') throw new Error('Hover tip time wrong: ' + tip.textContent);
        if (getComputedStyle(tip).opacity !== '1') throw new Error('Hover tip not visible');
        const br = pbar.getBoundingClientRect(), tr = tip.getBoundingClientRect();
        if (Math.abs(tr.left + tr.width / 2 - (br.left + br.width / 2)) > 6) throw new Error('Hover tip not centered over cursor');`);
      await shot('seek-hover-tip');
      win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(left), y: Math.round(top + 90), button: 'none' }); await sleep(350);
      await js(`if (getComputedStyle(pbar.querySelector('.ptip')).opacity !== '0') throw new Error('Hover tip stayed visible after leaving');`);
      setOpen(true); await sleep(850);
      const focusState = await js(`pbar.focus(); [document.activeElement === pbar, ptip.textContent, mm(curPos())]`);
      if (!focusState[0] || focusState[1] !== focusState[2]) { console.error('Keyboard focus did not show paused position', focusState); require('electron').app.exit(1); return; }
      await sleep(300);
      if (!await js(`getComputedStyle(ptip).opacity === '1'`)) { console.error('Keyboard tip not visible'); require('electron').app.exit(1); return; }
      await shot('keyboard-seek-tip');
      await js(`pbar.blur();`);
      const hit = await js(`pbar.getBoundingClientRect().toJSON()`);
      const clickAt = (type) => win.webContents.sendInputEvent({ type, x: Math.round(hit.left + hit.width * .6), y: Math.round(hit.top + hit.height / 2), button: 'left', clickCount: 1 });
      clickAt('mouseDown'); await sleep(80);
      await js(`if (!scrub) throw new Error('Expected drag before Escape');
        const cancel = new KeyboardEvent('keydown', {key:'Escape',bubbles:true,cancelable:true}); pbar.dispatchEvent(cancel);
        if (!cancel.defaultPrevented || scrub || mediaNow.pos !== 0) throw new Error('Escape did not cancel the seek');
        pbar.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',repeat:true,bubbles:true,cancelable:true}));`);
      clickAt('mouseUp'); await sleep(100);
      if (!getOpen()) { console.error('Held Escape closed the panel after canceling seek'); require('electron').app.exit(1); return; }
      clickAt('mouseDown'); await sleep(80);
      await js(`if (!scrub) throw new Error('Expected drag before window blur'); window.dispatchEvent(new Event('blur')); if (scrub || mediaNow.pos !== 0) throw new Error('Window blur did not cancel drag');`);
      clickAt('mouseUp'); await sleep(80);
      clickAt('mouseDown'); await sleep(80);
      await js(`if (!scrub) throw new Error('Expected drag before track change'); onMedia({title:'Neste spor',artist:'Notch',status:'Paused',pos:5,dur:240}); if (scrub || mediaNow.pos !== 5) throw new Error('Track change left a stale seek preview'); if (Math.abs(pfill.getBoundingClientRect().width / pbar.getBoundingClientRect().width - 5/240) > .01) throw new Error('New track animated from old seek position');`);
      clickAt('mouseUp'); await sleep(80);
      if (!await js(`mediaNow.pos === 5`)) { console.error('Drag release changed the new track position'); require('electron').app.exit(1); return; }
      win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(hit.left), y: Math.round(hit.top + 90), button: 'none' }); await sleep(350);
      if (!await js(`!pbar.classList.contains('track-reset') && pfill.style.width === '2.08%' && mediaElapsed.textContent === '0:05' && getComputedStyle(ptip).opacity === '0'`)) { console.error('New track progress did not settle'); require('electron').app.exit(1); return; }
      await shot('seek-track-change');
      console.log('SCRUB QA: preview, release, cancel, keyboard and hover tip passed');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'musicgap') {
      await sleep(650);
      const art = fs.readFileSync(require('path').join(__dirname, '../assets/icon.png')).toString('base64');
      const js = (t) => win.webContents.executeJavaScript(t);
      await js(`miniSet(true); onMedia({title:'Hjem',artist:'Testartist A',status:'Playing',pos:12,dur:120,art:${JSON.stringify(art)}});
        onMedia({title:'Hjem',artist:'Testartist B',status:'Playing',pos:13,dur:120});
        if (document.querySelector('#music .mta').textContent !== 'Testartist B') throw new Error('Stale artist');
        onMedia({status:'none'}); onMedia({title:'Hjem',artist:'Testartist B',status:'Playing',pos:14,dur:120});`);
      await sleep(4200);
      await js(`if (!hasMusic() || noneT) throw new Error('Brief playback gap dismissed the mini player');`);
      await shot('music-gap-recovered');
      await js(`miniSet(false);`); setOpen(true); await sleep(300);
      await js(`(async () => { inp.value = 'hva spilles';
        await submitCommand(async () => ({ ok: true, text: 'Spiller nå: Hjem av Testartist B.', card: { kind: 'np', title: 'Hjem', artist: 'Testartist B', status: 'Spiller nå', art: ${JSON.stringify(art)} } }));
        const card = out.querySelector('.npc');
        if (!card) throw new Error('Now-playing answer did not render a card');
        if (!card.querySelector('.npart').classList.contains('hasart') || !card.querySelector('.npart').style.backgroundImage.includes('data:image/jpeg;base64,')) throw new Error('Card did not show the cover art');
        if (card.querySelector('.nptt').textContent !== 'Hjem' || card.querySelector('.npta').textContent !== 'Testartist B' || card.querySelector('.nps').textContent !== 'Spiller nå') throw new Error('Card fields wrong');
      })()`);
      await sleep(400); await shot('nowplaying-card');
      await js(`out.querySelector('.npc').click();`);
      await sleep(250);
      if (!await js(`!isl.classList.contains('hasout') && !out.firstChild && getComputedStyle(document.querySelector('#music')).display !== 'none'`)) { console.error('Now-playing card did not open the player view'); require('electron').app.exit(1); return; }
      await shot('nowplaying-card-open');
      await js(`(async () => { inp.value = 'hva spilles';
        await submitCommand(async () => ({ ok: true, text: 'Spiller nå: Hjem av Testartist B.', card: { kind: 'np', title: 'Hjem', artist: 'Testartist B', status: 'Spiller nå', art: '' } }));
        const box = out.querySelector('.npc');
        box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
        if (isl.classList.contains('hasout')) throw new Error('Keyboard activation did not open the player view');
      })()`);
      await js(`(async () => { inp.value = 'hva spilles';
        await submitCommand(async () => ({ ok: true, text: 'Sist spilt: Hjem.', card: { kind: 'np', title: 'Hjem', artist: '', status: 'Sist spilt', art: '' } }));
        const card = out.querySelector('.npc');
        if (card.querySelector('.npart').classList.contains('hasart')) throw new Error('Card without art kept the art class');
        if (!card.querySelector('.npta').hidden) throw new Error('Empty artist should hide the artist line');
      })()`);
      await js(`onMedia({status:'none'}); onMedia({status:'none'});`);
      await sleep(4200);
      await js(`if (hasMusic() || noneT || artData || ly.k || isl.classList.contains('mini')) throw new Error('Sustained playback loss did not clear old track');`);
      await sleep(700); await shot('music-ended');
      console.log('MUSIC QA: same-title artist changes, transient gap survives, sustained gap clears');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'idlelive') {
      await sleep(700);
      const js = (t) => win.webContents.executeJavaScript(t);
      await js(`applyLook({ishow:'clockdate'}); timers = [{due:Date.now()+300000}]; refreshLive();
        if (isl.classList.contains('idleinfo') || !isl.classList.contains('livemode')) throw new Error('Idle clock competed with live timer');`);
      await sleep(850); await shot('live-timer');
      await js(`timers = []; refreshLive();
        if (!isl.classList.contains('idleinfo') || !$('liveR').textContent.includes(' · ')) throw new Error('Clock did not return when timer cleared');`);
      await sleep(850); await shot('idle-restored');
      await js(`Object.defineProperty(navigator,'getBattery',{ configurable:true, value: () => new Promise(r => window.lateBattery = r) });
        applyLook({ishow:'battery'}); applyLook({ishow:'clockdate'}); window.lateBattery({level:0.13,charging:false});`);
      await sleep(100);
      await js(`if (!$('liveR').textContent.includes(' · ')) throw new Error('Late battery result replaced the clock');`);
      console.log('IDLE/LIVE QA: timer takes priority, idle clock returns immediately, stale battery result ignored');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'cam') {
      await sleep(600);
      const camQA = (js) => win.webContents.executeJavaScript(js);
      await camQA(`window.camTest = { shots: [], ended: [], tracks: [] };
        navigator.mediaDevices.getUserMedia = (opts) => new Promise(resolve => camTest.shots.push(() => {
          if (opts.audio !== false) throw new Error('No audio expected');
          const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 270;
          const ctx = canvas.getContext('2d'); ctx.fillStyle = '#222'; ctx.fillRect(0, 0, 480, 270);
          const stream = canvas.captureStream(); const track = stream.getVideoTracks()[0];
          const i = camTest.tracks.push(track) - 1; const orig = track.stop.bind(track);
          track.stop = () => { camTest.ended.push(i); orig(); }; resolve(stream);
        }));
        wideSet(true); document.querySelector('[data-t=cam]').click();
        if (camTest.shots.length) throw new Error('Selecting a tab must not start camera');`);
      await sleep(1200); await shot('cam-off');
      await camQA(`$('camstart').click(); camTest.shots[0]();`); await sleep(100);
      await camQA(`if (!$('camv').srcObject || $('camstop').hidden) throw new Error('Expected camera to be active with a Stop button');`);
      await sleep(650); await shot('camera-stop');
      await camQA(`$('camstop').click();
        if ($('camv').srcObject || camTest.tracks[0].readyState !== 'ended' || !$('camstop').hidden) throw new Error('Stop left camera active');
        $('camstart').click(); camTest.shots[1]();`); await sleep(100);
      await camQA(`wideSet(false); if ($('camv').srcObject || camTest.tracks[1].readyState !== 'ended') throw new Error('Close left camera active');
        wideSet(true); $('camstart').click(); document.querySelector('[data-t=nook]').click(); camTest.shots[2]();`); await sleep(100);
      await camQA(`if ($('camv').srcObject || camTest.tracks[2].readyState !== 'ended') throw new Error('Late camera response was not stopped');
        document.querySelector('[data-t=cam]').click(); $('camstart').click(); camTest.shots[3]();`); await sleep(100);
      setOpen(true); await sleep(500);
      await camQA(`if ($('camv').srcObject || camTest.tracks[3].readyState !== 'ended') throw new Error('Command mode left camera active');`);
      setOpen(false,true,'cam'); await sleep(250); await camQA(`$('camstart').click(); camTest.shots[4]();`); await sleep(100);
      await camQA(`$('camstop').focus(); camTest.tracks[4].dispatchEvent(new Event('ended'));
        if ($('camv').srcObject || !$('camstop').hidden || !/koblet fra/.test($('camh').textContent) || document.activeElement !== $('camstart')) throw new Error('Ended camera did not inform the user or restore start focus');`);
      await sleep(700); await shot('camera-disconnected');
      console.log('CAMERA QA: stopped on close, pending tab change, and command mode');
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'updatefocus') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(880);
      await js(`updCard({phase:'ready',from:'0.99.23',to:'0.99.24'}); $('closecmd').focus();`);
      for (let i = 0; i < 2; i++) {
        win.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'}); win.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});
        await sleep(100);
      }
      const focus = await js(`document.activeElement.matches('.ubtn:focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`);
      if (!focus) { console.error('Missing visible focus on update button', await js(`document.activeElement.outerHTML.slice(0,150)`)); require('electron').app.exit(1); return; }
      await shot('update-focus');
      console.log('UPDATE FOCUS QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'updateretry') {
      const js = text => win.webContents.executeJavaScript(text);
      await sleep(650); setOpen(true); await sleep(250);
      await js(`(async () => {
        const phase = (phase,to) => ({phase,from:'0.87.0',to});
        const offline = async () => ({ok:false,text:'Kunne ikke koble til. Prøv igjen.'});
        updCard(phase('ready','0.88.0'),offline);
        updCard(phase('ready','0.89.0'),offline);
        out.querySelector('.ubtn').click(); await Promise.resolve();
        if (out.querySelector('.uv .new').textContent !== 'v0.89.0' || out.querySelector('.ubtn').textContent !== 'Prøv igjen') throw new Error('Retry used stale version');
        if (out.querySelector('.umsg').getAttribute('role') !== 'status') throw new Error('Update status not announced');
      })()`);
      await sleep(850); await shot('update-retry');
      await js(`updCard({phase:'available',to:'0.89.0'}); updCard({phase:'ready',from:'0.87.0',to:'0.89.0'});
        updCard({phase:'none'}); if (out.querySelector('.upd') || isl.classList.contains('updavail')) throw new Error('Withdrawn update left stale UI');`);
      console.log('UPDATE RETRY QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'upd') {
      await sleep(600); setOpen(true); await sleep(300);
      for (const [phase, extra, buttons] of [['ready', {}, true], ['checking', {}, false], ['download', { pct: 62 }, false], ['install', {}, false], ['error', { msg: 'nedlasting' }, true], ['current', { to: null }, false]]) {
        const payload = { phase, from: '0.61.0', to: '0.62.0', ...extra };
        win.webContents.send('upd', payload);
        await sleep(700);
        const actual = await win.webContents.executeJavaScript("({ text: document.querySelector('.umsg')?.textContent, visible: !!document.querySelector('.ubtn') && getComputedStyle(document.querySelector('.ubtn')).display !== 'none' })");
        if (!actual.text || actual.visible !== buttons) throw new Error('Unexpected update card: ' + phase + ' ' + JSON.stringify(actual));
        await win.webContents.executeJavaScript(`(() => {
          const bar = out.querySelector('[role=progressbar]'), status = out.querySelector('.umsg');
          const phase = ${JSON.stringify(phase)};
          if (bar.hidden === ['download','install'].includes(phase)) throw new Error('Incorrect progress bar visibility');
          if (bar.getAttribute('aria-valuenow') !== (phase === 'download' ? '62' : null)) throw new Error('Incorrect progress value');
          if (status.getAttribute('aria-live') !== (phase === 'download' ? 'off' : 'polite')) throw new Error('Progress ticks can interrupt speech');
        })()`);
        console.log('UPDATE CARD', phase, actual.text); await shot('upd-' + phase);
      }
      require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'mini') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209,shuf:true,rep:0}); miniSet(true);" + (process.env.NOTCH_BG ? "document.documentElement.style.background='linear-gradient(120deg,#cfe4f2,#6fa3c4 45%,#17384f)';" : '')); await sleep(1400); await shot('t-mini'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'sneak') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Old Song',artist:'X',status:'Playing',pos:1,dur:100}); "); await sleep(4200); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:1,dur:209});"); await sleep(1000); await shot('v-sneak'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'tray') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); window.__setTray([{kind:'file',name:'IMG_4021.jpg'},{kind:'file',name:'rapport.pdf'},{kind:'text',name:'https://example.com/lenke'},{kind:'file',name:'video.mov'}]); wideSet(true); document.querySelector('#nook .tab[data-t=tray]').click();"); await sleep(1500); await shot('w-tray'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'pop') { await sleep(800); await win.webContents.executeJavaScript("window.__pop(BOLTI,'Lader','54%',9000)"); await sleep(1300); await shot('x-pop'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'portal') { await sleep(500); showPortal({ tr: 'glide', img: 'data:image/jpeg;base64,' + ART, label: 'IMG_4021.jpg', note: 'Fra iPhone: IMG_4021.jpg', ms: 9000 }); await sleep(2600); fs.writeFileSync(out + '/s-portal.png', (await global.__portalWin.webContents.capturePage()).toPNG()); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'theme') { await sleep(600); for (const th of ['glass', 'light']) { await win.webContents.executeJavaScript("applyLook({theme:'" + th + "'}); window.__setWx({kind:'sun',temp:6}); window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); wideSet(true);"); await sleep(1300); await shot('y-' + th); await win.webContents.executeJavaScript("wideSet(false); miniSet(true)"); await sleep(1100); await shot('y-' + th + '-mini'); await win.webContents.executeJavaScript("miniSet(false)"); await sleep(500); } require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'rest') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209});"); await sleep(1800); await shot('z-rest'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'settings') { const sw = openSettings(); await sleep(1200); if (process.env.NOTCH_SEC) { await sw.webContents.executeJavaScript(`document.querySelectorAll('#nav a')[${parseInt(process.env.NOTCH_SEC, 10) || 0}].click()`).catch(() => {}); await sleep(300); } fs.writeFileSync(out + '/z-settings.png', (await sw.webContents.capturePage()).toPNG()); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'hello') { await sleep(800); win.webContents.send('state', { open: true, speak: false }); await sleep(300); win.webContents.send('toast', { title: 'Velkommen til Notch', body: 'Venstre Ctrl åpner skrivefeltet. Hold musa over øya når musikk spiller. Skriv «kom i gang» for en rask guide.', ms: 14000, hello: true }); await sleep(1800); await shot('z-hello'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'tim') { await sleep(800); await win.webContents.executeJavaScript("timers=[{label:'Pasta',due:Date.now()+312000},{label:'Lekser',due:Date.now()+1800000}]; wideSet(true); document.querySelector('#nook .tab[data-t=tim]').click();"); await sleep(1500); await shot('z-tim'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'sw') { await sleep(800); win.webContents.send('sw', Date.now() - 75000); await sleep(1600); await shot('z-sw'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'probe') { await sleep(600); setOpen(true); await sleep(900); const g = await win.webContents.executeJavaScript("JSON.stringify({iw:innerWidth,isl:document.getElementById('island').getBoundingClientRect().toJSON(),cw:getComputedStyle(document.documentElement).getPropertyValue('--cw'),w:getComputedStyle(document.getElementById('island')).getPropertyValue('--w')})"); console.log('PROBE', g, JSON.stringify(win.getBounds())); await sleep(600); await shot('z-probe'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'dice') { await sleep(600); setOpen(true); await sleep(300); await win.webContents.executeJavaScript("window.__show({ok:true,text:'Terningene viser 4 + 6 = 10.',card:{kind:'big',big:'4  6',small:'Sum: 10'}});"); await sleep(1300); await shot('z-dice'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'bcard') { await sleep(600); setOpen(true); await sleep(300); await win.webContents.executeJavaScript("window.__show({ok:true,text:'Lysstyrke satt til 65%.',card:{kind:'bright',value:65}});"); await sleep(1300); await shot('z-bcard'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'placeholder') {
      await sleep(650); setOpen(true); await sleep(300);
      const js = (t) => win.webContents.executeJavaScript(t);
      const first = await js(`window.__cycleHint(), inp.placeholder`);
      if (first === 'Spør Notch om hva som helst' || !first.startsWith('Prøv «')) { console.error('Placeholder did not rotate to a hint: ' + first); require('electron').app.exit(1); return; }
      const second = await js(`window.__cycleHint(), inp.placeholder`);
      if (second === first) { console.error('Placeholder hint did not advance'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'noe'; window.__cycleHint();`);
      if (await js(`inp.placeholder`) !== second) { console.error('Placeholder changed while typing'); require('electron').app.exit(1); return; }
      await js(`inp.value = ''; window.__cycleHint();`);
      if (!await js(`inp.placeholder.startsWith('Prøv «') || inp.placeholder === 'Spør Notch om hva som helst'`)) { console.error('Placeholder broke after clearing'); require('electron').app.exit(1); return; }
      console.log('PLACEHOLDER QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'screenshotcmd') {
      await sleep(650); setOpen(true); await sleep(300);
      const js = (t) => win.webContents.executeJavaScript(t);
      await js(`inp.value = 'ta skjermbilde';`);
      await js(`submitCommand()`); await sleep(2500);
      const state = await js(`({ text: out.textContent, file: !!out.querySelector('.file') })`);
      if (!state.text.includes('lagret og kopiert') || !state.file) { console.error('Screenshot command failed: ' + state.text); require('electron').app.exit(1); return; }
      await shot('screenshot-cmd');
      console.log('SCREENSHOT QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'fullplayer') {
      await sleep(650); openFull(); await sleep(1400);
      const fw = getFull();
      if (!fw || fw.isDestroyed()) { console.error('Full player window did not open'); require('electron').app.exit(1); return; }
      const art = fs.readFileSync(require('path').join(__dirname, '../assets/icon.png')).toString('base64');
      await fw.webContents.executeJavaScript(`window.__setMedia({title:'Hjem',artist:'Testartist',status:'Playing',pos:34,dur:185,art:${JSON.stringify(art)}});
        window.__setLyrics([{t:0,s:'Første linje'},{t:30,s:'Andre linje her'},{t:60,s:'Siste linje'}],34);`);
      await sleep(900);
      const state = await fw.webContents.executeJavaScript(`({
        playing: document.body.classList.contains('playing'),
        title: document.getElementById('tt').textContent,
        artist: document.getElementById('ar').textContent,
        clock: /^\\d{1,2}$/.test(document.getElementById('hh').textContent),
        cover: document.getElementById('cover').style.backgroundImage.includes('data:image/jpeg'),
        lyric: (document.querySelector('#ly .cl') || {}).textContent || '',
        prev: (document.querySelector('#ly .pl') || {}).textContent || ''
      })`);
      if (!state.playing || state.title !== 'Hjem' || state.artist !== 'Testartist' || !state.clock || !state.cover || !state.lyric.includes('Andre linje her') || !state.prev.includes('Første linje')) { console.error('Full player state wrong: ' + JSON.stringify(state)); require('electron').app.exit(1); return; }
      const img = await fw.webContents.capturePage(); fs.writeFileSync(`${out}/fullplayer.png`, img.toPNG());
      console.log('FULL PLAYER QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'eyes') {
      await sleep(800);
      const js = (t) => win.webContents.executeJavaScript(t);
      if (!await js(`!!document.querySelector('#eyes .eye b')`)) { console.error('Eyes missing'); require('electron').app.exit(1); return; }
      await js(`window.__lookAt(80, 60);`);
      const t1 = await js(`document.querySelector('#eyes .eye b').style.transform`);
      if (!t1.includes('translate')) { console.error('Pupils did not react to pointer'); require('electron').app.exit(1); return; }
      await js(`window.__lookAt(620, 420);`);
      const t2 = await js(`document.querySelector('#eyes .eye b').style.transform`);
      if (t2 === t1) { console.error('Pupils did not follow the pointer'); require('electron').app.exit(1); return; }
      await js(`window.__lookAt(80, 420);`);
      const t3 = await js(`document.querySelector('#eyes .eye b').style.transform`);
      if (t3 === t2) { console.error('Pupils did not track a third pointer position'); require('electron').app.exit(1); return; }
      console.log('EYES QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'quitcmd') {
      await sleep(650); setOpen(true); await sleep(300);
      await win.webContents.executeJavaScript(`inp.value = 'avslutt notch'; submitCommand();`);
      await sleep(400);
      const text = await win.webContents.executeJavaScript(`out.textContent`).catch(() => '');
      if (!String(text).includes('Avslutter')) { console.error('Quit command did not answer first'); require('electron').app.exit(1); return; }
      await sleep(2500);
      console.error('App did not quit after avslutt notch'); require('electron').app.exit(1);
    }
    if (process.env.NOTCH_ONLY === 'overview') {
      await sleep(600); setOpen(true); await sleep(300);
      await win.webContents.executeJavaScript(`inp.value = 'dagen min';`);
      await win.webContents.executeJavaScript(`submitCommand()`);
      await sleep(900);
      if (!await win.webContents.executeJavaScript(`!!out.querySelector('.card .big') && /^\\d{2}:\\d{2}$/.test(out.querySelector('.card .big').textContent) && /dag/.test(out.querySelector('.card .cap').textContent)`)) { console.error('Overview did not render a clock card'); require('electron').app.exit(1); return; }
      await shot('overview-card');
      console.log('OVERVIEW QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'memadd') {
      await sleep(600); setOpen(true); await sleep(300);
      const js = (t) => win.webContents.executeJavaScript(t);
      await js(`inp.value = 'husk at jeg skal levere lekser';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('huskeliste') && !out.textContent.includes('minner deg på')`)) { console.error('Husk reply promised reminders with proactive off'); require('electron').app.exit(1); return; }
      await js(`(async () => { await window.notch.settings.set({ proactive: true }); })()`);
      await js(`inp.value = 'husk at jeg skal vanne plantene';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('minner deg på det senere')`)) { console.error('Husk reply did not promise reminders with proactive on'); require('electron').app.exit(1); return; }
      await js(`(async () => { await window.notch.settings.set({ proactive: false }); })()`);
      await js(`inp.value = 'senere';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('blir liggende på huskelisten')`)) { console.error('Snooze promised a follow-up with proactive off'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'ferdig 2';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('Krysset av: jeg skal vanne plantene')`)) { console.error('Numbered done did not complete item 2'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'ferdig 7';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('ingen ting nummer 7')`)) { console.error('Out-of-range numbered done not honest'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'notat kjøpe melk';`);
      await js(`submitCommand()`); await sleep(900);
      await js(`inp.value = 'notat levere lekser';`);
      await js(`submitCommand()`); await sleep(900);
      await js(`inp.value = 'slett notat 1';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('Slettet notatet: kjøpe melk')`)) { console.error('Note delete did not remove item 1'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'notater';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('levere lekser') && !out.textContent.includes('kjøpe melk')`)) { console.error('Deleted note still listed'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'slett notat 9';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('ikke noe notat nummer 9')`)) { console.error('Out-of-range note delete not honest'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'husk at jeg skal levere lekser';`);
      await js(`submitCommand()`); await sleep(900);
      if (!await js(`out.textContent.includes('allerede på huskelisten')`)) { console.error('Duplicate husk was added silently'); require('electron').app.exit(1); return; }
      await js(`inp.value = 'huskeliste';`);
      await js(`submitCommand()`); await sleep(900);
      if (await js(`(out.textContent.match(/levere lekser/g) || []).length`) !== 1) { console.error('Duplicate husk item was stored'); require('electron').app.exit(1); return; }
      console.log('MEMADD QA passed'); require('electron').app.exit(0); return;
    }
    if (process.env.NOTCH_ONLY === 'cd') { await sleep(600); setOpen(true); await sleep(300); await win.webContents.executeJavaScript("window.__show({ok:true,text:'13 dager igjen til julaften.',card:{kind:'big',big:'13',small:'dager til julaften'}});"); await sleep(1300); await shot('z-cd'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'cal') { await sleep(600); setOpen(true); await sleep(300); await win.webContents.executeJavaScript("const d=new Date(); window.__show({ok:true,text:'',card:{kind:'cal',year:d.getFullYear(),month:d.getMonth(),today:d.getDate(),title:d.toLocaleDateString('nb-NO',{month:'long',year:'numeric'})}});"); await sleep(1300); await shot('z-cal'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'idlecd') { await sleep(800); await win.webContents.executeJavaScript("applyLook({ishow:'clockdate'}); idleInfo();"); await sleep(1200); await shot('z-idlecd'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'idlewx') { await sleep(800); await win.webContents.executeJavaScript("applyLook({ishow:'weather'}); window.__setWx({kind:'partly',temp:4}); idleInfo();"); await sleep(1200);
      if (!await win.webContents.executeJavaScript(`!!$('liveL').querySelector('svg') && $('liveR').textContent === '4°'`)) { console.error('Idle weather did not show the condition icon and temperature'); require('electron').app.exit(1); return; }
      await win.webContents.executeJavaScript("window.__setWx({kind:'snow',temp:-2}); idleInfo();");
      if (!await win.webContents.executeJavaScript(`$('liveL').dataset.wx === 'snow' && $('liveR').textContent === '-2°'`)) { console.error('Idle weather did not update with new conditions'); require('electron').app.exit(1); return; }
      if (!await win.webContents.executeJavaScript(`$('liveL').classList.contains('wx') && $('liveL').offsetWidth > 0`)) { console.error('Idle weather icon not visible'); require('electron').app.exit(1); return; }
      await shot('z-idlewx'); console.log('IDLE WX QA passed'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'note') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); wideSet(true); document.querySelector('#nook .tab[data-t=note]').click(); const ta=document.getElementById('noteta'); ta.value=['Handleliste:','- melk','- brød','','Ring mamma i morgen kl 17'].join(String.fromCharCode(10)); ta.dispatchEvent(new Event('input'));"); await sleep(1500); await shot('z-note'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'apps') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); customApps=[{name:'Roblox'},{name:'Minecraft'}]; renderApps(); wideSet(true); document.querySelector('#nook .tab[data-t=apps]').click();"); await sleep(1500); await shot('z-apps'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'news') { await sleep(600); setOpen(true); win.webContents.send('toast', { title: 'Nytt i Notch 0.31.0', body: 'Hold musen over notchen mens musikk spiller: mini-spiller med spoling, shuffle og tekster. Klikk for Nook med kalender, vær, Tray og Apper. Ctrl+Alt+L åpner fullskjerm. Skriv «portal» for å sende fra iPhone.', ms: 14000 }); await sleep(1800); await shot('n-news'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'wide') { await sleep(800); await win.webContents.executeJavaScript("window.__setWx({kind:'partly',temp:4}); window.__setMedia({title:'Love Me (feat. Drake & Future)',artist:'Lil Wayne',status:'Playing',art:'"+ART+"',pos:48,dur:209}); wideSet(true);"); await sleep(1500); await shot('u-wide'); require('electron').app.exit(0); return; }
    await sleep(700); res.idle = await shot('1-idle');
    setOpen(true);
    for (const ms of [70, 150, 260]) { await sleep(ms === 70 ? 70 : ms === 150 ? 80 : 110); await shot('a-anim-' + ms); }
    await sleep(700); res.open = await shot('2-open');
    await type('sett en timer på 5 minutter'); await sleep(1200); await shot('3-timer');
    setOpen(false); await sleep(900); await shot('4-idle-live');
    setOpen(true); await sleep(700);
    await type('hvorfor er himmelen blå'); await sleep(7000); await shot('5-ai');
    await type('/hjelp'); await sleep(1200); await shot('6-help');
    const showJ = (o) => win.webContents.executeJavaScript('window.__show(' + JSON.stringify(o) + ')');
    await showJ({ ok: true, text: 'Volum satt til 65%.', card: { kind: 'volume', op: 'set', value: 65 } }); await sleep(1300); await shot('8-volume');
    await showJ({ ok: true, text: 'x', card: { kind: 'timer', ms: 300000, label: 'pasta' } }); await sleep(1300); await shot('9-timercard');
    await showJ({ ok: true, text: 'x', card: { kind: 'open', label: 'youtube' } }); await sleep(1000); await shot('b-open');
    await showJ({ ok: true, text: 'Fant 3 treff:', files: ['C:\\Users\\ben\\Documents\\lekser.pdf', 'C:\\Users\\ben\\Desktop\\lekser-utkast.docx', 'C:\\Users\\ben\\Downloads\\Godot'] }); await sleep(1100); await shot('c-files');
    await showJ({ ok: true, text: 'Klokka er 15:52.', card: { kind: 'big', big: '15:52', small: 'lørdag 28. november' } }); await sleep(900); await shot('d-big');
    await win.webContents.executeJavaScript("document.getElementById('island').classList.add('thinking');document.getElementById('out').innerHTML='<div class=\"dots\"><i></i><i></i><i></i></div>';document.getElementById('island').classList.add('hasout')"); await sleep(1500); await shot('e-thinking');
    await win.webContents.executeJavaScript("applyLook({c1:'#00ffd5',c2:'#7a5cff',c3:'#ff3df2',bg:'navy',radius:36,width:600,glow:130,fs:22,font:'serif',tc:'#ffe9a8',op:92,speed:130}); document.getElementById('island').classList.remove('thinking'); window.__show({ok:true,text:'Egen stil: plomme, grønn glød, ekstra rund.'}); document.getElementById('island').classList.add('speaking');"); await sleep(1500); await shot('e-look');
    await win.webContents.executeJavaScript("applyLook({c1:'#5aa0ff',c2:'#b36bff',c3:'#ff6ab0',bg:'black',radius:32,width:620,glow:100,fs:20}); window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',app:'Spotify'}); document.getElementById('island').classList.remove('speaking','hasout'); document.getElementById('out').innerHTML='';"); setOpen(false); await sleep(1000); await shot('f-music-idle'); setOpen(true); await sleep(900); await shot('g-music-open');
    await win.webContents.executeJavaScript("window.__setMedia({status:'none'}); timers = []; refreshLive(); applyLook({iw:210,ih:34,ir:17,ig:70,breathe:1,ishow:'clock',c1:'#00ffd5',c2:'#7a5cff',c3:'#ff3df2'});"); setOpen(false); await sleep(1500); await shot('h-idle-custom');
    await win.webContents.executeJavaScript("window.__setMedia({status:'none'}); applyLook({ishow:'none',eyes:1,es:16}); layout(); lookAt(900,200)"); await sleep(600); await shot('j-eyes-idle-right');
    await win.webContents.executeJavaScript("lookAt(100,60); applyLook({es:24,ec:'#9fe8ff'})"); await sleep(500); await shot('k-eyes-big-left');
    await win.webContents.executeJavaScript("document.getElementById('island').classList.add('happy')"); await sleep(400); await shot('l-eyes-happy');
    await win.webContents.executeJavaScript("document.getElementById('island').classList.remove('happy')"); setOpen(true); await sleep(900); await shot('m-eyes-open');
    setOpen(false); await sleep(800); await win.webContents.executeJavaScript("applyLook({iw:190,ih:32,ir:11,ig:0,breathe:0,ishow:'none'}); window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"'});"); await sleep(1200); await shot('n-music-live');
    await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Paused'});"); await sleep(1000); await shot('n2-music-paused-same-size');
    await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209});"); setOpen(true); await sleep(1100); await shot('o-music-open');
    await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:20,dur:200}); window.__setLyrics([{t:0,s:'Yeah, I have been tryna call'},{t:19,s:'I have been on my own for long enough'},{t:23.5,s:'Maybe you can show me how to love, maybe'},{t:28,s:'I am going through withdrawals'}], 21.2);"); setOpen(true); await sleep(1300); await shot('q-lyrics-open'); setOpen(false); await sleep(900); await shot('q2-lyrics-pill');
    try { openFull(); await sleep(2500); const fw = getFull(); await fw.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:20,dur:200});"); await sleep(900); await fw.webContents.executeJavaScript("window.__setLyrics([{t:0,s:'Yeah, I have been tryna call'},{t:19,s:'I have been on my own for long enough'},{t:23.5,s:'Maybe you can show me how to love, maybe'}],21.6);"); await sleep(1500); fs.writeFileSync(out+'/r-full.png', (await fw.webContents.capturePage()).toPNG()); fw.close(); } catch (e) { console.log('FULLERR', e.message); }
    try { setOpen(false); await sleep(900); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); window.__setLyrics([{t:0,s:'I have been on my own for long enough'}],49); miniSet(true);"); await sleep(1300); await shot('t-mini'); await win.webContents.executeJavaScript("miniSet(false)"); } catch (e) { console.log('MINIERR', e.message); }
    try { showPortal({ tr: 'plane', img: 'data:image/jpeg;base64,' + ART, label: 'IMG_4021.jpg', note: 'Fra iPhone: IMG_4021.jpg', ms: 9000 }); await sleep(2400); fs.writeFileSync(out + '/s-portal.png', (await global.__portalWin.webContents.capturePage()).toPNG()); } catch (e) { console.log('PORTALERR', e.message); }
    await win.webContents.executeJavaScript("window.__setMedia({status:'none'}); window.__upd({phase:'ready',from:'0.19.4',to:'0.20.0'});"); await sleep(1200); await shot('p-update-ready');
    await win.webContents.executeJavaScript("document.querySelector('.ubtn').onclick=null; document.querySelector('.upd').className='upd run'; window.__upd({phase:'download',from:'0.19.4',to:'0.20.0',pct:62});"); await sleep(1300); await shot('q-update-download');
    await win.webContents.executeJavaScript("window.__upd({phase:'install',from:'0.19.4',to:'0.20.0',pct:100});"); await sleep(900); await shot('r-update-install');
    await win.webContents.executeJavaScript("document.getElementById('island').classList.add('peek'); layout();"); await sleep(900); await shot('i-idle-peek');
    setOpen(false); await sleep(600); setOpen(true); await sleep(800);
    await win.webContents.executeJavaScript("(()=>{const i=document.getElementById('inp');i.value='åpne';i.dispatchEvent(new Event('input'));})()"); await sleep(700); await shot('j-suggest');
    res.display = d.bounds; res.winBounds = win.getBounds();
    const sw = openSettings(); await sleep(900); fs.writeFileSync(out + '/7-settings.png', (await sw.webContents.capturePage()).toPNG());
    fs.writeFileSync(out + '/result.json', JSON.stringify(res)); process.exit(0);
  });
};
