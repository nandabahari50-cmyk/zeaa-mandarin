// POST /api/cards { n, topic, level, existing } -> { cards:[{zh,py,id}] }
// Model bikin kartu baru sesuai level Zeaa dan topik yang dia butuh.
// Kartu yang sudah ada dikirim balik dari klien supaya tidak duplikat.
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

const MAX_N = 8;

const tone = (n) => (n <= 0 ? 2 : n);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  const n = Math.min(MAX_N, tone(Number(b.n) || 5));
  const topic = String(b.topic || '').slice(0, 60);
  const level = String(b.level || 'praktis pemula, dipakai di kantor dan hidup sehari hari').slice(0, 120);
  const existing = (Array.isArray(b.existing) ? b.existing : []).filter((x) => typeof x === 'string').slice(0, 60);

  const prompt = [
    `Buat ${n} kartu kalimat Mandarin baru untuk Zeaa.`,
    `Tingkat: ${level}.`,
    topic ? `Topik yang diminta: ${topic}.` : 'Topik bebas, pilih yang paling sering dipakai sehari hari di China.',
    existing.length ? `Jangan ulangi kalimat ini: ${existing.join(' | ')}` : '',
    'Balas HANYA array JSON, tanpa penjelasan, tanpa blok kode.',
    'Format tiap item: {"zh":"汉字","py":"pinyin dengan tanda nada","id":"arti bahasa Indonesia"}',
    'Aturan: zh maksimal 12 karakter, kalimat utuh yang bisa langsung dipakai, pinyin wajib pakai tanda nada.',
  ].filter(Boolean).join('\n');

  try {
    // model reasoning (deepseek) menulis penalaran dulu, jadi kalau token
    // terlalu kecil `content` bisa kosong walau HTTP 200. beri ruang, lalu ulang sekali.
    const call = async (mt) => {
      const r = await fetch(`${CHAT_BASE}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
        body: JSON.stringify({
          model: CHAT_MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: prompt },
          ],
          max_tokens: mt,
          temperature: 0.85,
        }),
      });
      const t = await r.text();
      if (!r.ok) return { err: { status: r.status, detail: t.slice(0, 200) } };
      try {
        return { raw: (JSON.parse(t)?.choices?.[0]?.message?.content || '').trim() };
      } catch {
        return { raw: '' };
      }
    };

    let got = await call(2000);
    if (got.err) return res.status(502).json({ error: 'provider error', ...got.err });
    if (!got.raw) got = await call(3000);
    const raw = got.raw || '';
    if (!raw) return res.status(502).json({ error: 'balasan kosong dari model' });
    const start = raw.indexOf('[');
    const end = raw.lastIndexOf(']');
    if (start < 0 || end <= start) return res.status(502).json({ error: 'balasan bukan array JSON', detail: raw.slice(0, 160) });

    let parsed;
    try { parsed = JSON.parse(raw.slice(start, end + 1)); } catch { return res.status(502).json({ error: 'JSON tidak valid' }); }

    const seen = new Set(existing);
    const cards = [];
    for (const it of Array.isArray(parsed) ? parsed : []) {
      const zh = String(it?.zh || '').trim();
      const py = String(it?.py || '').trim();
      const id = String(it?.id || '').trim();
      if (!zh || !py || !id) continue;
      if (!/[\u4e00-\u9fff]/.test(zh)) continue;       // wajib ada 汉字
      if (!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(py)) continue; // wajib ada tanda nada
      if (zh.length > 24 || seen.has(zh)) continue;
      seen.add(zh);
      cards.push({ zh, py, id: id.slice(0, 120), ai: true });
      if (cards.length >= n) break;
    }
    if (!cards.length) return res.status(502).json({ error: 'tidak ada kartu yang lolos validasi' });
    return res.status(200).json({ cards });
  } catch (e) {
    return res.status(502).json({ error: 'gagal bikin kartu', detail: String(e).slice(0, 200) });
  }
}
