// POST /api/chat  { messages:[{role,content}] } -> { reply: string }
// Provider: OpenAI-compatible (default: logits). Key dibaca dari env, TIDAK ditulis di repo.
import { SYSTEM_PROMPT } from '../server/system-prompt.js';

const BASE = process.env.CHAT_BASE_URL || 'https://api.logits.com/v1';
const KEY = process.env.CHAT_API_KEY || '';
const MODEL = process.env.CHAT_MODEL || 'deepseek/deepseek-v4.1-flash';
const MAX_TOKENS = Number(process.env.CHAT_MAX_TOKENS || 900);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  if (!KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset di environment' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'body bukan JSON' }); }
  }
  const history = Array.isArray(body?.messages) ? body.messages : null;
  if (!history || history.length === 0) return res.status(400).json({ error: 'messages kosong' });

  // batasi panjang riwayat biar hemat token
  const trimmed = history.slice(-20).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000),
  }));

  const payload = {
    model: MODEL,
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...trimmed],
    max_tokens: MAX_TOKENS,
    temperature: 0.6,
  };

  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify(payload),
    });
    const text = await r.text();

    if (!r.ok) {
      return res.status(502).json({ error: 'provider error', status: r.status, detail: text.slice(0, 400) });
    }

    let data;
    try { data = JSON.parse(text); } catch { return res.status(502).json({ error: 'balasan provider bukan JSON' }); }

    const msg = data?.choices?.[0]?.message || {};
    const reply = (msg.content || '').trim();
    if (!reply) {
      return res.status(502).json({
        error: 'balasan kosong',
        hint: 'model ini nulis reasoning dulu; kalau habis di reasoning, naikkan CHAT_MAX_TOKENS',
        finish_reason: data?.choices?.[0]?.finish_reason || null,
      });
    }
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(502).json({ error: 'gagal hubungi provider', detail: String(err).slice(0, 200) });
  }
}
