// POST /api/chat  { messages } -> { reply }
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, kvGetAll, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

// Ringkasan kondisi belajar Zeaa, diambil dari data yang tersimpan (srs, streak,
// latihan, riwayat chat). Ini yang bikin Bao Bao terasa ingat, bukan cuma sopan.
function memoriku(doc) {
  try {
    const srs = doc.srs && typeof doc.srs === 'object' ? doc.srs : {};
    const custom = Array.isArray(doc.custom) ? doc.custom : [];
    const streak = doc.streak && typeof doc.streak === 'object' ? doc.streak : {};
    const chats = Array.isArray(doc.chats) ? doc.chats : [];

    const zh = Object.keys(srs);
    const step = (k) => srs[k]?.step ?? 0;
    const hafal = zh.filter((k) => step(k) >= 3).length;
    const rapuh = zh.filter((k) => step(k) === 0);
    const due = zh.filter((k) => (srs[k]?.due ?? 0) <= Date.now()).length;

    const q = streak.q || {};
    const lab = Object.entries(q)
      .map(([k, v]) => `${k} ${Array.isArray(v) ? v[0] + '/' + v[1] : '?'}`)
      .join(', ');

    const topik = chats.slice(0, 3).map((c) => String(c?.t || '').slice(0, 40)).filter(Boolean).join(' | ');

    const lines = [
      'PROFIL BELAJAR ZEAA (data nyata dari aplikasi, bukan tebakan):',
      `- streak: ${streak.n || 0} hari`,
      `- kartu tersentuh: ${zh.length}, sudah kuat: ${hafal}, masih rapuh: ${rapuh.length}, jatuh tempo sekarang: ${due}`,
      `- kartu buatan AI yang dia pakai: ${custom.length}`,
    ];
    if (rapuh.length) lines.push(`- paling sering lupa: ${rapuh.slice(0, 6).join(' | ')}`);
    if (lab) lines.push(`- hasil latihan: ${lab}`);
    if (topik) lines.push(`- topik chat terakhir: ${topik}`);
    lines.push('Pakai data ini: ulangi yang masih rapuh, jangan jelaskan ulang yang sudah kuat, sesekali sebut progresnya tanpa berlebihan, dan jangan pernah mengarang angka.');
    return lines.join('\n');
  } catch {
    return '';
  }
}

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

  // memory: baca simpanan lintas device, lalu tempel sebagai konteks
  let mem = '';
  try {
    mem = memoriku(await kvGetAll());
  } catch { mem = '' }

  try {
    const r = await fetch(`${CHAT_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [{ role: 'system', content: mem ? SYSTEM_PROMPT + '\n\n' + mem : SYSTEM_PROMPT }, ...trimmed],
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
