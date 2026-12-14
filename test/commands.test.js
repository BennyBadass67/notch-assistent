const test = require('node:test'); const assert = require('node:assert');
const { parse, execute, parseDuration } = require('../src/commands');

const cases = [
  ['åpne chrome', { type: 'app', app: 'chrome' }],
  ['Åpne youtube', { type: 'url', url: 'https://www.youtube.com' }],
  ['gå til vg.no', { type: 'url', url: 'https://vg.no' }],
  ['åpne kalkulator', { type: 'app', app: 'calc' }],
  ['åpne roblox studio', { type: 'app', app: 'roblox-studio' }],
  ['åpne teams', { type: 'app', app: 'msteams:' }],
  ['gå til classroom', { type: 'url', url: 'https://classroom.google.com' }],
  ['åpne noe rart', { type: 'app-guess', name: 'noe rart' }],
  ['volum 40', { type: 'volume', op: 'set', value: 40 }],
  ['sett volumet til 25%', { type: 'volume', op: 'set', value: 25 }],
  ['skru opp lyden', { type: 'volume', op: 'up' }],
  ['volum ned', { type: 'volume', op: 'down' }],
  ['skru ned 20', { type: 'volume', op: 'down', value: 20 }],
  ['demp', { type: 'volume', op: 'mute' }],
  ['timer 5 min', { type: 'timer', ms: 300000 }],
  ['sett en timer på 1 time og 30 minutter', { type: 'timer', ms: 5400000 }],
  ['timer 90 sekunder', { type: 'timer', ms: 90000 }],
  ['timer 10', { type: 'timer', ms: 600000 }],
  ['sett en timer på 10', { type: 'timer', ms: 600000 }],
  ['minn meg på å drikke vann om 10 min', { type: 'timer', ms: 600000, label: 'drikke vann' }],
  ['påminn meg om ovnen om 20 minutter', { type: 'timer', ms: 1200000, label: 'ovnen' }],
  ['hva er klokka', { type: 'time' }],
  ['klokkeslett', { type: 'time' }],
  ['hvilken dag er det', { type: 'date' }],
  ['hva er dagen i dag', { type: 'date' }],
  ['søk etter beste gaming-mus', { type: 'search', query: 'beste gaming-mus' }],
  ['google vær i halden', { type: 'search', query: 'vær i halden' }],
  ['finn filen lekser.pdf', { type: 'find-file', query: 'lekser.pdf' }],
  ['finn mappen godot', { type: 'find-file', query: 'godot' }],
  ['hva er 12 ganger 7', { type: 'math', expr: '12*7' }],
  ['5+3*2', { type: 'math', expr: '5+3*2' }],
  ['hva er 20% av 350', { type: 'math', expr: '20/100*350' }],
  ['kvadratrota av 144', { type: 'math', expr: '(144)**0.5' }],
  ['hvorfor er himmelen blå', { type: 'ask' }],
  ['avbryt alle timere', { type: 'timer-cancel' }],
  ['fokus', { type: 'timer', ms: 1500000, label: 'Fokus' }],
  ['fokus 45 min', { type: 'timer', ms: 2700000, label: 'Fokus' }],
  ['start fokusøkt i 20 minutter', { type: 'timer', ms: 1200000, label: 'Fokus' }],
  ['stopp fokus', { type: 'timer-cancel', label: 'Fokus' }],
  ['lysstyrke 50', { type: 'bright', op: 'set', value: 50 }],
  ['lysstyrke', { type: 'bright', op: 'get' }],
  ['skjermlys opp', { type: 'bright', op: 'up', value: 10 }],
  ['lysstyrke ned med 20', { type: 'bright', op: 'down', value: 20 }],
  ['start stoppeklokke', { type: 'sw-start' }],
  ['start stoppeklokken', { type: 'sw-start' }],
  ['stopp stoppeklokken', { type: 'sw-stop' }],
  ['stoppeklokke', { type: 'sw-status' }],
  ['kast mynt', { type: 'coin' }],
  ['mynt eller krone', { type: 'coin' }],
  ['trill terning', { type: 'dice', n: 1 }],
  ['kast to terninger', { type: 'dice', n: 2 }],
  ['klokka i tokyo', { type: 'timein', zone: 'Asia/Tokyo', city: 'tokyo' }],
  ['kalender', { type: 'calendar' }],
  ['vis kalenderen', { type: 'calendar' }],
  ['hva er klokka i new york', { type: 'timein', zone: 'America/New_York' }],
  ['hva spilles', { type: 'nowplaying' }],
  ['hvilken sang er dette', { type: 'nowplaying' }],
  ['velg mellom pizza og taco', { type: 'pick', options: ['pizza', 'taco'] }],
  ['velg pizza, taco eller burger', { type: 'pick', options: ['pizza', 'taco', 'burger'] }],
  ['tilfeldig tall', { type: 'rand', min: 1, max: 100 }],
  ['tilfeldig tall mellom 5 og 10', { type: 'rand', min: 5, max: 10 }],
];
test('pick chooses one of the options', async () => {
  const P = mockP(), st = { timers: [] };
  const r = await execute(parse('velg pizza, taco eller burger'), P, st);
  assert.ok(['pizza', 'taco', 'burger'].includes(r.card.big));
});
test('rand stays in range', async () => {
  const P = mockP(), st = { timers: [] };
  for (let i = 0; i < 20; i++) { const r = await execute(parse('tilfeldig tall mellom 5 og 10'), P, st); const v = +r.card.big; assert.ok(v >= 5 && v <= 10); }
});
test('coin/dice shapes', async () => {
  const P = mockP(), st = { timers: [] };
  const c = await execute(parse('kast mynt'), P, st); assert.match(c.text, /Krone|Mynt/);
  const d = await execute(parse('kast to terninger'), P, st); assert.match(d.text, /=/); assert.ok(d.card.big.split(/\s+/).every(x => +x >= 1 && +x <= 6));
});
test('timein renders a time', async () => {
  const P = mockP(), st = { timers: [] }; P.now = () => new Date(2025, 11, 11, 12, 0).getTime();
  const r = await execute(parse('klokka i tokyo'), P, st); assert.match(r.text, /Klokka i Tokyo er \d{2}:\d{2}/); assert.deepStrictEqual(r.card, { kind: 'big', big: r.card.big, small: 'Tokyo' }); assert.match(r.card.big, /^\d{2}:\d{2}$/);
});
test('media commands control the player and answer honestly', async () => {
  for (const [inp, cmd] of [['neste låt', 'next'], ['hopp over sangen', 'next'], ['forrige låt', 'prev'], ['pause musikken', 'toggle'], ['fortsett', 'toggle'], ['spill videre', 'toggle'], ['spill av', 'toggle'], ['spill av musikken', 'toggle']])
    assert.deepStrictEqual(parse(inp), { type: 'media', cmd }, inp);
  const P = mockP(), st = { timers: [] }; const sent = [];
  P.mediaCmd = (c) => sent.push(c);
  P.nowPlaying = () => ({ title: 'Hjem', artist: 'Test', status: 'Playing' });
  let r = await execute(parse('pause'), P, st); assert.match(r.text, /pause/); assert.deepStrictEqual(sent, ['toggle']);
  r = await execute(parse('neste låt'), P, st); assert.strictEqual(r.text, 'Neste låt.');
  P.nowPlaying = () => ({});
  r = await execute(parse('neste låt'), P, st); assert.match(r.text, /Ingenting spilles/);
});
test('lyrics command shows the lyrics view only when music is playing', async () => {
  assert.deepStrictEqual(parse('sangtekst'), { type: 'lyrics-show' });
  assert.deepStrictEqual(parse('vis sangteksten'), { type: 'lyrics-show' });
  const P = mockP(), st = { timers: [] };
  P.nowPlaying = () => ({ title: 'Hjem', artist: 'Test', status: 'Playing' });
  let r = await execute(parse('sangtekst'), P, st); assert.deepStrictEqual(r, { ok: true, text: '', lyrics: true });
  P.nowPlaying = () => ({});
  r = await execute(parse('sangtekst'), P, st); assert.match(r.text, /Ingenting spilles/);
  assert.ok(!r.lyrics);
});
test('nowplaying', async () => {
  const P = mockP(), st = { timers: [] };
  P.nowPlaying = () => ({ title: 'Blinding Lights', artist: 'The Weeknd', status: 'Playing', art: 'QUJD' });
  let r = await execute(parse('hva spilles'), P, st); assert.match(r.text, /Spiller nå: Blinding Lights av The Weeknd/);
  assert.deepStrictEqual(r.card, { kind: 'np', title: 'Blinding Lights', artist: 'The Weeknd', status: 'Spiller nå', art: 'QUJD' });
  P.nowPlaying = () => ({});
  r = await execute(parse('hva spilles'), P, st); assert.match(r.text, /Ingenting spilles/);
});
test('stopwatch start/status/stop', async () => {
  const P = mockP(), st = { timers: [] }; let now = 100000; P.now = () => now;
  let r = await execute(parse('start stoppeklokke'), P, st); assert.match(r.text, /i gang/); assert.ok(st.stopwatch);
  r = await execute(parse('start stoppeklokke'), P, st); assert.match(r.text, /allerede/);
  now += 65000;
  r = await execute(parse('stoppeklokke'), P, st); assert.match(r.text, /1:05/); assert.deepStrictEqual(r.card.big, '1:05');
  r = await execute(parse('stopp stoppeklokken'), P, st); assert.match(r.text, /1:05/); assert.strictEqual(st.stopwatch, null);
  r = await execute(parse('stopp stoppeklokken'), P, st); assert.match(r.text, /Ingen stoppeklokke/);
});
const NOW_CD = new Date(2025, 11, 11, 12, 0, 0);
for (const [inp, exp] of [
  ['hvor mange dager til jul', { type: 'countdown', name: 'julaften', at: new Date(2025, 11, 24).getTime() }],
  ['nedtelling til 17. mai', { type: 'countdown', name: '17. mai', at: new Date(2026, 4, 17).getTime() }],
  ['hvor lenge igjen til nyttår', { type: 'countdown', name: 'nyttår', at: new Date(2026, 0, 1).getTime() }],
  ['hvor mange dager til 24. desember 2026', { type: 'countdown', at: new Date(2026, 11, 24).getTime() }],
]) test('parse: ' + inp, () => {
  const r = parse(inp, NOW_CD); assert.ok(r, 'null');
  for (const k of Object.keys(exp)) assert.deepStrictEqual(r[k], exp[k], `${k} of ${JSON.stringify(r)}`);
});
test('countdown execute says days left', async () => {
  const P = mockP(); P.now = () => NOW_CD.getTime();
  const r = await execute(parse('hvor mange dager til jul', NOW_CD), P, { timers: [] });
  assert.match(r.text, /13 dager igjen til julaften/); assert.deepStrictEqual(r.card.big, '13');
});
test('focus timer cancel only hits Fokus timers', async () => {
  const P = mockP(), st = { timers: [] };
  await execute(parse('fokus'), P, st);
  await execute(parse('timer 5 min'), P, st);
  assert.strictEqual(st.timers.length, 2);
  const r = await execute(parse('stopp fokus'), P, st);
  assert.match(r.text, /Fokusøkten er avbrutt/); assert.strictEqual(st.timers.length, 1); assert.strictEqual(st.timers[0].label, 'Timer');
});
test('focus timer completion says Bra jobba', async () => {
  const P = mockP(), st = { timers: [] };
  await execute(parse('fokus'), P, st);
  P.fire(); assert.deepStrictEqual(P.calls[0], ['notify', 'Fokusøkten er over', 'Bra jobba! Ta en pause.']);
});
for (const [inp, exp] of cases) test('parse: ' + inp, () => {
  const r = parse(inp); assert.ok(r, 'null');
  for (const k of Object.keys(exp)) assert.deepStrictEqual(r[k], exp[k], `${k} of ${JSON.stringify(r)}`);
});
test('duration', () => { assert.strictEqual(parseDuration('en halvtime'), 1800000); assert.strictEqual(parseDuration('to timer'), 7200000); });

function mockP() {
  const calls = []; let timers = [];
  return { calls,
    openApp: async n => calls.push(['app', n]), openUrl: async u => calls.push(['url', u]), volume: async (o, v) => calls.push(['vol', o, v]),
    find: async q => ['C:\\a\\' + q], lock: async () => calls.push(['lock']), notify: (t, b) => calls.push(['notify', t, b]),
    brightGet: async () => 60, brightSet: async v => { calls.push(['bright', v]); return Math.max(0, Math.min(100, Math.round(v))); },
    now: () => 0, setTimer: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimer: () => {},
    ask: async t => ({ ok: true, text: 'svar:' + t }), guessApp: async n => n === 'ok', fire: () => timers.forEach(t => t[0]()) };
}
test('execute timer fires notify', async () => {
  const P = mockP(), st = { timers: [] };
  const r = await execute(parse('minn meg på å drikke vann om 10 min'), P, st);
  assert.match(r.text, /drikke vann/); assert.strictEqual(st.timers.length, 1);
  P.fire(); assert.deepStrictEqual(P.calls[0], ['notify', 'Påminnelse', 'drikke vann']); assert.strictEqual(st.timers.length, 0);
});
test('execute bright set/up/down', async () => {
  const P = mockP(), st = { timers: [] };
  let r = await execute(parse('lysstyrke 50'), P, st); assert.deepStrictEqual(P.calls.pop(), ['bright', 50]); assert.match(r.text, /50%/); assert.deepStrictEqual(r.card, { kind: 'bright', value: 50 });
  r = await execute(parse('lysstyrke opp'), P, st); assert.deepStrictEqual(P.calls.pop(), ['bright', 70]);
  r = await execute(parse('lysstyrke ned med 20'), P, st); assert.deepStrictEqual(P.calls.pop(), ['bright', 40]);
  r = await execute(parse('lysstyrke'), P, st); assert.match(r.text, /60%/);
});
test('execute volume/app/url/math/find', async () => {
  const P = mockP(), st = { timers: [] };
  await execute(parse('volum 30'), P, st); assert.deepStrictEqual(P.calls.pop(), ['vol', 'set', 30]);
  await execute(parse('åpne spotify'), P, st); assert.deepStrictEqual(P.calls.pop(), ['app', 'spotify']);
  await execute(parse('åpne github'), P, st); assert.deepStrictEqual(P.calls.pop(), ['url', 'https://github.com']);
  assert.match((await execute(parse('12 ganger 7'), P, st)).text, /84/);
  assert.strictEqual((await execute(parse('finn filen x.txt'), P, st)).files.length, 1);
  assert.strictEqual((await execute(parse('åpne ukjent'), P, st)).ok, false);
});
test('math percent-of, sqrt and nb formatting', async () => {
  const P = mockP(), st = { timers: [] };
  const pc = await execute(parse('hva er 20% av 350'), P, st); assert.equal(pc.card.big, '70');
  const sq = await execute(parse('kvadratrota av 144'), P, st); assert.equal(sq.card.big, '12');
  const dc = await execute(parse('regn ut 1/4'), P, st); assert.equal(dc.card.big, '0,25');
});
test('calendar card shape', async () => {
  const P = mockP(), st = { timers: [] }; P.now = () => new Date(2025, 11, 11, 12, 0).getTime();
  const r = await execute(parse('kalender'), P, st);
  assert.equal(r.card.kind, 'cal'); assert.equal(r.card.month, 11); assert.equal(r.card.today, 11);
});

test('canceling a timer by id leaves any timer with the same label running', async () => {
  const P = mockP(), state = { timers: [] }, cleared = [];
  P.clearTimer = id => cleared.push(id);
  await execute({type:'timer', ms:300000, label:'Lekser'}, P, state);
  await execute({type:'timer', ms:600000, label:'Lekser'}, P, state);
  const [a,b] = state.timers;
  assert.ok((await execute({type:'timer-cancel', id:a.id}, P, state)).ok);
  assert.deepEqual(state.timers, [b]);
  assert.deepEqual(cleared, [a.handle]);
  assert.equal((await execute({type:'timer-cancel', id:a.id}, P, state)).ok, false);
});

test('canceling a timer by label matches exactly, fuzzily and honestly', async () => {
  assert.deepStrictEqual(parse('avbryt timeren for ovnen'), { type: 'timer-cancel', label: 'ovnen' });
  assert.deepStrictEqual(parse('stopp påminnelsen om å drikke vann'), { type: 'timer-cancel', label: 'drikke vann' });
  const P = mockP(), state = { timers: [] }, cleared = [];
  P.clearTimer = id => cleared.push(id);
  await execute({type:'timer', ms:600000, label:'drikke vann'}, P, state);
  await execute({type:'timer', ms:900000, label:'ovnen'}, P, state);
  let r = await execute(parse('avbryt timeren for ovnen'), P, state);
  assert.strictEqual(r.text, 'Avbrøt «ovnen».'); assert.strictEqual(state.timers.length, 1);
  r = await execute(parse('stopp påminnelsen om å drikke vann'), P, state);
  assert.strictEqual(r.text, 'Avbrøt «drikke vann».'); assert.strictEqual(state.timers.length, 0);
  r = await execute(parse('avbryt timeren for ovnen'), P, state);
  assert.match(r.text, /Fant ingen aktiv timer/);
});

test('screenshot command saves, copies and shows the file', async () => {
  assert.deepStrictEqual(parse('ta skjermbilde'), { type: 'screenshot' });
  assert.deepStrictEqual(parse('ta et skjermbilde'), { type: 'screenshot' });
  const P = mockP(), st = { timers: [] };
  P.screenshot = async () => 'C:\\\\Bilder\\\\skjermbilde-1.png';
  let r = await execute(parse('ta skjermbilde'), P, st);
  assert.match(r.text, /lagret og kopiert/); assert.deepStrictEqual(r.files, ['C:\\\\Bilder\\\\skjermbilde-1.png']);
  P.screenshot = async () => null;
  r = await execute(parse('ta skjermbilde'), P, st);
  assert.match(r.text, /Fikk ikke tatt skjermbilde/);
});

test('date answer includes a weekday card', async () => {
  const P = mockP(), st = { timers: [] }; P.now = () => new Date(2026, 11, 14, 10, 0).getTime();
  const r = await execute(parse('hvilken dag er det'), P, st);
  assert.match(r.text, /mandag 14. desember 2026/);
  assert.deepStrictEqual(r.card, { kind: 'big', big: 'Mandag', small: '14. desember 2026' });
});

test('per-app mute parses and answers honestly', async () => {
  assert.deepStrictEqual(parse('demp spotify'), { type: 'appmute', app: 'spotify', mute: true });
  assert.deepStrictEqual(parse('slå av lyden på roblox'), { type: 'appmute', app: 'roblox', mute: true });
  assert.deepStrictEqual(parse('slå på lyden på discord'), { type: 'appmute', app: 'discord', mute: false });
  const P = mockP(), st = { timers: [] }; const calls = [];
  P.appMute = async (app, mute) => { calls.push([app, mute]); return 'ok spotify'; };
  let r = await execute(parse('demp spotify'), P, st);
  assert.strictEqual(r.text, 'Demper spotify.'); assert.deepStrictEqual(calls, [['spotify', true]]);
  r = await execute(parse('slå på lyden på discord'), P, st);
  assert.strictEqual(r.text, 'Lyd på for discord.');
  P.appMute = async () => 'none';
  r = await execute(parse('demp spotify'), P, st);
  assert.match(r.text, /Fant ikke spotify/);
});

test('shuffle and repeat commands toggle with honest state replies', async () => {
  assert.deepStrictEqual(parse('bland'), { type: 'media-toggle-mode', mode: 'shuffle' });
  assert.deepStrictEqual(parse('gjenta låta'), { type: 'media-toggle-mode', mode: 'repeat' });
  const P = mockP(), st = { timers: [] }; const sent = [];
  P.mediaCmd = (c) => sent.push(c);
  P.nowPlaying = () => ({ title: 'Hjem', artist: 'Test', status: 'Playing', shuf: false, rep: 0 });
  let r = await execute(parse('bland'), P, st);
  assert.strictEqual(r.text, 'Blanding på.');
  r = await execute(parse('gjenta'), P, st);
  assert.strictEqual(r.text, 'Gjentar alle låter.');
  P.nowPlaying = () => ({ title: 'Hjem', status: 'Playing', shuf: true, rep: 2 });
  r = await execute(parse('bland'), P, st); assert.strictEqual(r.text, 'Blanding av.');
  r = await execute(parse('gjenta'), P, st); assert.strictEqual(r.text, 'Gjentar denne låta.');
  P.nowPlaying = () => ({});
  r = await execute(parse('bland'), P, st); assert.match(r.text, /Ingenting spilles/);
  assert.deepStrictEqual(sent, ['shuffle', 'repeat', 'shuffle', 'repeat']);
});

test('small talk answers instantly without AI', async () => {
  assert.deepStrictEqual(parse('hei'), { type: 'greet', g: 'hei' });
  assert.deepStrictEqual(parse('hei notch'), { type: 'greet', g: 'hei' });
  assert.deepStrictEqual(parse('tusen takk'), { type: 'greet', g: 'takk' });
  assert.deepStrictEqual(parse('god natt'), { type: 'greet', g: 'natt' });
  const P = mockP(), st = { timers: [] }; let asked = 0; P.ask = async () => { asked++; return { ok: true, text: 'ai' }; };
  let r = await execute(parse('hei'), P, st); assert.strictEqual(r.text, 'Hei! Hva kan jeg hjelpe deg med?'); assert.strictEqual(r.speak, true);
  r = await execute(parse('takk'), P, st); assert.strictEqual(r.text, 'Bare hyggelig!');
  r = await execute(parse('god natt'), P, st); assert.strictEqual(r.text, 'God natt! Sov godt.');
  assert.strictEqual(asked, 0);
});
