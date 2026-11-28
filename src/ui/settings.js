const $ = (id) => document.getElementById(id);
const KEYOPTS = [['left-ctrl', 'Venstre Ctrl'], ['right-ctrl', 'Høyre Ctrl'], ['left-alt', 'Venstre Alt'], ['right-alt', 'Høyre Alt (AltGr)'], ['none', 'Av']];
for (const id of ['textKey']) $(id).innerHTML = KEYOPTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const FLAGS = ['startup', 'showIdle', 'alwaysOnTop', 'closeOnBlur', 'speak', 'aiEnabled', 'autoUpdate', 'autoInstall'];
function fill(cfg) { for (const k of ['textKey', 'voice']) $(k).value = cfg[k]; for (const k of FLAGS) $(k).checked = !!cfg[k]; }
function ustate(s) { $('ures').textContent = ({ idle: '', checking: 'Sjekker…', uptodate: 'Du har siste versjon.', downloading: `Laster ned v${s.next} (${s.progress}%)`, ready: `v${s.next} er klar`, error: s.error || 'Feil' })[s.state] || ''; }
window.notch.settings.get().then(({ cfg, version, update }) => { $('ver').textContent = 'v' + version; fill(cfg); ustate(update); });
for (const k of ['textKey', 'voice']) $(k).onchange = async () => fill(await window.notch.settings.set({ [k]: $(k).value }));
for (const k of FLAGS) $(k).onchange = async () => fill(await window.notch.settings.set({ [k]: $(k).checked }));
$('upd').onclick = async () => { $('ures').textContent = 'Sjekker…'; const r = await window.notch.settings.update(); $('ures').textContent = r.text; };
$('aitest').onclick = async () => { $('aires').textContent = 'Tester…'; const r = await window.notch.settings.aiTest(); $('aires').textContent = r.text; };
window.notch.on('update-state', ustate);

$('ttstest').onclick = () => window.notch.settings.ttsTest();
