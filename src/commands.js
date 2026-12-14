'use strict';
// Norwegian command parser + executor. Platform actions are injected so it can be tested anywhere.

const APPS = {
  chrome: 'chrome', krom: 'chrome', 'google chrome': 'chrome',
  edge: 'msedge', microsoft: 'msedge',
  firefox: 'firefox',
  notatblokk: 'notepad', notepad: 'notepad',
  kalkulator: 'calc', kalkulatoren: 'calc', calculator: 'calc',
  utforsker: 'explorer', filutforsker: 'explorer', filer: 'explorer', explorer: 'explorer',
  innstillinger: 'ms-settings:', settings: 'ms-settings:',
  oppgavebehandling: 'taskmgr', 'task manager': 'taskmgr',
  terminal: 'wt', powershell: 'powershell', cmd: 'cmd',
  paint: 'mspaint', 'klippeverktøy': 'snippingtool', 'snipping tool': 'snippingtool',
  spotify: 'spotify', discord: 'discord', steam: 'steam', code: 'code', 'vs code': 'code', vscode: 'code',
  'minecraft': 'minecraft-launcher:', 'epic games': 'com.epicgames.launcher:', obs: 'obs64', 'task view': 'explorer',
  roblox: 'roblox', 'roblox studio': 'roblox-studio',
  word: 'winword', excel: 'excel', powerpoint: 'powerpnt',
  teams: 'msteams:', onenote: 'onenote:', whatsapp: 'whatsapp:', zoom: 'zoommtg:',
  kamera: 'microsoft.windows.camera:', klokke: 'ms-clock:',
};

const SITES = {
  youtube: 'https://www.youtube.com', google: 'https://www.google.com', gmail: 'https://mail.google.com',
  github: 'https://github.com', tiktok: 'https://www.tiktok.com', reddit: 'https://www.reddit.com',
  vg: 'https://www.vg.no', nrk: 'https://www.nrk.no', finn: 'https://www.finn.no', chatgpt: 'https://chatgpt.com',
  instagram: 'https://www.instagram.com', twitch: 'https://www.twitch.tv', netflix: 'https://www.netflix.com',
  wikipedia: 'https://no.wikipedia.org', kart: 'https://maps.google.com', maps: 'https://maps.google.com',
  classroom: 'https://classroom.google.com', 'google classroom': 'https://classroom.google.com', fronter: 'https://fronter.com',
  yr: 'https://www.yr.no', snapchat: 'https://web.snapchat.com', discord: 'https://discord.com/app',
};

const NUMWORDS = { en:1, ett:1, to:2, tre:3, fire:4, fem:5, seks:6, sju:7, syv:7, åtte:8, ni:9, ti:10,
  femten:15, tjue:20, tyve:20, tretti:30, førti:40, femti:50, seksti:60, nitti:90, hundre:100 };

function num(s) {
  if (s == null) return null;
  s = String(s).trim().toLowerCase();
  if (/^\d+([.,]\d+)?$/.test(s)) return parseFloat(s.replace(',', '.'));
  if (s in NUMWORDS) return NUMWORDS[s];
  return null;
}

// "5 min", "1 time og 30 minutter", "90 sekunder", "en halvtime", "1t 30m"
function parseDuration(text) {
  let t = text.toLowerCase();
  let ms = 0, found = false;
  if (/halvtime/.test(t)) { ms += 30 * 60000; found = true; }
  const re = /(\d+(?:[.,]\d+)?|\b(?:en|ett|to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|femten|tjue|tyve|tretti|førti|femti|seksti|nitti)\b)\s*(sekunder|sekund|sek|s\b|minutter|minutt|min|m\b|timer|time|t\b|h\b)/g;
  let m;
  while ((m = re.exec(t))) {
    const n = num(m[1]); if (n == null) continue;
    const u = m[2];
    if (u.startsWith('s')) ms += n * 1000;
    else if (u.startsWith('m')) ms += n * 60000;
    else ms += n * 3600000;
    found = true;
  }
  return found && ms > 0 && ms <= 24 * 3600e3 ? Math.round(ms) : null;   // >24 h would overflow setTimeout (fires instantly); 0 is meaningless
}

function fmtDur(ms) {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = [];
  if (h) p.push(h + (h === 1 ? ' time' : ' timer'));
  if (m) p.push(m + (m === 1 ? ' minutt' : ' minutter'));
  if (sec && !h) p.push(sec + ' sekunder');
  return p.join(' og ') || '0 sekunder';
}

/**
 * parse(text) -> intent object or null. Pure function.
 */
const ZONES = { oslo: 'Europe/Oslo', bergen: 'Europe/Oslo', trondheim: 'Europe/Oslo', stavanger: 'Europe/Oslo', london: 'Europe/London', paris: 'Europe/Paris', berlin: 'Europe/Berlin', madrid: 'Europe/Madrid', roma: 'Europe/Rome', stockholm: 'Europe/Stockholm', københavn: 'Europe/Copenhagen', helsinki: 'Europe/Helsinki', amsterdam: 'Europe/Amsterdam', wien: 'Europe/Vienna', zürich: 'Europe/Zurich', 'new york': 'America/New_York', 'los angeles': 'America/Los_Angeles', chicago: 'America/Chicago', toronto: 'America/Toronto', miami: 'America/New_York', tokyo: 'Asia/Tokyo', seoul: 'Asia/Seoul', sydney: 'Australia/Sydney', dubai: 'Asia/Dubai', singapore: 'Asia/Singapore', 'hong kong': 'Asia/Hong_Kong', bangkok: 'Asia/Bangkok', istanbul: 'Europe/Istanbul', reykjavik: 'Atlantic/Reykjavik' };
// Countdown to a date: "hvor mange dager til jul", "nedtelling til 17. mai".
const MONS = { jan: 0, januar: 0, feb: 1, februar: 1, mar: 2, mars: 2, apr: 3, april: 3, mai: 4, jun: 5, juni: 5, jul: 6, juli: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, nov: 10, november: 10, des: 11, desember: 11 };
const NAMED_DAYS = { jul: [11, 24, 'julaften'], julaften: [11, 24, 'julaften'], nyttår: [0, 1, 'nyttår'], nyttårsaften: [11, 31, 'nyttårsaften'], halloween: [9, 31, 'halloween'] };
function dateTarget(day, mon, yr, now) { let d = yr ? new Date(yr, mon, day) : new Date(now.getFullYear(), mon, day); if (!yr && d <= now) d = new Date(now.getFullYear() + 1, mon, day); return d; }
function parseCountdown(t, now) {
  const m = /^(?:hvor mange dager (?:er det |gjenstår det |er igjen )?til|hvor lenge (?:er det )?(?:igjen )?til|nedtelling til|dager til)\s+(.+?)$/.exec(t);
  if (!m) return null;
  const w = m[1].trim(); now = now || new Date();
  let d = null, name = w;
  if (NAMED_DAYS[w]) { const n = NAMED_DAYS[w]; d = dateTarget(n[1], n[0], 0, now); name = n[2]; }
  else { const g = /^(\d{1,2})\.?\s*([a-zæøå]+)\.?\s*(\d{4})?$/.exec(w); if (g && MONS[g[2]] != null) { d = dateTarget(+g[1], MONS[g[2]], g[3] ? +g[3] : 0, now); name = g[1] + '. ' + g[2] + (g[3] ? ' ' + g[3] : ''); } }
  if (!d) return null;
  return { type: 'countdown', at: d.getTime(), name };
}
function fmtClock(ms) { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), q = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(q).padStart(2, '0'); }
// Absolute-time reminders: "minn meg på å ringe mormor kl 18:30", "i morgen kl 8 minn meg på lekser". Returns a timer intent or null.
function parseClock(t, now = new Date()) {
  if (!/^(minn meg|påminn meg|påminnelse|vekk meg|i morgen .*minn meg|i dag .*minn meg)/.test(t)) return null;
  const m = /(?:^|\s)(i morgen\s+|i dag\s+)?kl\.?\s*(\d{1,2})(?:[:.](\d{2}))?(?=\s|$)/.exec(t); if (!m) return null;
  const h = +m[2], mi = m[3] ? +m[3] : 0; if (h > 23 || mi > 59) return null;
  let target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi, 0, 0);
  if (/i morgen/.test(m[1] || '') || target <= now) target = new Date(target.getTime() + 86400000 * (target <= now || /i morgen/.test(m[1] || '') ? 1 : 0));
  if (/i morgen/.test(m[1] || '') && target <= now) return null;
  const label = t.replace(m[0], ' ').replace(/^(i morgen|i dag)\s+/, '').replace(/^(minn meg|påminn meg|påminnelse|vekk meg)\s*(på|om)?\s*/, '').replace(/\s+/g, ' ').trim() || 'påminnelse';
  const ms = target - now; if (ms < 1000 || ms > 48 * 3600e3) return null;
  return { type: 'timer', ms, label: label.replace(/^å /, '') };
}
function parse(input, now) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const t = raw.toLowerCase().replace(/[.!?]+$/, '').trim();
  let m;

  if (/^(?:åpne |vis |start )?(?:fullskjerm|full skjerm|låseskjerm|lockscreen|musikkvisning|klokkevisning)(?: visning)?$/.test(t)) return { type: 'full' };
  if (/^(?:åpne |start |slå på )?(?:portal|iphone[- ]?portal|send fra iphone)$/.test(t)) return { type: 'portal' };
  // --- volume ---
  { const av = require('./appvol').parseAppVol(t); if (av) return { type: 'appvolume', app: av.app, value: av.value }; }
  { const dm = t.match(/^(?:demp|slå av lyden (?:på|til|for|i)) ([a-zæøå0-9 ]+)$/); if (dm && !/^(volum|lyd)( |$)/.test(dm[1])) return { type: 'appmute', app: dm[1].trim(), mute: true }; }
  { const um = t.match(/^(?:slå på lyden (?:på|til|for|i)) ([a-zæøå0-9 ]+)$/); if (um) return { type: 'appmute', app: um[1].trim(), mute: false }; }
  if (/^(demp|mute|slå av lyd(en)?|skru av lyd(en)?|lyd av)$/.test(t)) return { type: 'volume', op: 'mute' };
  if (/^(slå på lyd(en)?|skru på lyd(en)?|unmute|lyd på)$/.test(t)) return { type: 'volume', op: 'unmute' };
  if ((m = t.match(/^(?:sett |skru |still )?(?:volum(?:et)?|lyd(?:en)?)(?: til| på)? (\d{1,3}) ?(?:%|prosent)?$/)) ||
      (m = t.match(/^(?:sett |skru |still )?(?:volum(?:et)?|lyd(?:en)?) (\d{1,3}) ?(?:%|prosent)?$/)))
    return { type: 'volume', op: 'set', value: Math.max(0, Math.min(100, +m[1])) };
  if ((m = t.match(/^(?:skru |sett )?(?:volum(?:et)?|lyd(?:en)?)? ?(opp|ned)(?: med)?(?: (\d{1,3}))?/)) && /volum|lyd|skru/.test(t))
    return { type: 'volume', op: m[1] === 'opp' ? 'up' : 'down', value: m[2] ? +m[2] : 10 };
  if ((m = t.match(/^skru (?:det |den )?(opp|ned)$/))) return { type: 'volume', op: m[1] === 'opp' ? 'up' : 'down', value: 10 };
  if (/^(høyere|mer lyd)$/.test(t)) return { type: 'volume', op: 'up', value: 10 };
  if (/^(lavere|mindre lyd)$/.test(t)) return { type: 'volume', op: 'down', value: 10 };
  if ((m = t.match(/^(?:lysstyrke|skjermlys|brightness)(?: (?:til )?(\d{1,3}))?$/))) return m[1] != null ? { type: 'bright', op: 'set', value: Math.min(100, +m[1]) } : { type: 'bright', op: 'get' };
  if ((m = t.match(/^(?:lysstyrke|skjermlys) (opp|ned)(?: med)?(?: (\d{1,2}))?$/))) return { type: 'bright', op: m[1] === 'opp' ? 'up' : 'down', value: m[2] ? +m[2] : 10 };

  // --- timer / reminder ---
  { const cl = parseClock(t, now); if (cl) return cl; }
  if ((m = t.match(/^(?:sett |start |lag )?(?:en |et )?(?:timer|nedtelling|alarm)(?: på| for| til)?\s+(.+)$/))) {
    const d = parseDuration(m[1]);
    if (d) return { type: 'timer', ms: d, label: '' };
    const bare = /^(\d{1,3})$/.exec(m[1].trim());
    if (bare && +bare[1] >= 1 && +bare[1] <= 240) return { type: 'timer', ms: +bare[1] * 60000, label: '' };
  }
  if ((m = t.match(/^(?:minn meg på|påminn meg om|minn meg om|påminnelse om|påminnelse)\s+(.+?)\s+om\s+(.+)$/))) {
    const d = parseDuration(m[2]); if (d) return { type: 'timer', ms: d, label: m[1].replace(/^å /, '') };
  }
  if ((m = t.match(/^(?:minn meg på|påminn meg om|minn meg om|påminnelse)\s+om\s+(.+?)\s+(?:om|at|å)\s+(.+)$/))) {
    const d = parseDuration(m[1]); if (d) return { type: 'timer', ms: d, label: m[2] };
  }
  if ((m = t.match(/^(?:minn meg på|påminn meg om|minn meg om)\s+(.+)$/))) {
    // "minn meg på å drikke vann om 10 min"
    const mm = m[1].match(/^(.+?)\s+om\s+(.+)$/);
    if (mm) { const d = parseDuration(mm[2]); if (d) return { type: 'timer', ms: d, label: mm[1].replace(/^å /, '') }; }
  }
  { const m = /^(?:avbryt|stopp|slett)(?: (?:timeren|timer|påminnelsen|påminnelse))?(?: (?:om|for|på)) (.+)$/.exec(t); if (m) return { type: 'timer-cancel', label: m[1].replace(/^å /, '') }; }
  if (/^(avbryt|stopp|slett) (alle )?(timere|timeren|timer|påminnelser)$/.test(t)) return { type: 'timer-cancel' };
  // --- stopwatch ---
  if (/^(?:start|sett i gang)(?: en)? stoppeklokke[na]?$/.test(t)) return { type: 'sw-start' };
  if (/^(?:stopp|avslutt|pause)(?: en)? stoppeklokke[na]?$/.test(t)) return { type: 'sw-stop' };
  if (/^stoppeklokke[na]?$/.test(t) || /^(?:hva står|hvor mye er) stoppeklokke[na]? på$/.test(t)) return { type: 'sw-status' };

  // --- focus session: "fokus", "fokus 45 min", "start fokus i 20 minutter" ---
  if ((m = t.match(/^(?:start |sett |ta )?(?:en |et )?fokus(?:økt| ?økt)?(?:\s+(?:i|på|for)\s+|\s+)(.+)$/))) { const d = parseDuration(m[1]); if (d) return { type: 'timer', ms: d, label: 'Fokus' }; }
  if (/^(?:start |sett |ta )?(?:en |et )?fokus(?:økt)?$/.test(t)) return { type: 'timer', ms: 25 * 60000, label: 'Fokus' };
  if (/^(?:avbryt|stopp|slutt) fokus(?:økt)?$/.test(t)) return { type: 'timer-cancel', label: 'Fokus' };
  if (/^(vis|hvilke|list) .*(timere|timer|påminnelser)/.test(t) || /^timere$/.test(t)) return { type: 'timer-list' };

  { const cd = parseCountdown(t, now); if (cd) return cd; }

  // --- pick for me / random number ---
  if ((m = t.match(/^velg(?: for meg)?(?: mellom)?\s+(.+)$/))) {
    const parts = m[1].split(/,|\s+eller\s+|\s+og\s+/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) return { type: 'pick', options: parts.slice(0, 8) };
  }
  if ((m = t.match(/^(?:tilfeldig tall|random tall|gi meg et tall)(?: mellom (\d+) og (\d+))?$/))) { const a = m[1] != null ? +m[1] : 1, b = m[2] != null ? +m[2] : 100; if (a < b && b - a <= 1e9) return { type: 'rand', min: a, max: b }; }

  // --- coin / dice ---
  if (/^(?:kast|trill)(?: en)? mynt$/.test(t) || /^mynt eller krone$/.test(t)) return { type: 'coin' };
  if ((m = t.match(/^(?:kast|trill)?\s*(?:en|ett|to|tre|fire|fem|seks)?\s*terning(?:er)?$/)) && /terning/.test(t)) { const nw = { en: 1, ett: 1, to: 2, tre: 3, fire: 4, fem: 5, seks: 6 }; const w = (t.match(/\b(en|ett|to|tre|fire|fem|seks)\b/) || [])[1]; return { type: 'dice', n: w ? nw[w] : 1 }; }

  // --- world clock ---
  if ((m = t.match(/^(?:hva er |hvor mye er )?klokk[ea]n? i ([a-zæøå ]+)$/))) { const z = ZONES[m[1].trim()]; if (z) return { type: 'timein', zone: z, city: m[1].trim() }; }

  if (/^(?:vis )?kalender(?:en)?$/.test(t)) return { type: 'calendar' };

  // --- now playing ---
  if (/^(?:hva (?:spilles|spiller du|er det som spilles)|hvilken (?:sang|låt)(?: spilles| er dette| er på)?)/.test(t)) return { type: 'nowplaying' };
  if (/^(?:sangtekst(?:en)?|vis sangteksten|lyrics)(?: til (?:låta|låten|sangen))?$/.test(t)) return { type: 'lyrics-show' };
  if (/^(?:bland|shuffle)(?: (?:sanger|sangene|låter|låtene|musikken))?$/.test(t)) return { type: 'media-toggle-mode', mode: 'shuffle' };
  if (/^(?:gjenta|repeat)(?: (?:sangen|låta|låten|sangene|låtene|musikken))?$/.test(t)) return { type: 'media-toggle-mode', mode: 'repeat' };
  if (/^(?:neste|hopp over)(?: (?:låt|låta|låten|sang|sangen))?$/.test(t)) return { type: 'media', cmd: 'next' };
  if (/^forrige(?: (?:låt|låta|låten|sang|sangen))?$/.test(t)) return { type: 'media', cmd: 'prev' };
  if (/^(?:pause|paus)(?: (?:musikk|musikken|låta|låten|sangen))?$/.test(t)) return { type: 'media', cmd: 'toggle' };
  if (/^(?:fortsett|spill (?:videre|igjen|av)|sett i gang)(?: (?:musikk|musikken|låta|låten|sangen))?$/.test(t)) return { type: 'media', cmd: 'toggle' };

  // --- time/date ---
  if (/^(hva er )?(klokka|klokken|tiden|klokkeslett|klokkeslettet)( nå)?$/.test(t) || /hva er klokka|hvor mye er klokka/.test(t)) return { type: 'time' };
  if (/^(hvilken dag|hva er datoen|dato|hvilken dato|hva er det for dag|hva er dagen i dag|hvilken dag er det i dag)/.test(t) || /^(hva|hvilken) dag er det/.test(t)) return { type: 'date' };

  // --- find files ---
  if ((m = t.match(/^(?:finn|søk etter|let etter|hvor er)(?: filen| filer| fil| mappen| mappe)?(?: som heter| med navn| som inneholder)?\s+(.+?)(?: på pc(?:-?en)?(?: min)?)?$/)) &&
      /(fil|mappe|dokument|bilde|pdf|\.\w{2,4}$)/.test(t) )
    return { type: 'find-file', query: m[1].replace(/^(filen|filer|fil|mappen|mappe)\s+/, '') };
  if ((m = t.match(/^finn (?:filen |filer |fila )?(.+)$/)) && !/^finn (på|ut)\b/.test(t)) return { type: 'find-file', query: m[1] };

  // --- web search ---
  if ((m = t.match(/^(?:søk|google|søk på google|søk på nettet) (?:etter |på |opp )?(.+)$/))) return { type: 'search', query: m[1] };
  if ((m = t.match(/^(?:søk opp|slå opp) (.+)$/))) return { type: 'search', query: m[1] };
  if ((m = t.match(/^(?:søk på|finn på) youtube(?: etter)? (.+)$/))) return { type: 'url', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(m[1]), label: 'YouTube: ' + m[1] };

  // --- open ---
  if ((m = t.match(/^(?:åpne|åpen|start|kjør|gå til|gå på|åpne opp|vis meg|ta meg til|open)\s+(.+)$/))) {
    let target = m[1].replace(/^(nettsiden|siden|appen|programmet|program|app)\s+/, '').trim();
    const urlm = target.match(/^((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)$/);
    if (urlm) return { type: 'url', url: /^https?:/.test(urlm[1]) ? urlm[1] : 'https://' + urlm[1], label: urlm[1] };
    if (SITES[target] && !(target in APPS && /^(åpne|start|kjør) /.test(t) && ['discord','spotify'].includes(target)))
      return { type: 'url', url: SITES[target], label: target };
    if (APPS[target]) return { type: 'app', app: APPS[target], label: target };
    if (SITES[target]) return { type: 'url', url: SITES[target], label: target };
    return { type: 'app-guess', name: target };
  }
  if ((m = t.match(/^(?:lås|lås pc(?:-?en)?|lås skjermen)$/))) return { type: 'lock' };
  if (/^(ta( et| en)? (skjermbilde|skjermdump)|skjermbilde|skjermdump)$/.test(t)) return { type: 'screenshot' };

  // --- math ---
  const mathExpr = t.replace(/,/g, '.').replace(/\bganger\b|×/g, '*').replace(/\bdelt på\b|÷/g, '/').replace(/\bpluss\b/g, '+').replace(/\bminus\b/g, '-').replace(/^hva er |^regn ut |^= ?/g, '').replace(/\s+/g, '');
  { const pc = mathExpr.match(/^([\d.]+)%av([\d.]+)$/); if (pc) return { type: 'math', expr: pc[1] + '/100*' + pc[2] }; }
  { const sq = mathExpr.match(/^kvadratrotaav([\d.]+)$/); if (sq) return { type: 'math', expr: '(' + sq[1] + ')**0.5' }; }
  if (/^[\d+\-*/().%^]+$/.test(mathExpr) && /\d\s*[+\-*/%^]\s*[\d(]/.test(mathExpr)) return { type: 'math', expr: mathExpr.replace(/\^/g, '**') };

  // --- fast local small talk (no AI round trip) ---
  if (/^(hei|hallo|yo|halla|heisann|hey|hi|god morgen|god kveld|god dag)( notch)?$/.test(t)) return { type: 'greet', g: 'hei' };
  if (/^(takk|tusen takk|mange takk|thanks|thank you)( notch)?$/.test(t)) return { type: 'greet', g: 'takk' };
  if (/^god natt( notch)?$/.test(t)) return { type: 'greet', g: 'natt' };

  return { type: 'ask', text: raw };
}

function safeMath(expr) {
  if (!/^[\d+\-*/().%\s*]+$/.test(expr)) return null;
  try { const v = Function('"use strict";return (' + expr + ')')(); return Number.isFinite(v) ? v : null; } catch { return null; }
}

/**
 * execute(intent, platform, state) -> Promise<{ok, text}>
 * platform: { openApp(name), openUrl(url), volume(op,value), find(query), lock(), notify(title,body), now(), ask(text), guessApp(name) }
 */
async function execute(intent, P, state) {
  state = state || { timers: [] };
  switch (intent.type) {
    case 'portal': { const r = P.portal && await P.portal(); return r ? { ok: true, text: 'Portal er på. Skann QR-koden i vinduet som åpnet seg med iPhone-kameraet. Der står hele oppskriften (hjemskjerm-app og Del-meny).' } : { ok: false, text: 'Kunne ikke starte Portal (port opptatt?).' }; }
    case 'full': { P.openFull && P.openFull(); return { ok: true, text: 'Åpner fullskjerm. Trykk Esc for å lukke.' }; }
    case 'appmute': {
      const r = P.appMute ? await P.appMute(intent.app, intent.mute) : 'err';
      if (/^ok/.test(r)) return { ok: true, text: intent.mute ? `Demper ${intent.app}.` : `Lyd på for ${intent.app}.` };
      if (r === 'none') return { ok: true, text: `Fant ikke ${intent.app} blant appene som spiller lyd akkurat nå. Start lyden først.` };
      return { ok: true, text: 'Klarte ikke å endre lyden til den appen.' };
    }
    case 'appvolume': {
      const r = P.appVolume ? await P.appVolume(intent.app, intent.value) : 'err';
      if (/^ok/.test(r)) return { ok: true, text: `${intent.app} satt til ${intent.value}%.` };
      if (r === 'none') return { ok: true, text: `Fant ikke ${intent.app} blant appene som spiller lyd akkurat nå. Start lyden først.` };
      return { ok: true, text: 'Klarte ikke å endre volumet til den appen.' };
    }
    case 'volume': {
      await P.volume(intent.op, intent.value);
      const text = { mute: 'Demper lyden.', unmute: 'Lyd på.', set: `Volum satt til ${intent.value}%.`, up: `Skrur opp volumet.`, down: `Skrur ned volumet.` }[intent.op];
      return { ok: true, text, card: { kind: 'volume', op: intent.op, value: intent.value } };
    }
    case 'timer': {
      const id = Date.now() + Math.random();
      const label = intent.label || 'Timer';
      const due = P.now() + intent.ms;
      const handle = P.setTimer(() => {
        state.timers = state.timers.filter(x => x.id !== id);
        P.notify(label === 'Timer' ? 'Timeren er ferdig' : label === 'Fokus' ? 'Fokusøkten er over' : 'Påminnelse', label === 'Fokus' ? 'Bra jobba! Ta en pause.' : label === 'Timer' ? fmtDur(intent.ms) + ' er gått.' : label);
      }, intent.ms);
      state.timers.push({ id, label, due, handle });
      const txt = intent.label === 'Fokus' ? `Fokusøkt i gang: ${fmtDur(intent.ms)}. Jeg sier ifra når tiden er ute.` : intent.label ? `Greit, jeg minner deg på «${intent.label}» om ${fmtDur(intent.ms)}.` : `Timer satt: ${fmtDur(intent.ms)}.`;
      return { ok: true, text: txt, card: { kind: 'timer', ms: intent.ms, label: intent.label || '' } };
    }
    case 'timer-cancel': {
      const hit = intent.id !== undefined ? state.timers.filter(x => x.id === intent.id) : intent.label ? (() => { const want = intent.label.toLowerCase(); const exact = state.timers.filter(x => String(x.label).toLowerCase() === want); if (exact.length) return exact; return state.timers.filter(x => { const l = String(x.label).toLowerCase(); return l.includes(want) || want.includes(l); }); })() : state.timers;
      if (!hit.length && intent.id !== undefined) return { ok: false, text: 'Timeren er ikke lenger aktiv.' };
      if (!hit.length) return { ok: true, text: intent.label === 'Fokus' ? 'Ingen aktiv fokusøkt.' : intent.label ? `Fant ingen aktiv timer for «${intent.label}».` : 'Ingen aktive timere.' };
      hit.forEach(x => P.clearTimer(x.handle)); state.timers = state.timers.filter(x => !hit.includes(x));
      return { ok: true, text: intent.label === 'Fokus' ? 'Fokusøkten er avbrutt.' : intent.label ? `Avbrøt «${hit[0].label}».` : `Avbrøt ${hit.length} timer${hit.length === 1 ? '' : 'e'}.` };
    }
    case 'timer-list': {
      if (!state.timers.length) return { ok: true, text: 'Ingen aktive timere.' };
      return { ok: true, text: state.timers.map(x => `• ${x.label}: ${fmtDur(Math.max(0, x.due - P.now()))} igjen`).join('\n') };
    }
    case 'sw-start': {
      if (state.stopwatch) return { ok: true, text: 'Stoppeklokken kjører allerede: ' + fmtClock(P.now() - state.stopwatch.start) + '.' };
      state.stopwatch = { start: P.now() };
      return { ok: true, text: 'Stoppeklokken er i gang.', card: { kind: 'big', big: '0:00', small: 'Stoppeklokken kjører' } };
    }
    case 'sw-stop': {
      if (!state.stopwatch) return { ok: true, text: 'Ingen stoppeklokke kjører.' };
      const el = fmtClock(P.now() - state.stopwatch.start); state.stopwatch = null;
      return { ok: true, text: 'Stoppeklokken stoppet på ' + el + '.', card: { kind: 'big', big: el, small: 'Stoppeklokke stoppet' } };
    }
    case 'sw-status': {
      if (!state.stopwatch) return { ok: true, text: 'Ingen stoppeklokke kjører.' };
      const el = fmtClock(P.now() - state.stopwatch.start);
      return { ok: true, text: 'Stoppeklokken er på ' + el + '.', card: { kind: 'big', big: el, small: 'Stoppeklokken kjører' } };
    }
    case 'bright': {
      const fail = { ok: false, text: 'Klarte ikke å endre lysstyrken (virker bare på laptop-skjerm).' };
      if (intent.op === 'get') { const c = await P.brightGet(); return c == null ? fail : { ok: true, text: `Lysstyrken er ${c}%.`, card: { kind: 'bright', value: c } }; }
      let v = intent.value;
      if (intent.op !== 'set') { const c = await P.brightGet(); if (c == null) return fail; v = c + (intent.op === 'up' ? 1 : -1) * (intent.value || 10); }
      const r = await P.brightSet(v);
      return r == null ? fail : { ok: true, text: `Lysstyrke satt til ${r}%.`, card: { kind: 'bright', value: r } };
    }
    case 'pick': { const w = intent.options[Math.floor(Math.random() * intent.options.length)]; return { ok: true, text: `Jeg velger ${w}!`, card: { kind: 'big', big: w, small: 'valgt for deg' } }; }
    case 'rand': { const v = intent.min + Math.floor(Math.random() * (intent.max - intent.min + 1)); return { ok: true, text: `Tallet er ${v}.`, card: { kind: 'big', big: String(v), small: `tilfeldig tall ${intent.min}–${intent.max}` } }; }
    case 'coin': { const s = Math.random() < .5; return { ok: true, text: s ? 'Krone!' : 'Mynt!', card: { kind: 'big', big: s ? 'Krone' : 'Mynt', small: 'Myntkast' } }; }
    case 'dice': {
      const n = Math.max(1, Math.min(6, intent.n || 1));
      const rolls = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
      const sum = rolls.reduce((a, b) => a + b, 0);
      return { ok: true, text: n > 1 ? `Terningene viser ${rolls.join(' + ')} = ${sum}.` : `Terningen viser ${rolls[0]}.`, card: { kind: 'big', big: rolls.join('  '), small: n > 1 ? 'Sum: ' + sum : 'Terning' } };
    }
    case 'timein': {
      const s = new Date(P.now()).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', timeZone: intent.zone });
      const city = intent.city.charAt(0).toUpperCase() + intent.city.slice(1);
      return { ok: true, text: `Klokka i ${city} er ${s}.`, card: { kind: 'big', big: s, small: city } };
    }
    case 'calendar': {
      const d = new Date(P.now());
      const title = d.toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
      return { ok: true, text: title + '.', card: { kind: 'cal', year: d.getFullYear(), month: d.getMonth(), today: d.getDate(), title } };
    }
    case 'media-toggle-mode': {
      const np = (await Promise.resolve(P.nowPlaying ? P.nowPlaying() : null)) || {};
      if (!np.title || np.status === 'none') return { ok: true, text: 'Ingenting spilles akkurat nå.' };
      if (P.mediaCmd) P.mediaCmd(intent.mode);
      if (intent.mode === 'shuffle') return { ok: true, text: np.shuf ? 'Blanding av.' : 'Blanding på.' };
      const next = { 0: 'Gjentar alle låter.', 2: 'Gjentar denne låta.', 1: 'Gjentak av.' };
      return { ok: true, text: next[np.rep] || 'Gjentemodus endret.' };
    }
    case 'lyrics-show': {
      const np = (await Promise.resolve(P.nowPlaying ? P.nowPlaying() : null)) || {};
      if (!np.title || np.status === 'none') return { ok: true, text: 'Ingenting spilles akkurat nå.' };
      return { ok: true, text: '', lyrics: true };
    }
    case 'media': {
      const np = (await Promise.resolve(P.nowPlaying ? P.nowPlaying() : null)) || {};
      if (!np.title || np.status === 'none') return { ok: true, text: 'Ingenting spilles akkurat nå.' };
      if (P.mediaCmd) P.mediaCmd(intent.cmd);
      if (intent.cmd === 'next') return { ok: true, text: 'Neste låt.' };
      if (intent.cmd === 'prev') return { ok: true, text: 'Tilbake til forrige låt.' };
      return np.status === 'Playing'
        ? { ok: true, text: 'Satte «' + np.title + '» på pause.' }
        : { ok: true, text: 'Spiller «' + np.title + '» videre.' };
    }
    case 'nowplaying': {
      const np = (await Promise.resolve(P.nowPlaying ? P.nowPlaying() : null)) || {};
      if (!np.title) return { ok: true, text: 'Ingenting spilles akkurat nå.' };
      const st = np.status === 'Playing' ? 'Spiller nå' : np.status === 'Paused' ? 'Pauset' : 'Sist spilt';
      return { ok: true, text: `${st}: ${np.title}${np.artist ? ' av ' + np.artist : ''}.`, card: { kind: 'np', title: np.title, artist: np.artist || '', status: st, art: np.art || '' } };
    }
    case 'countdown': {
      const days = Math.ceil((intent.at - P.now()) / 86400000);
      const text = days <= 0 ? `Det er ${intent.name} nå!` : days === 1 ? `Én dag igjen til ${intent.name}.` : `${days} dager igjen til ${intent.name}.`;
      return { ok: true, text, card: { kind: 'big', big: days <= 0 ? '🎉' : String(days), small: days <= 0 ? intent.name : 'dager til ' + intent.name } };
    }
    case 'time': {
      const d = new Date(P.now());
      const tt = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }); return { ok: true, text: 'Klokka er ' + tt + '.', card: { kind: 'big', big: tt, small: d.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' }) } };
    }
    case 'date': {
      const d = new Date(P.now());
      const wd = d.toLocaleDateString('nb-NO', { weekday: 'long' });
      return { ok: true, text: 'I dag er det ' + d.toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.', card: { kind: 'big', big: wd.charAt(0).toUpperCase() + wd.slice(1), small: d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) } };
    }
    case 'app': { const r = await P.openApp(intent.app); return r === false ? { ok: false, text: `Fant ikke ${intent.label}.` } : { ok: true, text: `Åpner ${intent.label}.`, card: { kind: 'open', label: intent.label } }; }
    case 'app-guess': {
      const r = await P.guessApp(intent.name);
      if (r === true || (r && r.ok)) return { ok: true, text: `Åpner ${intent.name}.`, card: { kind: 'open', label: intent.name } };
      return { ok: false, text: `Fant ingen app eller nettside som heter «${intent.name}».` };
    }
    case 'url': await P.openUrl(intent.url); return { ok: true, text: `Åpner ${intent.label}.`, card: { kind: 'open', label: intent.label } };
    case 'search': await P.openUrl('https://www.google.com/search?q=' + encodeURIComponent(intent.query)); return { ok: true, text: `Søker etter «${intent.query}».` };
    case 'find-file': {
      const files = await P.find(intent.query);
      if (!files.length) return { ok: false, text: `Fant ingen filer som matcher «${intent.query}».` };
      return { ok: true, text: `Fant ${files.length} treff:`, files: files.slice(0, 6) };
    }
    case 'lock': await P.lock(); return { ok: true, text: 'Låser PC-en.' };
    case 'screenshot': {
      if (!P.screenshot) return { ok: false, text: 'Skjermbilde er ikke tilgjengelig.' };
      const file = await P.screenshot();
      if (!file) return { ok: false, text: 'Fikk ikke tatt skjermbilde.' };
      return { ok: true, text: 'Skjermbilde lagret og kopiert til utklippstavlen.', files: [file] };
    }
    case 'math': {
      const v = safeMath(intent.expr);
      if (v == null) return { ok: false, text: 'Fikk ikke regnet ut det.' };
      const disp = intent.expr.replace(/\*\*/g, '^');
      const s = (+v.toFixed(10)).toLocaleString('nb-NO', { maximumFractionDigits: 10 });
      return { ok: true, text: disp + ' = ' + s, card: { kind: 'big', big: s, small: disp } };
    }
    case 'control': return P.control ? await P.control(intent) : { ok: false, text: 'Skjermstyring er ikke tilgjengelig.' };
    case 'greet': {
      const text = { hei: 'Hei! Hva kan jeg hjelpe deg med?', takk: 'Bare hyggelig!', natt: 'God natt! Sov godt.' }[intent.g] || 'Hei!';
      return { ok: true, text, speak: true };
    }
    case 'say': return { ok: true, text: intent.text, speak: true };
    case 'ask': return await P.ask(intent.text);
  }
  return { ok: false, text: 'Forstod ikke det.' };
}

module.exports = { parseClock, parse, execute, parseDuration, fmtDur, fmtClock, safeMath, parseCountdown, APPS, SITES };
