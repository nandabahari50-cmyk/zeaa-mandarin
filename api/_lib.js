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
export const KV_KEYS = ['chats', 'srs', 'custom', 'streak'];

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

export async function kvGet(key) {
  if (!KV_URL || !KV_TOKEN) return null;
  const r = await fetch(`${KV_URL}/get/zeaa:${key}`, { headers: { authorization: `Bearer ${KV_TOKEN}` } });
  if (!r.ok) return null;
  const j = await r.json();
  return j.result ? JSON.parse(j.result) : null;
}

export async function kvSet(key, val) {
  if (!KV_URL || !KV_TOKEN) return false;
  const r = await fetch(`${KV_URL}/set/zeaa:${key}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${KV_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(val),
  });
  return r.ok;
}
