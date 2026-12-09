// Helper bersama untuk semua function /api/*.
export const APP_KEY = process.env.APP_KEY || '';
export const CHAT_BASE = process.env.CHAT_BASE_URL || 'https://api.logits.com/v1';
export const CHAT_KEY = process.env.CHAT_API_KEY || '';
export const CHAT_MODEL = process.env.CHAT_MODEL || 'deepseek/deepseek-v4.1-flash';
export const VISION_MODEL = process.env.VISION_MODEL || 'deepseek/deepseek-v4.1-flash';
export const EL_KEY = process.env.ELEVENLABS_API_KEY || '';
export const EL_VOICE = process.env.ELEVENLABS_VOICE_ID || 'Xb7hH8MSUJpSbSDYk0k2';
export const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
export const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
// Simpanan lintas device, prioritas: Upstash, lalu gist privat GitHub, lalu tidak ada.
export const GH_TOKEN = process.env.GH_TOKEN || '';
export const GH_GIST = process.env.GH_GIST_ID || '';
export const KV_KEYS = ['chats', 'srs', 'custom', 'streak', 'log', 'plan', 'rapor', 'ringkas', 'arsip'];
export const kvBackend = KV_URL && KV_TOKEN ? 'upstash' : GH_TOKEN && GH_GIST ? 'gist' : 'none';
const GH_FILE = 'zeaa.json';

export function guard(req, res) {
  if (!APP_KEY) {
    res.status(500).json({ error: 'APP_KEY belum diset di environment' });
    return false;
  }
  if ((req.headers['x-app-key'] || '') !== APP_KEY) {
    res.status(401).json({ error: 'kode salah' });
    return false;
  }
  return true;
}

export function body(req) {
  let b = req.body;
  if (typeof b === 'string') {
    try { b = JSON.parse(b); } catch { b = null; }
  }
  return b || {};
}

/* ---------- gist privat ---------- */
const ghHeaders = () => ({
  authorization: 'Bearer ' + GH_TOKEN,
  accept: 'application/vnd.github+json',
  'user-agent': 'zeaa-mandarin',
});

async function gistRead() {
  const r = await fetch('https://api.github.com/gists/' + GH_GIST, { headers: ghHeaders(), cache: 'no-store' });
  if (!r.ok) return {};
  const j = await r.json();
  const raw = (j.files && j.files[GH_FILE] && j.files[GH_FILE].content) || '{}';
  try { return JSON.parse(raw); } catch { return {}; }
}

async function gistWrite(doc) {
  const r = await fetch('https://api.github.com/gists/' + GH_GIST, {
    method: 'PATCH',
    headers: { ...ghHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ files: { [GH_FILE]: { content: JSON.stringify(doc) } } }),
  });
  return r.ok;
}

/* ---------- dipakai handler ---------- */
export async function kvGetAll() {
  if (kvBackend === 'upstash') {
    const out = {};
    for (const k of KV_KEYS) {
      const r = await fetch(KV_URL + '/get/zeaa:' + k, { headers: { authorization: 'Bearer ' + KV_TOKEN } });
      if (!r.ok) continue;
      const j = await r.json();
      if (j.result) { try { out[k] = JSON.parse(j.result) } catch {} }
    }
    return out;
  }
  if (kvBackend === 'gist') {
    const doc = await gistRead();
    const out = {};
    for (const k of KV_KEYS) if (doc[k] !== undefined) out[k] = doc[k];
    return out;
  }
  return {};
}

export async function kvSet(key, val) {
  if (kvBackend === 'upstash') {
    const r = await fetch(KV_URL + '/set/zeaa:' + key, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + KV_TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify(val),
    });
    return r.ok;
  }
  if (kvBackend === 'gist') {
    // satu dokumen menyimpan semua key, jadi key lain wajib dipertahankan
    const doc = await gistRead();
    doc[key] = val;
    doc.updated = Date.now();
    return gistWrite(doc);
  }
  return false;
}
