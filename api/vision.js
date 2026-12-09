// POST /api/vision { image (base64 JPEG) } -> { reply }
// Pakai provider OpenAI-compatible yang sudah ada (model logits menerima input gambar),
// bukan Anthropic, supaya tidak butuh key baru.
import { VISION_PROMPT } from '../server/system-prompt.js';
import { guard, body, CHAT_BASE, CHAT_KEY, VISION_MODEL } from './_lib.js';

const MAX_B64 = 2_800_000;

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  const image = b.image;
  if (!image || typeof image !== 'string') return res.status(400).json({ error: 'gambar kosong' });
  if (image.length > MAX_B64) return res.status(413).json({ error: 'gambar terlalu besar, kompres dulu' });

  const media = image.startsWith('/9j/') ? 'image/jpeg' : image.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';

  try {
    const r = await fetch(`${CHAT_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
      body: JSON.stringify({
        model: VISION_MODEL,
        max_tokens: 900,
        temperature: 0.3,
        messages: [
          { role: 'system', content: VISION_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Terjemahkan teks di foto ini.' },
              { type: 'image_url', image_url: { url: `data:${media};base64,${image}` } },
            ],
          },
        ],
      }),
    });
    const text = await r.text();
    if (!r.ok) return res.status(502).json({ error: 'vision gagal', status: r.status, detail: text.slice(0, 250) });
    const data = JSON.parse(text);
    const reply = (data?.choices?.[0]?.message?.content || '').trim();
    if (!reply) return res.status(502).json({ error: 'balasan kosong', finish: data?.choices?.[0]?.finish_reason || null });
    return res.status(200).json({ reply });
  } catch (e) {
    return res.status(502).json({ error: 'vision error', detail: String(e).slice(0, 200) });
  }
}
