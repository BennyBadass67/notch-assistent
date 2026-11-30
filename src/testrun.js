// Visual/geometry test: run with NOTCH_TEST=1 under xvfb. Not shipped behaviour.
const fs = require('fs'); const ART = (() => { try { return fs.readFileSync('/tmp/cover.b64', 'utf8'); } catch { return ''; } })();
exports.run = ({ showPortal, openFull, getFull, win, place, setOpen, handle, getOpen, screen, openSettings }) => {
  const out = process.env.NOTCH_OUT || '/tmp/notch-shots'; fs.mkdirSync(out, { recursive: true });
  const shot = async (n) => { const img = await win.webContents.capturePage(); fs.writeFileSync(`${out}/${n}.png`, img.toPNG()); return win.getBounds(); };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const type = (t) => win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value=${JSON.stringify(t)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
  win.webContents.on('console-message', (e, l, m) => { if (!/Security Warning/.test(m)) console.log('RENDERER', m); });
  win.webContents.once('did-finish-load', async () => {
    const d = screen.getPrimaryDisplay(); const res = {};
    if (process.env.NOTCH_ONLY === 'mini') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209,shuf:true,rep:0}); miniSet(true);"); await sleep(1400); await shot('t-mini'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'sneak') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Old Song',artist:'X',status:'Playing',pos:1,dur:100}); "); await sleep(4200); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:1,dur:209});"); await sleep(1000); await shot('v-sneak'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'tray') { await sleep(800); await win.webContents.executeJavaScript("window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); window.__setTray([{kind:'file',name:'IMG_4021.jpg'},{kind:'file',name:'rapport.pdf'},{kind:'text',name:'https://example.com/lenke'},{kind:'file',name:'video.mov'}]); wideSet(true); document.querySelector('#nook .tab[data-t=tray]').click();"); await sleep(1500); await shot('w-tray'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'pop') { await sleep(800); await win.webContents.executeJavaScript("window.__pop(BOLTI,'Lader','54%',9000)"); await sleep(1300); await shot('x-pop'); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'portal') { await sleep(500); showPortal({ tr: 'glide', img: 'data:image/jpeg;base64,' + ART, label: 'IMG_4021.jpg', note: 'Fra iPhone: IMG_4021.jpg', ms: 9000 }); await sleep(2600); fs.writeFileSync(out + '/s-portal.png', (await global.__portalWin.webContents.capturePage()).toPNG()); require('electron').app.exit(0); return; }
    if (process.env.NOTCH_ONLY === 'theme') { await sleep(600); for (const th of ['glass', 'light']) { await win.webContents.executeJavaScript("applyLook({theme:'" + th + "'}); window.__setWx({kind:'sun',temp:6}); window.__setMedia({title:'Blinding Lights',artist:'The Weeknd',status:'Playing',art:'"+ART+"',pos:48,dur:209}); wideSet(true);"); await sleep(1300); await shot('y-' + th); await win.webContents.executeJavaScript("wideSet(false); miniSet(true)"); await sleep(1100); await shot('y-' + th + '-mini'); await win.webContents.executeJavaScript("miniSet(false)"); await sleep(500); } require('electron').app.exit(0); return; }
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
