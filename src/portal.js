'use strict';
// Portal: send photos/videos/files/clipboard from an iPhone (Safari, same Wi-Fi) to this PC. Local server, PIN-protected, no cloud.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const MAX = 800 * 1024 * 1024;
const PAGE = `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Notch Portal</title><link rel="manifest" href="/manifest.webmanifest" id="mf"><link rel="apple-touch-icon" href="/icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Portal"><meta name="theme-color" content="#07080d"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(120% 80% at 50% 0,#2a2f55,#07080d 70%);color:#fff;font:16px -apple-system,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;padding:calc(env(safe-area-inset-top) + 28px) 20px 40px}
h1{font-size:30px;margin:6px 0 4px;letter-spacing:-.02em}p{color:#9aa0b8;margin:0 0 22px;text-align:center}
.card{width:100%;max-width:440px;background:rgba(255,255,255,.08);border-radius:26px;padding:20px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);margin-bottom:16px}
button,label.b{display:block;width:100%;text-align:center;padding:16px;border-radius:18px;border:0;background:linear-gradient(135deg,#5aa0ff,#b36bff);color:#fff;font:600 17px -apple-system,system-ui;margin-top:10px}
input[type=text],input[type=tel],textarea,select{width:100%;padding:14px;border-radius:14px;border:0;background:rgba(255,255,255,.1);color:#fff;font-size:17px;margin-top:8px}
input[type=file]{display:none}#st{min-height:24px;text-align:center;color:#9fe3b0;margin-top:10px}.bar{height:6px;border-radius:3px;background:rgba(255,255,255,.15);margin-top:12px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:#fff;transition:width .2s}
</style></head><body><h1>Notch Portal</h1><p>Send bilder, video, filer og utklippstavle til PC-en</p>
<div class="card" id="hint" style="display:none;font-size:14px;color:#cdd2ea">Tips: trykk Del-knappen i Safari og velg <b>Legg til på Hjemskjerm</b>. Da blir Portal en app som husker PC-en din.</div><div class="card" id="auth"><b>Kode fra PC-en</b><input id="pin" type="tel" inputmode="numeric" maxlength="6" placeholder="6 sifre"><button id="ok">Koble til</button></div>
<div class="card" id="main" style="display:none"><label class="b" for="f">Velg bilde, video eller fil</label><input id="f" type="file" multiple>
<b style="display:block;margin-top:16px">Animasjon på PC-en</b><select id="tr"><option value="glide">Glid inn</option><option value="plane">Papirfly</option><option value="rainbow">Regnbue</option><option value="volcano">Vulkan</option></select>
<textarea id="tx" rows="3" placeholder="Tekst til PC-ens utklippstavle"></textarea><button id="st2">Send tekst</button><div class="bar"><i id="pr"></i></div><div id="st"></div></div>
<div class="card" id="fromPc" style="display:none"><b>Fra PC-en</b><div id="fl"></div></div>
<script>
const $=i=>document.getElementById(i);const qk=new URLSearchParams(location.search).get('k');if(qk)localStorage.setItem('np',qk);let pin=qk||localStorage.getItem('np')||'';
async function ping(){const r=await fetch('/ping',{headers:{'x-pin':pin}});if(!r.ok)return false;const t=await r.text();if(t.length>8)pin=t;return true}
async function go(){if(pin&&await ping()){$('auth').style.display='none';$('main').style.display='block';localStorage.setItem('np',pin);$('mf').href='/manifest.webmanifest?k='+encodeURIComponent(pin)}else{$('auth').style.display='block'}}
$('ok').onclick=()=>{pin=$('pin').value.trim();go().then(()=>{if(!localStorage.getItem('np'))$('pin').value=''})};
function send(file){return new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('POST','/send?name='+encodeURIComponent(file.name||'fil')+'&tr='+$('tr').value);x.setRequestHeader('x-pin',pin);x.upload.onprogress=e=>{$('pr').style.width=(e.loaded/e.total*100)+'%'};x.onload=()=>x.status==200?res():rej(new Error(x.status));x.onerror=()=>rej(new Error('nett'));x.send(file)})}
$('f').onchange=async e=>{for(const f of e.target.files){try{$('st').textContent='Sender '+f.name+'…';await send(f);$('st').textContent='Landet på PC-en ✓'}catch(er){$('st').textContent='Feil: '+er.message;$('st').style.color='#ff9a9a'}}$('pr').style.width=0;e.target.value=''};
$('st2').onclick=async()=>{const t=$('tx').value;if(!t)return;const r=await fetch('/text?tr='+$('tr').value,{method:'POST',headers:{'x-pin':pin},body:t});$('st').textContent=r.ok?'Tekst kopiert på PC-en ✓':'Feil';if(r.ok)$('tx').value=''};
if(!navigator.standalone&&/iPhone|iPad/.test(navigator.userAgent))$('hint').style.display='block';
async function lst(){if(!pin)return;try{const r=await fetch('/list',{headers:{'x-pin':pin}});if(!r.ok)return;const a=await r.json();$('fromPc').style.display=a.length?'block':'none';$('fl').innerHTML=a.map(f=>'<a style="display:block;color:#9ec5ff;padding:8px 0;word-break:break-all" href="/dl?k='+encodeURIComponent(pin)+'&name='+encodeURIComponent(f)+'" download>'+f.replace(/[<>&]/g,'')+'</a>').join('')}catch(e){}}
setInterval(lst,4000);go().then(lst);
</script></body></html>`;
function lanIp() { for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)) return a.address; return '127.0.0.1'; }
function safeName(n) { n = path.basename(String(n || 'fil')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').slice(0, 120); return n || 'fil'; }
function start({ dir, outDir, key, onFile, onText, log = () => {}, port = 47821 }) {
  outDir = outDir || path.join(dir, 'Til iPhone'); try { fs.mkdirSync(outDir, { recursive: true }); } catch {}
  const pin = String(crypto.randomInt(100000, 999999)); fs.mkdirSync(dir, { recursive: true });
  let fails = 0, lockUntil = 0;
  const eq = (a, b) => a.length === b.length && a.length > 0 && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const auth = (req) => { if (Date.now() < lockUntil) return false; let q = ''; try { q = new URL(req.url, 'http://x').searchParams.get('k') || ''; } catch {} const p = String(req.headers['x-pin'] || req.headers['x-key'] || q); const ok = eq(p, pin) || (key && eq(p, String(key))); if (!ok && ++fails >= 5) { lockUntil = Date.now() + 60000; fails = 0; } return ok; };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); const tr = ['glide', 'plane', 'rainbow', 'volcano'].includes(u.searchParams.get('tr')) ? u.searchParams.get('tr') : 'glide';
    if (req.method === 'GET' && u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(PAGE); }
    if (req.method === 'GET' && u.pathname === '/icon.png') { try { const b = fs.readFileSync(path.join(__dirname, '..', 'assets', 'portal-icon.png')); res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }); return res.end(b); } catch { res.writeHead(404); return res.end(); } }
    if (!auth(req)) { res.writeHead(401); return res.end('pin'); }
    if (req.method === 'GET' && u.pathname === '/manifest.webmanifest') { res.writeHead(200, { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ name: 'Notch Portal', short_name: 'Portal', start_url: '/?k=' + (key || pin), display: 'standalone', background_color: '#07080d', theme_color: '#07080d', icons: [{ src: '/icon.png', sizes: '180x180', type: 'image/png' }] })); }
    if (req.method === 'GET' && u.pathname === '/list') { let a = []; try { a = fs.readdirSync(outDir).filter((f) => fs.statSync(path.join(outDir, f)).isFile()).sort((x, y) => fs.statSync(path.join(outDir, y)).mtimeMs - fs.statSync(path.join(outDir, x)).mtimeMs).slice(0, 20); } catch {} res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(a)); }
    if (req.method === 'GET' && u.pathname === '/dl') { const f = path.join(outDir, safeName(u.searchParams.get('name'))); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(path.basename(f)), 'content-length': fs.statSync(f).size }); return fs.createReadStream(f).pipe(res); }
    if (u.pathname === '/ping') { res.writeHead(200); return res.end(String(key || 'ok')); }
    if (req.method === 'POST' && u.pathname === '/text') { let b = ''; req.on('data', (d) => { b += d; if (b.length > 200000) req.destroy(); }); req.on('end', () => { try { onText(b, tr); } catch {} res.writeHead(200); res.end('ok'); }); return; }
    if (req.method === 'POST' && u.pathname === '/send') {
      let name = safeName(u.searchParams.get('name')); let dest = path.join(dir, name); const ext = path.extname(name), base = name.slice(0, name.length - ext.length); for (let i = 1; fs.existsSync(dest) && i < 500; i++) dest = path.join(dir, base + ' (' + i + ')' + ext);
      let n = 0; const ws = fs.createWriteStream(dest);
      req.on('data', (d) => { n += d.length; if (n > MAX) { req.destroy(); ws.destroy(); try { fs.unlinkSync(dest); } catch {} } });
      req.pipe(ws); ws.on('finish', () => { try { onFile(dest, tr); } catch {} res.writeHead(200); res.end('ok'); }); ws.on('error', () => { res.writeHead(500); res.end(); }); return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((resolve) => {
    srv.on('error', (e) => { log('portal err', e.message); resolve(null); });
    srv.listen(port, '0.0.0.0', () => resolve({ pin, key, outDir, host: os.hostname(), port, url: 'http://' + lanIp() + ':' + port, addOutbox: (f) => { const n = safeName(path.basename(f)); fs.copyFileSync(f, path.join(outDir, n)); return n; }, stop: () => { try { srv.close(); } catch {} } }));
  });
}
module.exports = { start, safeName, lanIp };
