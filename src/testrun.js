// Visual/geometry test: run with NOTCH_TEST=1 under xvfb. Not shipped behaviour.
const fs = require('fs');
exports.run = ({ win, place, setOpen, handle, getOpen, screen, openSettings }) => {
  const out = process.env.NOTCH_OUT || '/tmp/notch-shots'; fs.mkdirSync(out, { recursive: true });
  const shot = async (n) => { const img = await win.webContents.capturePage(); fs.writeFileSync(`${out}/${n}.png`, img.toPNG()); return win.getBounds(); };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const type = (t) => win.webContents.executeJavaScript(`(()=>{const i=document.getElementById('inp');i.value=${JSON.stringify(t)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
  win.webContents.on('console-message', (e, l, m) => { if (!/Security Warning/.test(m)) console.log('RENDERER', m); });
  win.webContents.once('did-finish-load', async () => {
    const d = screen.getPrimaryDisplay(); const res = {};
    await sleep(700); res.idle = await shot('1-idle');
    setOpen(true);
    for (const ms of [70, 150, 260]) { await sleep(ms === 70 ? 70 : ms === 150 ? 80 : 110); await shot('a-anim-' + ms); }
    await sleep(700); res.open = await shot('2-open');
    await type('sett en timer på 5 minutter'); await sleep(1200); await shot('3-timer');
    setOpen(false); await sleep(900); await shot('4-idle-live');
    setOpen(true); await sleep(700);
    await type('hvorfor er himmelen blå'); await sleep(7000); await shot('5-ai');
    await type('/hjelp'); await sleep(1200); await shot('6-help');
    res.display = d.bounds; res.winBounds = win.getBounds();
    const sw = openSettings(); await sleep(900); fs.writeFileSync(out + '/7-settings.png', (await sw.webContents.capturePage()).toPNG());
    fs.writeFileSync(out + '/result.json', JSON.stringify(res)); process.exit(0);
  });
};
