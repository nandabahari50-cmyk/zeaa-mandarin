// POST /api/tts  { text } -> audio/mpeg
//
// Dua jalur, dipilih otomatis:
//   1. ElevenLabs  -> dipakai kalau ELEVENLABS_API_KEY ada DAN plan-nya mengizinkan API
//   2. Google TTS  -> fallback gratis, dipakai kalau ElevenLabs balas 401/402/429
//
// Catatan hasil tes: akun ElevenLabs free dibalas 402 paid_plan_required, jadi
// tanpa plan berbayar jalur 1 nggak pernah kepakai. fallback-nya yang jalan.

const EL_KEY = process.env.ELEVENLABS_API_KEY || '';
const EL_VOICE = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
const EL_MODEL = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';

async function viaElevenLabs(text) {
  if (!EL_KEY) return null;
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICE}`, {
    method: 'POST',
    headers: { 'xi-api-key': EL_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: EL_MODEL,
      voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: 0.95 },
    }),
  });
  if (!r.ok) {
    const detail = await r.text();
    return { fail: { status: r.status, detail: detail.slice(0, 200) } };
  }
  return { buf: Buffer.from(await r.arrayBuffer()), pvd: 'elevenlabs' };
}

async function viaGoogle(text) {
  // translate_tts publik, batas aman ~200 karakter per panggilan
  const q = encodeURIComponent(text.slice(0, 190));
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${q}`;
  const r = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      referer: 'https://translate.google.com/',
    },
  });
  if (!r.ok) return { fail: { status: r.status, detail: 'google tts gagal' } };
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 500) return { fail: { status: 502, detail: 'google tts balas kosong' } };
  return { buf, pvd: 'google' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'body bukan JSON' }); }
  }
  const text = String(body?.text || '').trim().slice(0, 800);
  if (!text) return res.status(400).json({ error: 'text kosong' });

  try {
    let out = await viaElevenLabs(text);
    if (!out || out.fail) out = await viaGoogle(text);

    if (!out || out.fail) {
      return res.status(502).json({ error: 'semua provider tts gagal', detail: out?.fail || null });
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TTS-Provider', out.pvd);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.status(200).send(out.buf);
  } catch (err) {
    return res.status(502).json({ error: 'tts error', detail: String(err).slice(0, 200) });
  }
}
