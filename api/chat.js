// POST /api/chat { messages } -> { reply, suara, voice, sumber }
// Baobei punya tool: dia sendiri yang memutuskan kapan mengirim pesan suara
// (dan isi persisnya) dan kapan mencari di web, bukan ditebak dari teks.
import { cari } from './search.js';
import { SYSTEM_PROMPT } from '../server/system-prompt.js';
import { guard, body, kvGetAll, kvSet, CHAT_BASE, CHAT_KEY, CHAT_MODEL } from './_lib.js';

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

    const week = log.filter((e) => now - (e.t || 0) <= 7 * D);
    const per = {};
    for (const e of week) {
      const k = NAMA[e.k] || e.k;
      per[k] = per[k] || { ok: 0, n: 0 };
      per[k].n += 1;
      if (e.ok) per[k].ok += 1;
    }
    const lab = Object.entries(per).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(', ');

    const gagal = {};
    for (const e of log) {
      if (!e.zh || e.ok) continue;
      if (now - (e.t || 0) > 14 * D) continue;
      gagal[e.zh] = (gagal[e.zh] || 0) + 1;
    }
    const sering = Object.entries(gagal).sort((a, b) => b[1] - a[1]).slice(0, 5);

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
const MAKS_PUTARAN = 3;

// parameter kompresi, meniru Hermes: picu di 50% jendela konteks,
// lindungi beberapa pesan awal, sisakan 20 pesan terakhir utuh
const KONTEKS = Number(process.env.CHAT_CONTEXT_LIMIT || 128000);
const AMBANG = Math.floor(KONTEKS * 0.5);
const LINDUNG_AWAL = 4;   // 2 pasang percakapan pertama
const LINDUNG_AKHIR = 20; // 10 pasang terakhir
const MAKS_ARSIP = 400;

const tokenDari = (msgs) => Math.ceil(msgs.reduce((a, m) => a + String(m.content || '').length, 0) / 3.5);

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'kirim_suara',
      description:
        'Kirim pesan suara Mandarin ke chat. Panggil ini setiap kali Zeaa minta dikirimi suara, minta dibacakan, atau minta contoh pengucapan. teks WAJIB salinan persis KALIMAT LENGKAP yang kamu tampilkan untuk dia tiru, dari kata pertama sampai terakhir. kalau kamu menampilkan 我很好，谢谢，你呢 maka teks harus 我很好，谢谢，你呢, bukan hanya kata yang baru ditambahkan. jangan menggabung dua kalimat berbeda.',
      parameters: {
        type: 'object',
        properties: {
          teks: { type: 'string', description: 'kalimat Mandarin lengkap yang dibacakan, contoh: 我很好，谢谢，你呢' },
          lambat: { type: 'boolean', description: 'true kalau Zeaa minta versi lambat' },
        },
        required: ['teks'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cari_web',
      description:
        'Cari informasi di web. Pakai kalau Zeaa menanyakan hal faktual, berita, harga, jadwal, cuaca, aturan, visa, lowongan, atau apa pun yang jawabannya berubah dan tidak kamu ketahui pasti.',
      parameters: {
        type: 'object',
        properties: { kueri: { type: 'string', description: 'kata kunci pencarian' } },
        required: ['kueri'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'simpan_kartu',
      description:
        'Simpan satu kalimat Mandarin sebagai kartu kosakata Zeaa. Pakai kalau dia bilang mau menyimpan, minta dicatat, atau setelah kamu mengajarkan frasa baru yang penting untuk dihafal.',
      parameters: {
        type: 'object',
        properties: {
          zh: { type: 'string', description: 'hanzi, contoh: 我很好' },
          py: { type: 'string', description: 'pinyin bernada, contoh: wǒ hěn hǎo' },
          id: { type: 'string', description: 'arti dalam bahasa Indonesia' },
        },
        required: ['zh', 'py', 'id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cari_ingatan',
      description:
        'Cari potongan percakapan lama yang sudah diringkas. Pakai kalau Zeaa menyebut hal yang pernah dibahas sebelumnya dan kamu tidak yakin detailnya, misalnya "yang tadi aku bilang apa", "waktu itu aku cerita soal apa", atau nama orang dan tempat dari obrolan lama.',
      parameters: {
        type: 'object',
        properties: { q: { type: 'string', description: 'kata kunci, nama, atau topik yang dicari' } },
        required: ['q'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ingat_progres',
      description: 'Baca ulang ringkasan data belajar Zeaa (streak, kartu rapuh, hasil latihan) kalau kamu butuh menyebut angka yang benar.',
      parameters: { type: 'object', properties: {} },
    },
  },
];

// cadangan kalau model sama sekali tidak memanggil tool suara
export const _test = { cariIngatan, tokenDari };

export function frasaTerakhir(t) {
  const semua = String(t || '').match(/[\u4e00-\u9fff][\u4e00-\u9fff，,；;、。！？…·]*/g) || [];
  if (!semua.length) return '';
  return semua[semua.length - 1].replace(/[，,；;、。！？…·\s]+$/, '').trim();
}

// seperti auto compression di Hermes: percakapan lama diringkas jadi catatan,
// bukan dibuang mentah, lalu catatan itu yang ikut dikirim ke model
async function ringkasPercakapan(lama, baru) {
  const { data } = await panggil([
    {
      role: 'system',
      content:
        'Kamu merangkum percakapan belajar bahasa Mandarin menjadi catatan memori untuk guru. ' +
        'Tulis maksimal 8 baris, bahasa Indonesia, huruf kecil, tanpa emoji. ' +
        'Isi: topik yang dibahas, kalimat yang sudah dikuasai, kesalahan yang berulang, hal pribadi yang dia ceritakan (kalau ada), dan apa target berikutnya. ' +
        'jangan menulis percakapan ulang, cukup catatan padat.',
    },
    { role: 'user', content: `catatan sebelumnya:\n${lama || '(kosong)'}\n\npercakapan terbaru:\n${baru}` },
  ], false)
  return String(data?.choices?.[0]?.message?.content || '').trim().slice(0, 1400)
}

// pencarian ingatan lama, mirip session_search di Hermes: arsip mentah
// yang sudah diringkas tetap bisa digali lagi kalau Zeaa menyebut detail
function cariIngatan(q, arsip, riwayat) {
  const kata = String(q || '').toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  if (!kata.length) return [];
  const sumber = [
    ...arsip.map((m) => ({ role: m.role, content: m.content, t: m.t, asal: 'arsip' })),
    ...riwayat.map((m) => ({ role: m.role, content: m.content, asal: 'sekarang' })),
  ];
  const skor = sumber.map((m) => {
    const t = String(m.content || '').toLowerCase();
    const s = kata.reduce((a, w) => a + (t.includes(w) ? 1 : 0), 0);
    return { m, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5);
  return skor.map(({ m }) => ({
    dari: m.role === 'user' ? 'zeaa' : 'baobei',
    asal: m.asal,
    isi: String(m.content).slice(0, 240),
    kapan: m.t ? new Date(m.t).toISOString().slice(0, 10) : null,
  }));
}

async function panggil(messages, pakaiTool = true) {
  const r = await fetch(`${CHAT_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${CHAT_KEY}` },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages,
      max_tokens: MAX_TOKENS,
      temperature: 0.6,
      ...(pakaiTool ? { tools: TOOLS, tool_choice: 'auto' } : {}),
    }),
  });
  const text = await r.text();
  if (!r.ok) return { err: { status: r.status, detail: text.slice(0, 300) } };
  try { return { data: JSON.parse(text) } } catch { return { data: null } }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!guard(req, res)) return;
  if (!CHAT_KEY) return res.status(500).json({ error: 'CHAT_API_KEY belum diset' });

  const b = body(req);
  if (!Array.isArray(b.messages) || !b.messages.length) return res.status(400).json({ error: 'messages kosong' });

  const riwayat = b.messages.slice(-20).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000),
  }));

  let doc = {};
  try { doc = await kvGetAll(); } catch { doc = {} }
  let mem = memoriku(doc);

  // auto compression ala Hermes: dipicu perkiraan token, bukan jumlah pesan.
  // pesan awal dilindungi, 20 pesan terakhir tetap utuh, bagian tengah diringkas
  // dan versi mentahnya disimpan sebagai arsip supaya masih bisa dicari lagi.
  let catatan = String(doc.ringkas?.teks || '');
  let arsip = Array.isArray(doc.arsip?.pesan) ? doc.arsip.pesan : [];
  let riwayatPakai = riwayat;

  const perluRingkas = tokenDari(riwayat) > AMBANG && riwayat.length > LINDUNG_AKHIR + LINDUNG_AWAL + 2;
  if (perluRingkas) {
    const kepala = riwayat.slice(0, LINDUNG_AWAL);
    const ekor = riwayat.slice(-LINDUNG_AKHIR);
    const tengah = riwayat.slice(LINDUNG_AWAL, riwayat.length - LINDUNG_AKHIR);
    try {
      const teksTengah = tengah.map((m) => `${m.role === 'user' ? 'zeaa' : 'baobei'}: ${m.content}`).join('\n');
      const baru = await ringkasPercakapan(catatan, teksTengah.slice(-8000));
      if (baru) {
        catatan = baru;
        riwayatPakai = [...kepala, ...ekor];
        arsip = [...arsip, ...tengah.map((m) => ({ role: m.role, content: m.content, t: Date.now() }))].slice(-MAKS_ARSIP);
        await Promise.all([
          kvSet('ringkas', { teks: baru, diperbarui: Date.now() }).catch(() => {}),
          kvSet('arsip', { pesan: arsip }).catch(() => {}),
        ]);
      }
    } catch {}
  }

  const konteks = [SYSTEM_PROMPT, mem, catatan ? 'CATATAN PERCAKAPAN SEBELUMNYA (ringkasan otomatis, pakai kalau relevan):\n' + catatan : '']
    .filter(Boolean).join('\n\n');
  const pesan = [{ role: 'system', content: konteks }, ...riwayatPakai];

  // mode roleplay: Zeaa latihan percakapan nyata, Baobei yang jadi lawan bicara
  const rp = /^\[roleplay:\s*([^\]]{2,40})\]/i.exec(String(riwayat[riwayat.length - 1]?.content || ''));
  if (rp) {
    const situasi = rp[1].trim();
    pesan.push({
      role: 'system',
      content:
        `MODE ROLEPLAY aktif. kamu berperan sebagai ${situasi} di China, bukan guru. ` +
        'buka dengan satu kalimat Mandarin singkat yang wajar di situasi itu, tulis pinyin dan artinya dalam tanda kurung sekali saja, lalu tunggu Zeaa menjawab. ' +
        'setelah itu balas seperti orang itu: satu sampai dua kalimat pendek, tetap dalam peran, tanpa menjelaskan tata bahasa kecuali dia bertanya. ' +
        'kalau dia salah atau tidak paham, koreksi singkat satu baris lalu lanjutkan peran. jangan keluar dari peran sampai dia bilang selesai. ' +
        'tetap huruf kecil, tanpa emoji, tanpa em dash.',
    });
  }
  const suara = [];
  const sumber = [];
  const kartu = [];
  const hasilCari = [];
  let reply = '';

  try {
    for (let putaran = 0; putaran < MAKS_PUTARAN; putaran++) {
      const { data, err } = await panggil(pesan, true);
      if (err) return res.status(502).json({ error: 'provider error', ...err });
      const m = data?.choices?.[0]?.message;
      if (!m) break;

      const calls = Array.isArray(m.tool_calls) ? m.tool_calls : [];
      if (!calls.length) { reply = String(m.content || '').trim(); break; }

      pesan.push({ role: 'assistant', content: m.content || '', tool_calls: calls });
      for (const tc of calls) {
        const nama = tc.function?.name || '';
        let args = {};
        try { args = JSON.parse(tc.function?.arguments || '{}') } catch { args = {} }
        let hasil = { ok: false, error: 'tool tidak dikenal' };

        if (nama === 'kirim_suara') {
          const t = String(args.teks || '').replace(/\s+/g, ' ').trim().slice(0, 120);
          if (t) {
            suara.push({ teks: t, lambat: !!args.lambat });
            hasil = { ok: true, dikirim: t, catatan: 'audio akan diputar di chat setelah balasanmu. jangan menulis ulang isinya sebagai perintah baca.' };
          } else {
            hasil = { ok: false, error: 'teks kosong' };
          }
        } else if (nama === 'cari_web') {
          const k = String(args.kueri || '').trim().slice(0, 160);
          try {
            const h = await cari(k, 4);
            sumber.push(...h);
            hasil = { ok: true, kueri: k, hasil: h.map((x) => ({ judul: x.judul, url: x.url, cuplikan: x.cuplikan })) };
          } catch (e) {
            hasil = { ok: false, error: String(e).slice(0, 120) };
          }
        } else if (nama === 'simpan_kartu') {
          const zh = String(args.zh || '').trim().slice(0, 24);
          const py = String(args.py || '').trim().slice(0, 60);
          const id = String(args.id || '').trim().slice(0, 120);
          if (/[\u4e00-\u9fff]/.test(zh) && py && id) {
            kartu.push({ zh, py, id, ai: true });
            hasil = { ok: true, disimpan: zh };
          } else {
            hasil = { ok: false, error: 'data kartu tidak lengkap' };
          }
        } else if (nama === 'cari_ingatan') {
          const q = String(args.q || '').trim().slice(0, 80);
          const ketemu = cariIngatan(q, arsip, riwayat);
          hasilCari.push(...ketemu);
          hasil = { ok: true, kueri: q, ketemu: ketemu.length, potongan: ketemu };
        } else if (nama === 'ingat_progres') {
          hasil = { ok: true, ringkasan: mem || 'belum ada data' };
        }

        pesan.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(hasil) });
      }
    }

    if (!reply) {
      const { data } = await panggil([...pesan, { role: 'system', content: 'Sekarang balas Zeaa dengan teks biasa, tanpa memanggil tool lagi.' }], false);
      reply = String(data?.choices?.[0]?.message?.content || '').trim();
    }
    if (!reply) return res.status(502).json({ error: 'balasan kosong' });

    reply = reply
      .replace(/\[\[SAY:\s*([^\]]+?)\s*\]\]/gi, (m, p1, off, whole) => (whole.slice(0, off).includes(String(p1).trim()) ? '' : String(p1).trim()))
      .replace(/\[\[VOICE\]\]/gi, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    // periksa argumen tool: kalau teks cuma potongan dari kalimat yang ditampilkan
    // di balasan (misal 你呢 dari 我很好，谢谢，你呢), pakai kalimat penuh itu
    const semuaFrasa = [...reply.matchAll(/[\u4e00-\u9fff][\u4e00-\u9fff，,；;、。！？…·]*/g)]
      .map((m) => m[0].replace(/[，,；;、。！？…·\s]+$/, '').trim())
      .filter((x) => x.length > 1);
    // kalau model lupa memanggil tool padahal Zeaa jelas minta suara
    if (!suara.length) {
      const tanyaSuara = /(suara|voice|vn|bacain|ucapkan|dengerin)/i.test(String(riwayat[riwayat.length - 1]?.content || ''));
      const cadangan = frasaTerakhir(reply);
      if (tanyaSuara && cadangan) suara.push({ teks: cadangan, lambat: false });
    }

    // kalimat yang diberi keterangan pinyin di balasan = yang benar benar diajarkan
    const diajar = (() => {
      const m = [...reply.matchAll(/([\u4e00-\u9fff][\u4e00-\u9fff，,；;、。！？…·]*)\s*[（(]/g)];
      return m.length ? m[m.length - 1][1].replace(/[，,；;、。！？…·\s]+$/, '').trim() : '';
    })();

    // semua teks suara, termasuk yang dari cadangan, lewat pemeriksaan yang sama
    for (const s of suara) {
      const t = String(s.teks || '').trim();
      if (!t) continue;
      const kandidat = semuaFrasa
        .filter((f) => f.length > t.length && (f.endsWith(t) || f.includes(t)))
        .sort((a, b) => b.length - a.length);
      if (diajar && diajar.length > t.length && diajar.includes(t)) s.teks = diajar;
      else if (kandidat.length) s.teks = kandidat[0];
    }

    const uniq = [];
    const sudah = new Set();
    for (const s of suara) if (s.teks && !sudah.has(s.teks)) { sudah.add(s.teks); uniq.push(s) }

    const sum = [];
    const urlSudah = new Set();
    for (const s of sumber) if (!urlSudah.has(s.url)) { urlSudah.add(s.url); sum.push({ judul: s.judul, url: s.url }) }


    return res.status(200).json({
      reply,
      suara: uniq,
      kartu: kartu.slice(0, 3),
      say: uniq[0]?.teks || '',
      voice: uniq.length > 0,
      sumber: sum.slice(0, 5),
    });
  } catch (e) {
    return res.status(502).json({ error: 'chat gagal', detail: String(e).slice(0, 200) });
  }
}
