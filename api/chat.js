// POST /api/chat  { messages } -> { reply }
import { cari } from './search.js';
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, kvGetAll, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

// Ringkasan kondisi belajar Zeaa, dirangkum dari semua tab:
// kartu (srs), latihan (listen/tones/speech/write), streak, dan jejak aktivitas.
// Ini yang bikin Baobei terasa ingat, bukan cuma sopan.
const NAMA = { listen: 'dengar', tones: 'nada', speech: 'ucap', write: 'tulis', kartu: 'kartu' };

function memoriku(doc) {
  try {
    const srs = doc.srs && typeof doc.srs === 'object' ? doc.srs : {};
    const custom = Array.isArray(doc.custom) ? doc.custom : [];
    const streak = doc.streak && typeof doc.streak === 'object' ? doc.streak : {};
    const chats = Array.isArray(doc.chats) ? doc.chats : [];
    const log = Array.isArray(doc.log) ? doc.log : [];

    const now = Date.now();
    const D = 864e5;
    const zhKeys = Object.keys(srs);
    const step = (k) => srs[k]?.step ?? 0;
    const kuat = zhKeys.filter((k) => step(k) >= 3).length;
    const rapuh = zhKeys.filter((k) => step(k) === 0);
    const due = zhKeys.filter((k) => (srs[k]?.due ?? 0) <= now).length;

    // aktivitas 7 hari terakhir per jenis latihan
    const week = log.filter((e) => now - (e.t || 0) <= 7 * D);
    const per = {};
    for (const e of week) {
      const k = NAMA[e.k] || e.k;
      per[k] = per[k] || { ok: 0, n: 0 };
      per[k].n += 1;
      if (e.ok) per[k].ok += 1;
    }
    const lab = Object.entries(per)
      .map(([k, v]) => `${k} ${v.ok}/${v.n}`)
      .join(', ');

    // kartu yang paling sering gagal, dari data mentah
    const gagal = {};
    for (const e of log) {
      if (!e.zh || e.ok) continue;
      if (now - (e.t || 0) > 14 * D) continue;
      gagal[e.zh] = (gagal[e.zh] || 0) + 1;
    }
    const sering = Object.entries(gagal).sort((a, b) => b[1] - a[1]).slice(0, 5);

    // ucapan: rata rata kecocokan dan ketepatan nada
    const sp = week.filter((e) => e.k === 'speech' && typeof e.pct === 'number');
    const avg = sp.length ? Math.round(sp.reduce((a, b) => a + b.pct, 0) / sp.length) : null;
    const nada = sp.map((e) => (e.nada ? e.nada.split('/').map(Number) : null)).filter(Boolean);
    const nadaOk = nada.reduce((a, b) => a + b[0], 0);
    const nadaAll = nada.reduce((a, b) => a + b[1], 0);

    const topik = chats.slice(0, 3).map((c) => String(c?.t || '').slice(0, 40)).filter(Boolean);

    const lines = [
      'PROFIL BELAJAR ZEAA (data nyata dari aplikasi, jangan dikarang):',
      `- streak: ${streak.n || 0} hari, kartu tersentuh: ${zhKeys.length}, kuat: ${kuat}, rapuh: ${rapuh.length}, jatuh tempo: ${due}`,
      `- kartu dari AI yang dia pakai: ${custom.length}`,
    ];
    if (lab) lines.push(`- 7 hari terakhir: ${lab}`);
    if (avg !== null) lines.push(`- rata rata kecocokan ucapan: ${avg}%${nadaAll ? `, nada tepat ${nadaOk}/${nadaAll} suku kata` : ''}`);
    if (rapuh.length) lines.push(`- paling sering lupa: ${rapuh.slice(0, 6).join(' | ')}`);
    if (sering.length) lines.push(`- yang berulang kali salah: ${sering.map(([k, v]) => `${k} (${v}x)`).join(' | ')}`);
    if (topik.length) lines.push(`- topik chat terakhir: ${topik.join(' | ')}`);
    if (!log.length) lines.push('- belum ada aktivitas tercatat: ajak dia mulai dari satu kartu saja.');
    lines.push('Pakai data ini seperti guru yang sudah lama mendampingi: ulangi yang rapuh, lewati yang sudah kuat, sebut progres sesekali tanpa berlebihan, dan jangan pernah menyebut angka yang tidak ada di atas.');
    return lines.join('\n');
  } catch {
    return '';
  }
}

const MAX_TOKENS = Number(process.env.CHAT_MAX_TOKENS || 900);


// Ambil frasa Mandarin yang sedang diajari. Balasan Baobei bentuknya
// "pujian untuk frasa lama ... tantangan baru: 你叫什么名字", jadi yang benar
// adalah kelompok hanzi PALING AKHIR, bukan semua hanzi di kalimat itu.
export function frasaTerakhir(t) {
  const semua = String(t || '').match(/[\u4e00-\u9fff][\u4e00-\u9fff，、。！？…·]*/g) || [];
  if (!semua.length) return '';
  return semua[semua.length - 1].replace(/[，、。！？…·\s]+$/, '').trim();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  if (!Array.isArray(b.messages) || !b.messages.length) return res.status(400).json({ error: 'messages kosong' });

  const terakhirUser = [...b.messages].reverse().find((m) => m.role !== 'assistant');
  const teks = String(terakhirUser?.content || '').toLowerCase();

  // Zeaa minta dikirimi suara? balas sekaligus dengan audio (dibuat ElevenLabs)
  const mintaSuara = /(kirim|bikin|buat|kasih|rekam|bacain|ucapkan|dengerin|suara|voice|vn|audio|dengar)/.test(teks)
    && /(suara|voice|vn|audio|dengar|bacain|ucapkan|rekam)/.test(teks);

  // butuh fakta dari luar? cari dulu, sama seperti agent yang punya mesin cari
  const mintaCari = /(cari|telusuri|berita|terbaru|sekarang|hari ini|minggu ini|harga|kurs|cuaca|jadwal|resep|berapa|siapa|kapan|di mana|dimana|perbedaan|apa itu|artinya|aturan|syarat|lowongan|beasiswa|visa)/.test(teks)
    && teks.length > 8;

  let sumber = [];
  if (mintaCari) {
    try { sumber = await cari(teks, 4); } catch { sumber = []; }
  }

  const riwayat = b.messages.slice(-20).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000),
  }));

  const trimmed = sumber.length
    ? [
        ...riwayat,
        {
          role: 'system',
          content:
            'hasil pencarian web barusan, pakai kalau relevan. sebutkan sumbernya singkat, jangan mengarang di luar ini:\n' +
            sumber.map((x, i) => `${i + 1}. ${x.judul} (${x.url})\n   ${x.cuplikan}`).join('\n'),
        },
      ]
    : riwayat;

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
    let reply = (data?.choices?.[0]?.message?.content || '').trim();
    if (!reply) return res.status(502).json({ error: 'balasan kosong', finish: data?.choices?.[0]?.finish_reason || null });
    const marka = /\[\[VOICE\]\]/i.test(reply);
    const sayMatch = /\[\[SAY:\s*([^\]]+?)\s*\]\]/i.exec(reply);
    // marka SAY dipakai kalau ada, tapi isinya tetap dipangkas ke frasa terakhir
    // supaya kalimat lama yang ikut tertulis tidak dibacakan
    // yang menentukan adalah marka dari Baobei sendiri. server tidak menebak.
    // cadangan hanya dipakai kalau marka benar benar tidak ada.
    const dariMarka = sayMatch ? String(sayMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    // kalimat yang benar benar diajarkan = hanzi terakhir sebelum tanda kurung pinyin
    const diajar = (() => {
      const m = [...reply.matchAll(/([\u4e00-\u9fff][\u4e00-\u9fff，、。！？…·]*)\s*[（(]/g)];
      return m.length ? m[m.length - 1][1].replace(/[，、。！？…·\s]+$/, '').trim() : '';
    })();
    let say = dariMarka || frasaTerakhir(reply);
    // pemeriksaan kewajaran: kalau marka cuma potongan (misal 你 dari 我很好，谢谢，你呢),
    // pakai kalimat lengkap yang tertulis. bukan menebak, cuma membandingkan
    if (diajar && say && diajar !== say && diajar.includes(say)) say = diajar;
    // marka SAY: kalau frasanya sudah tertulis sebelumnya, marka dibuang saja.
    // kalau belum (model menaruh marka di baris sendiri), frasa dimunculkan.
    reply = reply.replace(/\[\[SAY:\s*([^\]]+?)\s*\]\]/gi, (m, p1, off, whole) => {
      const frasa = String(p1).trim();
      return whole.slice(0, off).includes(frasa) ? '' : frasa;
    }).replace(/\[\[VOICE\]\]/gi, '').replace(/[ \t]{2,}/g, ' ').trim();
    // marka yang berdiri sendiri di baris baru meninggalkan baris dobel, buang
    const baris = reply.split('\n').map((x) => x.trim()).filter(Boolean);
    const sudah = new Set();
    reply = baris
      .filter((x) => (sudah.has(x) ? false : (sudah.add(x), true)))
      .join('\n')
      .trim();
    return res.status(200).json({ reply, say, voice: marka || mintaSuara, sumber: sumber.map(({ judul, url }) => ({ judul, url })) });
  } catch (e) {
    return res.status(502).json({ error: 'chat gagal', detail: String(e).slice(0, 200) });
  }
}
