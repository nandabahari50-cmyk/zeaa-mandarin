import { useRef, useState } from 'react'

const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']

async function startRec() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const type = TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t))
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
  const chunks = []
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  mr.start()
  return {
    stop: () => new Promise((ok) => {
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); ok(new Blob(chunks, { type: mr.mimeType })) }
      mr.stop()
    }),
  }
}

export const b64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1])
  r.onerror = no
  r.readAsDataURL(blob)
})

// Ketuk sekali untuk mulai, ketuk lagi untuk selesai. Otomatis berhenti di 30 detik.
export function useMic(onDone, onErr) {
  const [on, setOn] = useState(false)
  const h = useRef(null)
  const cb = useRef()
  cb.current = { onDone, onErr }
  const stop = async () => {
    const c = h.current
    if (!c) return
    h.current = null; clearTimeout(c.t); setOn(false)
    cb.current.onDone(await c.stop())
  }
  const start = async () => {
    try { const c = await startRec(); c.t = setTimeout(stop, 30000); h.current = c; setOn(true) }
    catch { cb.current.onErr?.() }
  }
  return { on, toggle: () => (on ? stop() : start()) }
}
