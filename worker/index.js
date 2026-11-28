// Cloudflare Worker: AI proxy for Notch (free Workers AI tier, no billing attached => hard stop at quota, no cost).
const CHAT_MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.2-3b-instruct'];
const FAST_MODELS = ['@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.2-3b-instruct'];
const STT_MODEL = '@cf/openai/whisper-large-v3-turbo';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });
function b64(buf) { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (url.pathname === '/health') return json({ ok: true, chat: CHAT_MODELS, stt: STT_MODEL });
    try {
      if (url.pathname === '/chat' && req.method === 'POST') {
        const { messages, tier } = await req.json();
        const order = tier === 'hard' ? [CHAT_MODELS[1], CHAT_MODELS[0], CHAT_MODELS[2]] : tier === 'fast' ? FAST_MODELS : CHAT_MODELS;
        if (!Array.isArray(messages) || JSON.stringify(messages).length > 12000) return json({ error: 'bad request' }, 400);
        let last = 'no model';
        for (const m of order) {
          try {
            const r = await env.AI.run(m, { messages, max_tokens: tier === 'hard' ? 900 : 700, temperature: 0.2 });
            const text = r.response ?? (r.choices && r.choices[0] && (r.choices[0].message?.content ?? r.choices[0].text));
            if (text) return json({ text: typeof text === 'string' ? text : JSON.stringify(text), model: m });
          } catch (e) { last = String(e && e.message || e); }
        }
        return json({ error: last }, 502);
      }
      if (url.pathname === '/vision' && req.method === 'POST') {
        const { prompt, image } = await req.json();
        if (typeof image !== 'string' || image.length > 1_800_000 || typeof prompt !== 'string' || prompt.length > 600) return json({ error: 'bad request' }, 400);
        const dataUrl = 'data:image/jpeg;base64,' + image; let last = 'no model';
        const sys = 'Du ser en skjermdump av brukerens Windows-PC. Svar kort og nyttig på norsk. Ikke gjengi passord, kortnumre eller annen sensitiv info du ser.';
        for (const m of ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.2-11b-vision-instruct']) {
          try {
            const r = await env.AI.run(m, { messages: [{ role: 'system', content: sys }, { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }], max_tokens: 500 });
            const text = r.response ?? (r.choices && r.choices[0] && (r.choices[0].message?.content ?? r.choices[0].text));
            if (text) return json({ text: typeof text === 'string' ? text : JSON.stringify(text), model: m });
          } catch (e) { last = String(e && e.message || e); }
        }
        try { const bin = Uint8Array.from(atob(image), c => c.charCodeAt(0)); const r = await env.AI.run('@cf/llava-hf/llava-1.5-7b-hf', { image: [...bin], prompt, max_tokens: 400 }); if (r.description || r.response) return json({ text: r.description || r.response, model: 'llava' }); } catch (e) { last += ' | ' + String(e && e.message || e); }
        return json({ error: last }, 502);
      }
      if (url.pathname === '/stt' && req.method === 'POST') {
        const buf = await req.arrayBuffer();
        if (buf.byteLength > 4_000_000 || buf.byteLength < 500) return json({ error: 'bad audio' }, 400);
        const r = await env.AI.run(STT_MODEL, { audio: b64(buf), language: 'no', task: 'transcribe' });
        return json({ text: (r.text || '').trim() });
      }
    } catch (e) { return json({ error: String(e && e.message || e) }, 500); }
    return json({ error: 'not found' }, 404);
  },
};
