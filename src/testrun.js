// Visual/geometry test: run with NOTCH_TEST=1 under xvfb. Not shipped behaviour.
const fs = require('fs');
exports.run = ({ win, place, setOpen, handle, getOpen, screen, openSettings }) => {
  const out = process.env.NOTCH_OUT || '/tmp/notch-shots'; fs.mkdirSync(out, { recursive: true });
  const shot = async (n) => { const img = await win.webContents.capturePage(); fs.writeFileSync(`${out}/${n}.png`, img.toPNG()); return win.getBounds(); };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  win.webContents.on('console-message',(e,l,m)=>console.log('RENDERER',m));
  win.webContents.once('did-finish-load', async () => {
    const d = screen.getPrimaryDisplay(); const res = {};
    await sleep(500); res.idle = await shot('1-idle'); 
    setOpen(true); await sleep(600); res.open = await shot('2-open');
    await win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value='timer 5 min';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
    await sleep(900); res.timer = await shot('3-timer');
    await win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value='hva er 12 ganger 7';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
    await sleep(900); res.math = await shot('4-math');
    await win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value='/hjelp';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
    await sleep(900); res.help = await shot('5-help');
    const sw = openSettings(); await sleep(900); const simg = await sw.webContents.capturePage(); fs.writeFileSync(out + '/6-settings.png', simg.toPNG());
    res.settingsSize = sw.getSize();
    res.display = d.bounds; res.workArea = d.workArea;
    fs.writeFileSync(out + '/result.json', JSON.stringify(res, null, 1)); process.exit(0);
  });
};
