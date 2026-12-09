// POST /api/tts { text } -> audio/mpeg
// ElevenLabs dulu (voice premade, karena library voice ditolak plan free), fallback Google TTS.
import { guard, body, EL_KEY, EL_VOICE } from './_lib.js';

async function eleven(text) {
  if (!EL_KEY) return null;
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE}`, {
    method: 'POST',
    headers: { 'xi-api-key': EL_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: 0.95 } }),
  });
  if (!r.ok) return null;
  return Buffer.from(await r.arrayBuffer());
}

async function google(text) {
  const q = encodeURIComponent(text.slice(0, 190));
  const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${q}`, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      referer: 'https://translate.google.com/',
    },
  });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.length > 500 ? buf : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;

  const text = String(body(req).text || '').trim().slice(0, 800);
  if (!text) return res.status(400).json({ error: 'text kosong' });

  try {
    let buf = await eleven(text);
    let pvd = 'elevenlabs';
    if (!buf) { buf = await google(text); pvd = 'google'; }
    if (!buf) return res.status(502).json({ error: 'semua provider tts gagal' });
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TTS-Provider', pvd);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(502).json({ error: 'tts error', detail: String(e).slice(0, 200) });
  }
}
