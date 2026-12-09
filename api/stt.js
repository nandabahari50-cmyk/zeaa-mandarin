// POST /api/stt { audio (base64), mime } -> { text }
// ElevenLabs Scribe. Body Vercel dibatasi 4.5MB, jadi base64 dijaga di bawah itu.
import { guard, body, EL_KEY } from './_lib.js';

const MAX_B64 = 2_800_000; // ~2.1 MB file asli, aman di bawah 4.5MB total payload

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!EL_KEY) return res.status(500).json({ error: 'ELEVENLABS_API_KEY belum diset' });

  const b = body(req);
  const audio = b.audio;
  if (!audio || typeof audio !== 'string') return res.status(400).json({ error: 'audio kosong' });
  if (audio.length > MAX_B64) {
    return res.status(413).json({ error: 'rekaman terlalu panjang, potong di bawah 30 detik' });
  }

  const mime = String(b.mime || 'audio/webm');
  const ext = mime.includes('mp4') ? 'm4a' : mime.includes('mpeg') ? 'mp3' : mime.includes('wav') ? 'wav' : 'webm';

  try {
    const buf = Buffer.from(audio, 'base64');
    const form = new FormData();
    form.append('model_id', process.env.STT_MODEL || 'scribe_v1');
    form.append('language_code', 'zho');
    form.append('tag_audio_events', 'false');
    form.append('file', new Blob([buf], { type: mime }), `vn.${ext}`);

    const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST',
      headers: { 'xi-api-key': EL_KEY },
      body: form,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'stt gagal', status: r.status, detail: JSON.stringify(j).slice(0, 250) });
    return res.status(200).json({ text: j.text || '' });
  } catch (e) {
    return res.status(502).json({ error: 'stt error', detail: String(e).slice(0, 200) });
  }
}
