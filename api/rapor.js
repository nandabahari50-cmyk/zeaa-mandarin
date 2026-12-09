// POST /api/rapor {} -> { judul, poin[3], angka, minggu }
// Rapor mingguan: Baobei membaca data belajar Zeaa lalu menulis 3 baris
// apa yang naik dan apa yang masih goyang. Disimpan per minggu.
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, kvGetAll, kvSet, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

function minggu() {
  const d = new Date();
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const hari = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - hari);
  const awal = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((t - awal) / 864e5 + 1) / 7)}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  const kunci = minggu();
  let doc = {};
  try { doc = await kvGetAll(); } catch { doc = {} }

  const cache = doc.rapor && doc.rapor.minggu === kunci ? doc.rapor : null;
  if (cache && !b.refresh) return res.status(200).json({ ...cache, cached: true });

  const srs = doc.srs || {};
  const log = Array.isArray(doc.log) ? doc.log : [];
  const now = Date.now();
  const D = 864e5;
  const zh = Object.keys(srs);
  const kuat = zh.filter((k) => (srs[k]?.step ?? 0) >= 3).length;
  const rapuh = zh.filter((k) => (srs[k]?.step ?? 0) === 0).slice(0, 8);
  const week = log.filter((e) => now - (e.t || 0) <= 7 * D);
  const per = {};
  for (const e of week) { const k = e.k || 'lain'; per[k] = per[k] || { ok: 0, n: 0 }; per[k].n++; if (e.ok) per[k].ok++ }
  const angka = {
    aktivitas: week.length,
    kartu: zh.length,
    kuat,
    rapuh: rapuh.length,
    per,
    streak: doc.streak?.n || 0,
  };

  const prompt = [
    'Tulis rapor belajar Mandarin untuk Zeaa, satu minggu terakhir.',
    `data: aktivitas ${angka.aktivitas} latihan, kartu ${angka.kartu}, kuat ${kuat}, rapuh ${rapuh.length}, streak ${angka.streak} hari.`,
    `rincian: ${Object.entries(per).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(', ') || 'belum ada'}`,
    rapuh.length ? `masih rapuh: ${rapuh.join(' | ')}` : '',
    '',
    'Balas HANYA objek JSON: {"judul":"3-5 kata","poin":["baris 1","baris 2","baris 3"]}',
    'Aturan: tiap poin maksimal 16 kata, bahasa Indonesia santai, huruf kecil, tanpa emoji, tanpa em dash, tanpa angka yang tidak ada di data. satu poin tentang yang naik, satu tentang yang perlu diulang, satu saran konkret minggu depan.',
  ].filter(Boolean).join('\n');

  const panggil = async (mt) => {
    const r = await fetch(`${CHAT_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }],
        max_tokens: mt,
        temperature: 0.7,
      }),
    });
    const t = await r.text();
    if (!r.ok) return { err: { status: r.status, detail: t.slice(0, 200) } };
    try { return { raw: (JSON.parse(t)?.choices?.[0]?.message?.content || '').trim() } } catch { return { raw: '' } }
  };

  try {
    let got = await panggil(1600);
    if (got.err) return res.status(502).json({ error: 'provider error', ...got.err });
    if (!got.raw) got = await panggil(2400);

    const raw = got.raw || '';
    const a = raw.indexOf('{'); const z = raw.lastIndexOf('}');
    if (a < 0 || z <= a) return res.status(502).json({ error: 'balasan bukan JSON', detail: raw.slice(0, 150) });

    let j; try { j = JSON.parse(raw.slice(a, z + 1)); } catch { return res.status(502).json({ error: 'JSON tidak valid' }) }
    const bersih = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const out = {
      minggu: kunci,
      judul: bersih(j.judul, 60) || 'rapor minggu ini',
      poin: (Array.isArray(j.poin) ? j.poin : []).map((x) => bersih(x, 140)).filter(Boolean).slice(0, 3),
      angka,
      dibuat: Date.now(),
    };
    await kvSet('rapor', out).catch(() => {});
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: 'gagal menyusun rapor', detail: String(e).slice(0, 160) });
  }
}
