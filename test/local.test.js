const test = require('node:test'); const assert = require('node:assert'); const http = require('http');
test('local model handles actions, defers questions', async () => {
  let reply = '{"action":"volume","op":"set","value":30}';
  const srv = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ message: { content: reply } })); }); });
  await new Promise(r => srv.listen(11434, '127.0.0.1', r)).catch(() => {});
  if (!srv.listening) return; // port busy: skip
  const ai = require('../src/ai'); ai.setLocal('x');
  const r = await ai.plan('sett volum til 30', []); assert.equal(r.via, 'lokal'); assert.equal(r.intent.type, 'volume'); assert.equal(r.intent.value, 30);
  reply = '{"action":"say","text":"hei"}'; const r2 = await ai.plan('hvorfor er himmelen blå', []); assert.notEqual(r2.via, 'lokal');
  ai.setLocal(null); srv.close();
});
