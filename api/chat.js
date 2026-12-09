// POST /api/chat  { messages } -> { reply }
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

const MAX_TOKENS = Number(process.env.CHAT_MAX_TOKENS || 900);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  if (!Array.isArray(b.messages) || !b.messages.length) return res.status(400).json({ error: 'messages kosong' });

  const trimmed = b.messages.slice(-20).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000),
  }));

  try {
    const r = await fetch(`${CHAT_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...trimmed],
        max_tokens: MAX_TOKENS,
        temperature: 0.6,
      }),
    });
    const text = await r.text();
    if (!r.ok) return res.status(502).json({ error: 'provider error', status: r.status, detail: text.slice(0, 300) });
    const data = JSON.parse(text);
    const reply = (data?.choices?.[0]?.message?.content || '').trim();
    if (!reply) return res.status(502).json({ error: 'balasan kosong', finish: data?.choices?.[0]?.finish_reason || null });
    return res.status(200).json({ reply });
  } catch (e) {
    return res.status(502).json({ error: 'chat gagal', detail: String(e).slice(0, 200) });
  }
}
