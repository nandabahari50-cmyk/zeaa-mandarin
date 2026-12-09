// POST /api/plan {} -> { note, fokus, plan[], starters[], kartu[], dibuat }
// Otak harian: satu panggilan model yang membaca seluruh data belajar Zeaa,
// lalu memutuskan apa yang dia kerjakan hari ini. Disimpan per tanggal supaya
// tidak memanggil model setiap kali halaman dibuka.
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, kvGetAll, kvSet, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

const hari = () => new Date().toISOString().slice(0, 10);

function ringkas(doc) {
  const srs = doc.srs || {};
  const log = Array.isArray(doc.log) ? doc.log : [];
  const streak = doc.streak || {};
  const now = Date.now();
  const D = 864e5;
  const zh = Object.keys(srs);
  const step = (k) => srs[k]?.step ?? 0;
  const rapuh = zh.filter((k) => step(k) === 0).slice(0, 8);
  const kuat = zh.filter((k) => step(k) >= 3).length;
  const due = zh.filter((k) => (srs[k]?.due ?? 0) <= now).length;
  const week = log.filter((e) => now - (e.t || 0) <= 7 * D);
  const gagal = {};
  for (const e of week) if (!e.ok && e.zh) gagal[e.zh] = (gagal[e.zh] || 0) + 1;
  const sering = Object.entries(gagal).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return {
    streak: streak.n || 0,
    total: zh.length,
    kuat,
    due,
    rapuh,
    sering,
    aktivitas: week.length,
    kartuAI: (doc.custom || []).length,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  const paksa = b.refresh === true;

  let doc = {};
  try { doc = await kvGetAll(); } catch { doc = {}; }

  const lama = doc.plan && doc.plan.dibuat === hari() ? doc.plan : null;
  if (lama && !paksa) return res.status(200).json({ ...lama, cached: true });

  const r = ringkas(doc);
  const prompt = [
    'Susun rencana belajar Zeaa untuk hari ini berdasarkan data ini:',
    `streak ${r.streak} hari, kartu tersentuh ${r.total}, kuat ${r.kuat}, jatuh tempo ${r.due}, kartu buatan baobei ${r.kartuAI}, aktivitas 7 hari ${r.aktivitas}.`,
    r.rapuh.length ? `masih rapuh: ${r.rapuh.join(' | ')}` : 'belum ada kartu yang rapuh.',
    r.sering.length ? `sering salah: ${r.sering.map(([k, v]) => `${k} (${v}x)`).join(' | ')}` : '',
    '',
    'Balas HANYA objek JSON, tanpa penjelasan:',
    '{"note":"satu kalimat pendek untuk Zeaa hari ini, personal, tanpa kata motivasi klise","fokus":"satu frasa 2-4 kata, misal nada dua suku kata","plan":["langkah 1","langkah 2","langkah 3"],"starters":["ajakan chat 1","ajakan chat 2","ajakan chat 3"],"kartu":[{"zh":"汉字","py":"pinyin bernada","id":"arti"}]}',
    'Aturan: note maksimal 14 kata. plan 3 item, tiap item maksimal 8 kata, konkret. starters 3, maksimal 6 kata, sudut pandang Zeaa. kartu 3 buah, kalimat pendek yang sering dipakai di China, jangan ulangi kartu yang sudah rapuh di atas.',
    'PENTING: Zeaa masih pemula dan belum bisa membaca 汉字. Di note, fokus, dan plan JANGAN tulis karakter Mandarin sama sekali. Kalau perlu menyebut kata, tulis pinyin lalu artinya, contoh: xiexie (terima kasih). Huruf Mandarin hanya boleh muncul di dalam array kartu.',
  ].filter(Boolean).join('\n');

  const call = async (mt) => {
    const rr = await fetch(`${CHAT_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }],
        max_tokens: mt,
        temperature: 0.8,
      }),
    });
    const t = await rr.text();
    if (!rr.ok) return { err: { status: rr.status, detail: t.slice(0, 200) } };
    try { return { raw: (JSON.parse(t)?.choices?.[0]?.message?.content || '').trim() } } catch { return { raw: '' } }
  };

  try {
    let got = await call(1800);
    if (got.err) return res.status(502).json({ error: 'provider error', ...got.err });
    if (!got.raw) got = await call(2600);           // reasoning bisa menghabiskan token
    const raw = got.raw || '';
    const a = raw.indexOf('{');
    const z = raw.lastIndexOf('}');
    if (a < 0 || z <= a) return res.status(502).json({ error: 'balasan bukan JSON', detail: raw.slice(0, 160) });

    let j;
    try { j = JSON.parse(raw.slice(a, z + 1)); } catch { return res.status(502).json({ error: 'JSON tidak valid' }); }

    const bersih = (x, n) => String(x || '').trim().slice(0, n);
    // buang 汉字 dari teks yang dibaca pemula, sisakan latin dan tanda baca
    const tanpaHanzi = (x) => String(x || '')
      .replace(/[\u4e00-\u9fff]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.!?])/g, '$1')
      .trim();
    const adaHanzi = (x) => /[\u4e00-\u9fff]/.test(String(x || ''));
    // item yang mengandung 汉字 dibuang utuh, bukan dipotong, supaya kalimatnya
    // tidak jadi menggantung seperti "Aku mau mulai dari nada"
    const rapikan = (arr, n, min) => {
      const asli = (Array.isArray(arr) ? arr : []).map((x) => String(x || '').trim()).filter(Boolean);
      let ok = asli.filter((x) => !adaHanzi(x)).slice(0, n);
      if (ok.length < min) {
        const sisa = asli.filter(adaHanzi).map((x) => tanpaHanzi(x)).filter((x) => x.split(' ').length >= 2);
        ok = [...ok, ...sisa].slice(0, n);
      }
      return ok;
    };
    const plan = rapikan(j.plan, 3, 2);
    const starters = rapikan(j.starters, 3, 2);
    const kartu = (Array.isArray(j.kartu) ? j.kartu : []).map((c) => ({
      zh: bersih(c?.zh, 24), py: bersih(c?.py, 60), id: bersih(c?.id, 100), ai: true,
    })).filter((c) => /[\u4e00-\u9fff]/.test(c.zh) && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(c.py));

    const out = {
      note: bersih(tanpaHanzi(j.note), 110),
      fokus: bersih(tanpaHanzi(j.fokus), 40),
      plan,
      starters,
      kartu,
      dibuat: hari(),
      dibuatPada: Date.now(),
    };
    await kvSet('plan', out).catch(() => {});
    return res.status(200).json(out);
  } catch (e) {
    return res.status(502).json({ error: 'gagal menyusun rencana', detail: String(e).slice(0, 200) });
  }
}
