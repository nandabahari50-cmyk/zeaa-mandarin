// POST /api/search { q, n } -> { q, hasil: [{judul, url, cuplikan}] }
// Pencarian web tanpa API key: DuckDuckGo diambil lewat r.jina.ai (pembaca),
// karena DuckDuckGo memblokir permintaan langsung dari server.
const UDDG = /[?&]uddg=([^&]+)/;

const bersih = (s) =>
  String(s || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\*\*/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function urlAsli(u) {
  const m = UDDG.exec(u || '');
  if (m) { try { return decodeURIComponent(m[1]); } catch { return u; } }
  return u;
}

function parse(md) {
  const out = [];
  const blok = md.split(/\n(?=##\s)/);
  for (const b of blok) {
    const judul = /^##\s*\[(.+?)\]\((.+?)\)/m.exec(b);
    if (!judul) continue;
    const url = urlAsli(judul[2]);
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com/.test(url)) continue;

    // cuplikan = tautan teks terpanjang di blok ini yang bukan judul/gambar/domain
    let cuplikan = '';
    for (const m of b.matchAll(/\[([^\]]{25,400})\]\(([^)]+)\)/g)) {
      const t = bersih(m[1]);
      if (!t || /^https?:\/\//.test(t) || /\.(ico|png|jpg)$/i.test(t)) continue;
      if (t.split(' ').length < 4) continue;
      if (t.length > cuplikan.length) cuplikan = t;
    }
    out.push({ judul: bersih(judul[1]).slice(0, 120), url: url.slice(0, 300), cuplikan: cuplikan.slice(0, 300) });
  }
  return out;
}

async function lewatJina(target) {
  const r = await fetch(`https://r.jina.ai/${target}`, {
    headers: { accept: 'text/plain', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
  });
  const t = await r.text();
  if (!r.ok) return [];
  return parse(t);
}

export async function cari(q, n = 5) {
  const kueri = String(q || '').trim().slice(0, 200);
  if (!kueri) return [];
  let hasil = await lewatJina(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(kueri)}`);
  if (!hasil.length) hasil = await lewatJina(`https://www.bing.com/search?q=${encodeURIComponent(kueri)}`);
  return hasil.slice(0, n);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const q = String(b.q || '').trim().slice(0, 200);
  const n = Math.min(Math.max(parseInt(b.n, 10) || 5, 1), 8);
  if (!q) return res.status(400).json({ error: 'q kosong' });

  try {
    return res.status(200).json({ q, hasil: await cari(q, n) });
  } catch (e) {
    return res.status(502).json({ error: 'pencarian gagal', detail: String(e).slice(0, 160) });
  }
}

export const _test = { parse };
